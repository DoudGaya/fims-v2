'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { ZoraAccessButton } from '@/components/ZoraAccessButton';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { usePermissions } from '@/components/PermissionProvider';
import { PERMISSIONS } from '@/lib/permissions';
import { PlusIcon, ArrowPathIcon, EllipsisHorizontalIcon, PencilIcon, TrashIcon, UserIcon, ArrowDownTrayIcon, ClipboardDocumentIcon } from '@heroicons/react/24/outline';



import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"


import { Checkbox } from "@/components/ui/checkbox"
import { format } from "date-fns"

import { PageHeader, RecordSummary, SearchField, FilterField, FilterSummary, RegistryPagination, TableFeedback, useRegistryColumns } from '@/components/workspace/patterns';
import { NIGERIAN_STATES } from '@/lib/registry-query';

interface Agent {
  id: string;
  displayName: string;
  email: string;
  phoneNumber: string;
  role: string;
  isActive: boolean;
  lastLogin: string;
  createdAt: string;
  surveyCount: number;
  householdCount?: number;
  _count: {
    farmers: number;
    capturedHouseholds?: number;
  };
  agent: {
    state: string;
    localGovernment: string;
    assignedState: string;
    assignedLGA: string;
    status: string;
    nin?: string;
    gender?: string;
    employmentStatus?: string;
    totalFarmersRegistered?: number;
    performanceRating?: number | null;
  } | null;
}

interface AnalyticsData {
  totalAgents: number;
  activeAgents: number;
  inactiveAgents: number;
  newApplications: number;
  interviewing: number;
  enrollmentCount: number;
  householdAgentsCount?: number;
  householdCount?: number;
  correctionCount: number;
  surveyCount: number;
  agriBusinessCount?: number;
  agentsByStatus: Record<string, number>;
  agentsByState: { state: string; count: number }[];
}

const DEFAULT_FILTERS = {search: '', status: 'all', roleType: 'all', state: 'all', lga: '', accountStatus: 'all', sort: 'newest', startDate: '', endDate: ''};
const AGENT_COLUMNS = [{id: 'nin', label: 'NIN', defaultVisible: false}, {id: 'gender', label: 'Gender', defaultVisible: false}, {id: 'joined', label: 'Joined date'}, {id: 'zora', label: 'Zora access', defaultVisible: false}] as const;

interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

type LocationOption = string | { name?: string | null };

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof Error ? error.message : fallback;

const getLocationName = (location: LocationOption) =>
  typeof location === 'string' ? location : location.name || '';

export default function AgentsClient() {
  const { status } = useSession();
  const { hasPermission, loading: permissionsLoading } = usePermissions();
  const router = useRouter();
  const [appliedFilters, setAppliedFilters] = useState(DEFAULT_FILTERS);
  const [accountStatus, setAccountStatus] = useState('all');
  const [sort, setSort] = useState('newest');
  const [advanced, setAdvanced] = useState(false);
  const {visible, menu: columnsMenu} = useRegistryColumns(AGENT_COLUMNS);
  const requestRef = useRef<AbortController | null>(null);
  useEffect(() => () => requestRef.current?.abort(), []);

  // Data States
  const [agents, setAgents] = useState<Agent[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [copiedApplyLink, setCopiedApplyLink] = useState(false);

  const handleCopyApplicationLink = async () => {
    try {
      const url = typeof window !== 'undefined'
        ? `${window.location.origin}/apply/agent`
        : 'https://fims.cosmopolitan.edu.ng/apply/agent';
      await navigator.clipboard.writeText(url);
      setCopiedApplyLink(true);
      setTimeout(() => setCopiedApplyLink(false), 2000);
    } catch (err) {
      console.error('Failed to copy application link:', err);
    }
  };
  const [error, setError] = useState<string | null>(null);

  // Batch selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [batchLoading, setBatchLoading] = useState(false);

  // Filter States
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 10,
    total: 0,
    pages: 0
  });
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [dateRange, setDateRange] = useState<{ from: Date | undefined; to: Date | undefined }>({ from: undefined, to: undefined });
  const [filterState, setFilterState] = useState('all');
  const [filterLGA, setFilterLGA] = useState('');
  const [locations, setLocations] = useState<{ states: string[], lgas: Record<string, string[]> }>({ states: NIGERIAN_STATES, lgas: {} });

  // Fetch Locations
  useEffect(() => {
     const fetchLocations = async () => {
        try {
          const res = await fetch('/api/locations/states');
          if (res.ok) {
            const data = await res.json();
            
            let rawList: LocationOption[] = [];
            if (Array.isArray(data)) rawList = data;
            else if (Array.isArray(data.data)) rawList = data.data;
            else if (Array.isArray(data.states)) rawList = data.states;

            const extracted = rawList
              .map((state: LocationOption) => getLocationName(state).trim())
              .filter(Boolean)
              .map(name => name.replace(/-/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()));

            const combined = Array.from(new Set([...NIGERIAN_STATES, ...extracted])).sort((a, b) => a.localeCompare(b));
            setLocations(prev => ({ ...prev, states: combined }));
          }
        } catch (e) {
          console.error('Error fetching states:', e);
        }
     };
     fetchLocations();
  }, []);

  // Fetch Analytics
  const fetchAnalytics = useCallback(async () => {
    if (status !== 'authenticated') return;
    setAnalyticsLoading(true);
    try {
      const res = await fetch('/api/agents/analytics');
      if (!res.ok) throw new Error('Agent summary is unavailable');
      const data = await res.json();
      setAnalytics(data);
    } catch (err) {
      setAnalytics(null);
      console.error("Failed to fetch analytics", err);
    } finally {
      setAnalyticsLoading(false);
    }
  }, [status]);

  // Fetch Agents
  const fetchAgents = useCallback(async () => {
    if (status !== 'authenticated' || permissionsLoading || !hasPermission(PERMISSIONS.AGENTS_READ)) return;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    try {
      const params = new URLSearchParams({...appliedFilters, page: String(pagination.page), limit: String(pagination.limit)});
      const res = await fetch(`/api/agents?${params}`, {signal: controller.signal});

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.details || errData.error || 'Failed to fetch agents');
      }

      const data = await res.json();
      if (controller.signal.aborted) return;
      setAgents(data.agents);
      setPagination(prev => ({ ...prev, ...data.pagination, page: Math.min(data.pagination.page, Math.max(1, data.pagination.pages)) }));
      setError(null);
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      console.error('Error loading agents', err);
      setError(getErrorMessage(err, 'An error occurred while fetching agents'));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [status, permissionsLoading, hasPermission, pagination.page, pagination.limit, appliedFilters]);

  useEffect(() => { void fetchAgents(); }, [fetchAgents]);
  useEffect(() => { void fetchAnalytics(); }, [fetchAnalytics]);

  const draftFilters = {search: search.trim(), status: filterStatus, roleType: filterType, state: filterState, lga: filterLGA, accountStatus, sort, startDate: dateRange.from?.toISOString() || '', endDate: dateRange.to?.toISOString() || ''};
  const filtersPending = JSON.stringify(draftFilters) !== JSON.stringify(appliedFilters);
  const filtered = Object.entries(appliedFilters).some(([key, value]) => key !== 'sort' && value !== DEFAULT_FILTERS[key as keyof typeof DEFAULT_FILTERS]);
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSelectedIds(new Set());
    setAppliedFilters(draftFilters);
    setPagination(prev => ({...prev, page: 1}));
    if (!filtersPending && pagination.page === 1) void fetchAgents();
  };

  const handleReset = () => {
    setSearch('');
    setFilterStatus('all');
    setFilterType('all');
    setFilterState('all');
    setFilterLGA('');
    setAccountStatus('all');
    setSort('newest');
    setAppliedFilters(DEFAULT_FILTERS);
    setSelectedIds(new Set());
    setDateRange({ from: undefined, to: undefined });
    setPagination(prev => ({ ...prev, page: 1 }));
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this agent? This action cannot be undone.')) {
      return;
    }

    setDeleting(id);
    try {
      const res = await fetch(`/api/agents/${id}`, {
        method: 'DELETE',
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to delete agent');
      }

      fetchAgents();
      fetchAnalytics(); // Refresh stats
      setSelectedIds(prev => {const next = new Set(prev); next.delete(id); return next;});
    } catch (err: unknown) {
      alert(getErrorMessage(err, 'Failed to delete agent'));
    } finally {
      setDeleting(null);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (agents.every(a => selectedIds.has(a.id))) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(agents.map(a => a.id)));
    }
  };

  const handleBatchAction = async (action: 'activate' | 'deactivate' | 'delete') => {
    const label = action === 'delete' ? 'permanently delete' : action;
    if (!confirm(`${label.charAt(0).toUpperCase() + label.slice(1)} ${selectedIds.size} agent(s)?`)) return;
    setBatchLoading(true);
    try {
      const res = await fetch('/api/agents', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: Array.from(selectedIds), action }),
      });
      if (!res.ok) { const d = await res.json(); throw new Error(d.error || 'Batch action failed'); }
      setSelectedIds(new Set());
      fetchAgents();
      fetchAnalytics();
    } catch (err: unknown) {
      alert(getErrorMessage(err, 'Batch action failed'));
    } finally {
      setBatchLoading(false);
    }
  };


  const handleExport = async () => {
    try {
      setDownloading(true);
      const params = new URLSearchParams(appliedFilters);

      const response = await fetch(`/api/agents/export?${params.toString()}`);

      if (!response.ok) {
        throw new Error('Failed to generate report');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `agents_report_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Export failed:', error);
      alert('Failed to generate report. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  if (status === 'loading' || permissionsLoading) {
    return <div className="p-8 text-center">Loading...</div>;
  }

  if (!hasPermission(PERMISSIONS.AGENTS_READ)) return <div className="space-y-5"><PageHeader title="Agents" description="Field agent records and recruitment."/><p role="alert">You don’t have access to agent records.</p></div>;

  const getRoleTypeBadge = (role: string) => {
    switch (role) {
      case 'agent':
        return <Badge className="border-border bg-muted text-primary hover:bg-accent">Farmer Enrollment</Badge>;
      case 'household_agent':
        return <Badge className="border-teal-200 bg-status-success-soft text-primary hover:bg-status-success-soft">Household</Badge>;
      case 'data_correction_agent':
        return <Badge className="border-amber-200 bg-status-warning-soft text-primary hover:bg-status-warning-soft">Correction</Badge>;
      case 'survey_agent':
        return <Badge className="border-blue-200 bg-accent text-primary hover:bg-accent">Survey</Badge>;
      case 'agri_business_agent':
        return <Badge className="border-indigo-200 bg-indigo-50 text-primary hover:bg-indigo-100">Agri-Business</Badge>;
      default:
        return <Badge variant="outline">{role}</Badge>;
    }
  };

  const getStatusBadge = (agent: Agent) => {
    const status = agent.agent?.status || 'Not recorded';

    switch (status.toLowerCase()) {
      case 'active':
      case 'enrolled':
        return <Badge className="border-emerald-200 bg-status-success-soft text-status-success hover:bg-status-success-soft">{status.toLowerCase() === 'enrolled' ? 'Enrolled' : 'Active'}</Badge>;
      case 'applied':
        return <Badge className="border-border bg-muted text-primary hover:bg-accent">New Application</Badge>;
      case 'callforinterview':
        return <Badge className="border-amber-200 bg-status-warning-soft text-status-warning hover:bg-status-warning-soft">Interviewing</Badge>;
      case 'accepted':
        return <Badge className="border-blue-200 bg-accent text-primary hover:bg-accent">Onboarding</Badge>;
      case 'rejected':
      case 'inactive':
        return <Badge className="border-red-200 bg-status-danger-soft text-status-danger hover:bg-status-danger-soft">Inactive</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <div className="workspace-page registry-page space-y-5 pb-6">
      <PageHeader title="Agents" description="Find field agents, manage assignments, and review recruitment." actions={<>
        <Button variant="outline" onClick={handleCopyApplicationLink}><ClipboardDocumentIcon className="h-4 w-4"/>{copiedApplyLink ? 'Link copied' : 'Application link'}</Button>
        {hasPermission(PERMISSIONS.AGENTS_READ) && <Button variant="outline" onClick={handleExport} disabled={downloading}><ArrowDownTrayIcon className="h-4 w-4"/>{downloading ? 'Exporting…' : 'Export CSV'}</Button>}
        {hasPermission(PERMISSIONS.AGENTS_CREATE) && <Button asChild><Link href="/agents/create"><PlusIcon className="h-4 w-4"/>Add agent</Link></Button>}
      </>}/>
      <RecordSummary dataset="agents" note="Across all agent accounts" items={[
        {label: 'Total agents', value: analyticsLoading ? '…' : analytics?.totalAgents.toLocaleString()},
        {label: 'Enabled accounts', value: analyticsLoading ? '…' : analytics?.activeAgents.toLocaleString()},
        {label: 'Disabled accounts', value: analyticsLoading ? '…' : analytics?.inactiveAgents.toLocaleString()},
        {label: 'New applications', value: analyticsLoading ? '…' : analytics?.newApplications.toLocaleString()},
        {label: 'Interviewing', value: analyticsLoading ? '…' : analytics?.interviewing.toLocaleString()},
      ]}/>

      <form className="workspace-toolbar" onSubmit={handleSearch}>
        <div className="workspace-filter-row">
          <SearchField value={search} onChange={setSearch} placeholder="Search agent name, email or phone"/>
          <FilterField label="State"><select aria-label="Agent state" value={filterState} onChange={e => setFilterState(e.target.value)}><option value="all">All states</option>{locations.states.map(state => <option key={state}>{state}</option>)}</select></FilterField>
          <FilterField label="Agent type"><select aria-label="Agent type" value={filterType} onChange={e => setFilterType(e.target.value)}><option value="all">All types</option><option value="enrollment">Farmer enrollment</option><option value="household">Household</option><option value="survey">Survey</option><option value="correction">Data correction</option><option value="agribusiness">Agri-business</option></select></FilterField>
          <Button type="submit">Apply filters</Button><Button type="button" variant="outline" onClick={handleReset}>Reset</Button>
          <Button type="button" variant="ghost" aria-expanded={advanced} aria-controls="agent-advanced-filters" onClick={() => setAdvanced(v => !v)}>{advanced ? 'Fewer filters' : 'More filters'}</Button>
        </div>
        {advanced && <div id="agent-advanced-filters" className="workspace-filter-advanced"><div className="workspace-filter-row">
          <FilterField label="Account access"><select aria-label="Account access" value={accountStatus} onChange={e => setAccountStatus(e.target.value)}><option value="all">Any account access</option><option value="active">Enabled</option><option value="inactive">Disabled</option></select></FilterField>
          <FilterField label="Recruitment stage"><select aria-label="Recruitment stage" value={filterStatus} onChange={e => setFilterStatus(e.target.value)}><option value="all">All stages</option><option value="Applied">New application</option><option value="CallForInterview">Interviewing</option><option value="Accepted">Onboarding</option><option value="Enrolled">Enrolled</option><option value="Rejected">Rejected</option><option value="pending">Pending</option></select></FilterField>
          <FilterField label="Assigned LGA"><Input aria-label="Assigned LGA" value={filterLGA} onChange={e => setFilterLGA(e.target.value)} placeholder="Any LGA"/></FilterField>
          <FilterField label="Sort by"><select aria-label="Sort agents" value={sort} onChange={e => setSort(e.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A–Z</option></select></FilterField>
          <FilterField label="Farmer activity from"><Input type="date" aria-label="Farmer activity from" value={dateRange.from ? format(dateRange.from, 'yyyy-MM-dd') : ''} onChange={e => setDateRange(d => ({...d, from: e.target.value ? new Date(`${e.target.value}T00:00:00+01:00`) : undefined}))}/></FilterField>
          <FilterField label="Farmer activity to"><Input type="date" aria-label="Farmer activity to" min={dateRange.from ? format(dateRange.from, 'yyyy-MM-dd') : undefined} value={dateRange.to ? format(dateRange.to, 'yyyy-MM-dd') : ''} onChange={e => setDateRange(d => ({...d, to: e.target.value ? new Date(`${e.target.value}T23:59:59.999+01:00`) : undefined}))}/></FilterField>
        </div><p className="text-xs text-muted-foreground mt-3">Activity dates affect farmer enrollment counts; other performance counts cover all recorded activity.</p></div>}
        <FilterSummary filtered={filtered} pending={filtersPending}/>
      </form>

      {/* Table */}
      <div className="workspace-records" aria-busy={loading}>
        <div className="workspace-table-toolbar"><span><strong>{pagination.total.toLocaleString()} agents</strong>{filtered && ' match your filters'}</span><div><Button variant="ghost" size="sm" disabled={loading} onClick={() => {void fetchAgents(); void fetchAnalytics();}}><ArrowPathIcon className="h-4 w-4"/>Refresh</Button>{columnsMenu}</div></div>
        {/* Batch action bar */}
        {selectedIds.size > 0 && (
          <div className="workspace-bulk-actions">
            <span className="text-sm font-semibold text-primary">{selectedIds.size} selected</span>
            {hasPermission(PERMISSIONS.AGENTS_UPDATE) && <><Button size="sm" variant="outline" disabled={batchLoading} onClick={() => handleBatchAction('activate')}>Enable account</Button><Button size="sm" variant="outline" disabled={batchLoading} onClick={() => handleBatchAction('deactivate')}>Disable account</Button></>}
            {hasPermission(PERMISSIONS.AGENTS_DELETE) && (
              <Button size="sm" variant="destructive" disabled={batchLoading} onClick={() => handleBatchAction('delete')}>Delete</Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => setSelectedIds(new Set())}>Clear</Button>
          </div>
        )}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={agents.length > 0 && agents.every(a => selectedIds.has(a.id))}
                  onCheckedChange={toggleSelectAll}
                  aria-label="Select all"
                />
              </TableHead>
              <TableHead>Agent</TableHead>
              {visible("nin") && <TableHead>NIN</TableHead>}
              {visible("gender") && <TableHead>Gender</TableHead>}
              <TableHead>Location</TableHead>
              <TableHead>Recruitment / access</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Performance</TableHead>
              {visible("joined") && <TableHead>Joined</TableHead>}
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading || error || agents.length === 0 ? (
              <TableFeedback columns={7 + Number(visible('nin')) + Number(visible('gender')) + Number(visible('joined'))} loading={loading} error={error} empty="No agents match your filters" onRetry={fetchAgents} onReset={handleReset}/>
            ) : (
              agents.map((agent) => (
                <TableRow key={agent.id}>
                  <TableCell>
                    <Checkbox
                      checked={selectedIds.has(agent.id)}
                      onCheckedChange={() => toggleSelect(agent.id)}
                      aria-label={`Select ${agent.displayName}`}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-xs font-bold text-primary">
                        {agent.displayName?.substring(0, 2).toUpperCase() || <UserIcon className="h-5 w-5" />}
                      </div>
                      <div>
                        <Link href={`/agents/${agent.id}`} className="font-semibold text-foreground dark:text-gray-100 hover:text-primary hover:underline">
                          {agent.displayName}
                        </Link>
                        <div className="text-xs text-muted-foreground dark:text-muted-foreground">{agent.email}</div>
                        <div className="mt-0.5 font-mono text-xs text-muted-foreground">
                          {agent.phoneNumber && !agent.phoneNumber.startsWith('temp_') ? agent.phoneNumber : <span className="italic opacity-50">No Phone</span>}
                        </div>
                        {agent.agent?.employmentStatus && (
                          <span className="mt-0.5 inline-flex items-center rounded-full border border-border bg-muted px-1.5 py-0.5 text-[10px] text-primary">
                            {agent.agent.employmentStatus}
                          </span>
                        )}
                      </div>
                    </div>
                  </TableCell>
                  {visible("nin") && <TableCell className="text-xs text-muted-foreground">{agent.agent?.nin || 'Not recorded'}</TableCell>}
                  {visible("gender") && <TableCell>{agent.agent?.gender || 'Not recorded'}</TableCell>}
                  <TableCell>
                    {agent.agent?.assignedState ? (
                      <div>
                        <div className="text-sm font-semibold text-foreground dark:text-gray-100">{agent.agent.assignedState}</div>
                        <div className="text-xs text-muted-foreground dark:text-muted-foreground">{agent.agent.assignedLGA || '-'}</div>
                      </div>
                    ) : (
                      <div className="opacity-60">
                         <div className="text-sm">{agent.agent?.state || 'Unassigned'}</div>
                         <div className="text-xs text-muted-foreground">{agent.agent?.localGovernment}</div>
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col items-start gap-1.5">{getStatusBadge(agent)}<span className="text-xs text-muted-foreground">Account {agent.isActive ? 'enabled' : 'disabled'}</span></div>
                  </TableCell>
                  <TableCell>
                    {getRoleTypeBadge(agent.role)}
                  </TableCell>
                  <TableCell>
                    {agent.role === 'agent' && (
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-primary">{agent._count.farmers}</span>
                          <span className="text-xs text-muted-foreground">enrolled</span>
                        </div>
                        {agent.agent?.performanceRating != null && (
                          <div className="text-[11px] text-muted-foreground">{agent.agent.performanceRating.toFixed(1)} / 5.0</div>
                        )}
                      </div>
                    )}
                    {agent.role === 'household_agent' && (
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-status-success dark:text-teal-400">
                            {agent.householdCount ?? agent._count?.capturedHouseholds ?? 0}
                          </span>
                          <span className="text-xs text-muted-foreground">households</span>
                        </div>
                        {agent.agent?.performanceRating != null && (
                          <div className="text-[11px] text-muted-foreground">{agent.agent.performanceRating.toFixed(1)} / 5.0</div>
                        )}
                      </div>
                    )}
                    {agent.role === 'data_correction_agent' && (
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-status-warning dark:text-amber-400">{agent.agent?.totalFarmersRegistered ?? 0}</span>
                          <span className="text-xs text-muted-foreground">corrected</span>
                        </div>
                        {agent.agent?.performanceRating != null && (
                          <div className="text-[11px] text-muted-foreground">{agent.agent.performanceRating.toFixed(1)} / 5.0</div>
                        )}
                      </div>
                    )}
                    {agent.role === 'survey_agent' && (
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-[#3B82F6]">{agent.surveyCount}</span>
                          <span className="text-xs text-muted-foreground">surveys</span>
                        </div>
                        {agent.agent?.performanceRating != null && (
                          <div className="text-[11px] text-muted-foreground">{agent.agent.performanceRating.toFixed(1)} / 5.0</div>
                        )}
                      </div>
                    )}
                    {agent.role === 'agri_business_agent' && (
                      <div className="flex flex-col gap-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-semibold text-indigo-700 dark:text-indigo-400">Commercial</span>
                          <span className="text-xs text-muted-foreground">stakeholders</span>
                        </div>
                        {agent.agent?.performanceRating != null && (
                          <div className="text-[11px] text-muted-foreground">{agent.agent.performanceRating.toFixed(1)} / 5.0</div>
                        )}
                      </div>
                    )}
                  </TableCell>
                  {visible("joined") && <TableCell className="text-muted-foreground">{new Date(agent.createdAt).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos'})}</TableCell>}
                  <TableCell className="text-right">
                    {visible("zora") && <ZoraAccessButton type="agent" id={agent.id} />}
                    <Button variant="ghost" size="sm" asChild><Link href={`/agents/${agent.id}`}>View</Link></Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0">
                          <span className="sr-only">Actions for {agent.displayName}</span>
                          <EllipsisHorizontalIcon className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => router.push(`/agents/${agent.id}`)}>
                          <PencilIcon className="mr-2 h-4 w-4" />
                          View profile
                        </DropdownMenuItem>
                        {hasPermission(PERMISSIONS.AGENTS_DELETE) && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-status-danger focus:text-status-danger cursor-pointer"
                              onClick={() => handleDelete(agent.id)}
                              disabled={deleting === agent.id}
                            >
                              <TrashIcon className="mr-2 h-4 w-4" /> {deleting === agent.id ? 'Deleting...' : 'Delete Agent'}
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <RegistryPagination page={pagination.page} pageSize={pagination.limit} total={pagination.total} loading={loading} onPageChange={page => {setSelectedIds(new Set()); setPagination(prev => ({...prev, page}));}} onPageSizeChange={limit => {setSelectedIds(new Set()); setPagination(prev => ({...prev, page: 1, limit}));}}/>

    </div>
  );
}
