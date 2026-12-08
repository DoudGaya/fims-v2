'use client';
import { AgentAssignments } from '@/components/workspace/agent-assignments';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePermissions } from '@/components/PermissionProvider';
import { PERMISSIONS } from '@/lib/permissions';
import { Button } from '@/components/ui/button';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  ArrowLeftIcon,
  PencilIcon,
  UserIcon,
  MapPinIcon,
  BriefcaseIcon,
  AcademicCapIcon,
  BuildingLibraryIcon,
  HomeIcon,
  ClipboardDocumentCheckIcon,
  DocumentMagnifyingGlassIcon,
  CheckCircleIcon,
  ArrowPathIcon,
  BuildingStorefrontIcon,
  ClipboardDocumentIcon,
  CheckIcon,
} from '@heroicons/react/24/outline';
import { SendMessageDialog } from '@/components/communications/SendMessageDialog';
import { hierarchicalData } from '@/lib/data/hierarchical-data';

interface AgentDetails {
  id: string;
  displayName: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  role: string;
  isActive: boolean;
  lastLogin: string | null;
  createdAt: string;
  _count: { farmers: number; capturedHouseholds?: number; createdAgriBusinesses?: number };
  agent: {
    id?: string;
    nin?: string;
    middleName?: string | null;
    dateOfBirth?: string | null;
    gender?: string | null;
    maritalStatus?: string | null;
    employmentStatus?: string | null;
    employmentType?: string | null;
    photoUrl?: string | null;
    phone?: string | null;
    whatsAppNumber?: string | null;
    alternativePhone?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    localGovernment?: string | null;
    ward?: string | null;
    pollingUnit?: string | null;
    assignedState?: string | null;
    assignedLGA?: string | null;
    assignedWards?: string[];
    bankName?: string | null;
    accountName?: string | null;
    accountNumber?: string | null;
    bvn?: string | null;
    status?: string | null;
    performanceRating?: number | null;
    totalFarmersRegistered?: number;
  } | null;
  canEnrollHouseholds?: boolean;
  stats?: {
    farmersCount: number;
    householdsCount: number;
    surveyResponsesCount: number;
    correctionsCount: number;
    agriBusinessesCount: number;
  };
}

const formatLocation = (name: string) => {
  if (!name) return '';
  return name.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
};

const states = hierarchicalData.map((d: any) => formatLocation(d.state));

function parseAddressBlob(raw?: string | null): { plain: string; parts: Record<string, string> } {
  if (!raw) return { plain: '', parts: {} };
  const labels = ['Enrollment Code', 'Cluster', 'Course of Study', 'Job History', 'Cover Note', 'Residential Address'];
  const parts: Record<string, string> = {};
  let plain = raw;
  for (const label of labels) {
    const regex = new RegExp(`${label}:\n?([\\s\\S]*?)(?=\n\n(?:${labels.join('|')}):|$)`, 'i');
    const m = raw.match(regex);
    if (m) { parts[label] = m[1].trim(); plain = plain.replace(m[0], '').trim(); }
    else {
      const r2 = new RegExp(`${label}:[ \t]*([^\n]*)`, 'i');
      const m2 = raw.match(r2);
      if (m2) { parts[label] = m2[1].trim(); plain = plain.replace(m2[0], '').trim(); }
    }
  }
  return { plain: parts['Residential Address'] || plain.replace(/\n{3,}/g, '\n\n').trim(), parts };
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  if (!children || children === '—' || children === 'N/A') {
    return (
      <div>
        <dt className="text-sm font-medium text-muted-foreground dark:text-muted-foreground">{label}</dt>
        <dd className="mt-1 text-sm text-muted-foreground dark:text-muted-foreground">—</dd>
      </div>
    );
  }
  return (
    <div>
      <dt className="text-sm font-medium text-muted-foreground dark:text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-sm text-foreground dark:text-gray-100">{children}</dd>
    </div>
  );
}

function ApplicationStatusBadge({ status, isActive }: { status?: string | null; isActive: boolean }) {
  const map: Record<string, string> = {
    Applied:          'bg-muted text-muted-foreground ring-gray-400/30 dark:bg-card dark:text-muted-foreground',
    CallForInterview: 'bg-status-warning-soft text-status-warning ring-yellow-600/20 dark:bg-yellow-900/20 dark:text-yellow-400',
    Accepted:         'bg-accent text-primary ring-blue-600/20 dark:bg-accent dark:text-primary',
    Enrolled:         'bg-status-success-soft text-status-success ring-green-600/20 dark:bg-green-900/20 dark:text-green-400',
    Rejected:         'bg-status-danger-soft text-status-danger ring-red-600/20 dark:bg-red-900/20 dark:text-red-400',
    inactive:         'bg-status-warning-soft text-status-warning ring-orange-600/20 dark:bg-orange-900/20 dark:text-orange-400',
  };
  const s = status || 'Not recorded';
  const cls = map[s] ?? (isActive
    ? 'bg-status-success-soft text-status-success ring-green-600/20 dark:bg-green-900/20 dark:text-green-400'
    : 'bg-status-danger-soft text-status-danger ring-red-600/20 dark:bg-red-900/20 dark:text-red-400');
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ring-1 ring-inset ${cls}`}>
      {s === 'CallForInterview' ? 'Call For Interview' : s}
    </span>
  );
}

function AgentTypeBadge({ role }: { role: string }) {
  if (role === 'agent')                  return <span className="inline-flex items-center rounded-md px-2 py-1 text-xs font-medium bg-accent text-primary ring-1 ring-inset ring-blue-600/20 dark:bg-accent dark:text-primary dark:ring-blue-500/30">Farmer Enrollment</span>;
  if (role === 'household_agent')        return <span className="inline-flex items-center rounded-md px-2 py-1 text-xs font-medium bg-status-success-soft text-status-success ring-1 ring-inset ring-teal-600/20 dark:bg-teal-900/20 dark:text-teal-400 dark:ring-teal-500/30">Household Enrollment</span>;
  if (role === 'data_correction_agent')  return <span className="inline-flex items-center rounded-md px-2 py-1 text-xs font-medium bg-status-warning-soft text-status-warning ring-1 ring-inset ring-amber-600/20 dark:bg-amber-900/20 dark:text-amber-400 dark:ring-amber-500/30">Correction</span>;
  if (role === 'survey_agent')           return <span className="inline-flex items-center rounded-md px-2 py-1 text-xs font-medium bg-purple-50 text-purple-700 ring-1 ring-inset ring-purple-600/20 dark:bg-purple-900/20 dark:text-purple-400 dark:ring-purple-500/30">Survey</span>;
  if (role === 'agri_business_agent')    return <span className="inline-flex items-center rounded-md px-2 py-1 text-xs font-medium bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20 dark:bg-indigo-900/20 dark:text-indigo-400 dark:ring-indigo-500/30">Agri-Business</span>;
  return <span className="inline-flex items-center rounded-md px-2 py-1 text-xs font-medium bg-muted text-muted-foreground">{role}</span>;
}

export default function AgentDetailsClient({ id }: { id: string }) {
  const { hasPermission } = usePermissions();
  const [agent, setAgent] = useState<AgentDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Status state
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [newStatus, setNewStatus] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Operational Assignment Quick-Edit state
  const [editAssignmentOpen, setEditAssignmentOpen] = useState(false);
  const [secureUpdateLink,setSecureUpdateLink]=useState('');
  useEffect(()=>{if(!agent?.id)return;fetch(`/api/agents/${agent.id}/update-link`,{method:'POST'}).then(async r=>r.ok?r.json():null).then(d=>setSecureUpdateLink(d?.url||'')).catch(()=>setSecureUpdateLink(''));},[agent?.id]);
  const [copiedUpdateLink, setCopiedUpdateLink] = useState(false);

  const handleCopyUpdateLink = async () => {
    if (!agent) return;
    try {
      if(!secureUpdateLink)throw Error('Secure update link unavailable.');
      await navigator.clipboard.writeText(secureUpdateLink);
      setCopiedUpdateLink(true);
      setTimeout(() => setCopiedUpdateLink(false), 2000);
    } catch (err) {
      console.error('Failed to copy update link:', err);
    }
  };
  const [assignedRole, setAssignedRole] = useState('agent');
  const [assignedState, setAssignedState] = useState('');
  const [assignedLGA, setAssignedLGA] = useState('');
  const [assignedCluster, setAssignedCluster] = useState('');
  const [clustersList, setClustersList] = useState<{ id: string; title: string }[]>([]);
  const [assignmentUpdating, setAssignmentUpdating] = useState(false);
  const [assignmentMsg, setAssignmentMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    fetchAgentDetails();
    fetchClusters();
  }, [id]);

  const fetchClusters = async () => {
    try {
      const res = await fetch('/api/public/clusters');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.clusters)) {
          setClustersList(data.clusters);
        }
      }
    } catch (err) {
      console.error('Failed to load clusters:', err);
    }
  };

  const fetchAgentDetails = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/agents/${id}`);
      if (!res.ok) throw new Error('Failed to fetch agent details');
      const data: AgentDetails = await res.json();
      setAgent(data);

      const { parts } = parseAddressBlob(data.agent?.address);
      setAssignedRole(data.role || 'agent');
      setAssignedState(data.agent?.assignedState || '');
      setAssignedLGA(data.agent?.assignedLGA || '');
      setAssignedCluster(parts['Cluster'] || '');
    } catch (err) {
      setError('Error loading agent details');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusUpdate = async () => {
    if (!newStatus) return;
    setStatusUpdating(true);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/agents/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to update status');
      }
      setStatusMsg({ type: 'success', text: `Status updated to "${newStatus}"` });
      setNewStatus('');
      await fetchAgentDetails();
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to update status' });
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleAssignmentSave = async () => {
    setAssignmentUpdating(true);
    setAssignmentMsg(null);
    try {
      const payload: any = {
        role: assignedRole,
        assignedState,
        assignedLGA,
        cluster: assignedCluster === 'none' ? '' : assignedCluster,
      };

      const res = await fetch(`/api/agents/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to update operational assignment');
      }

      setAssignmentMsg({ type: 'success', text: 'Operational assignment & role updated successfully' });
      await fetchAgentDetails();
      setTimeout(() => setAssignmentMsg(null), 4000);
    } catch (err: any) {
      setAssignmentMsg({ type: 'error', text: err.message || 'Failed to update assignment' });
    } finally {
      setAssignmentUpdating(false);
    }
  };

  if (loading) return <div className="p-6 text-center text-muted-foreground dark:text-muted-foreground">Loading agent details…</div>;
  if (error) return <div className="p-6 text-center text-red-500">{error}</div>;
  if (!agent) return <div className="p-6 text-center text-muted-foreground dark:text-muted-foreground">Agent not found</div>;

  const initials = `${agent.firstName?.[0] ?? ''}${agent.lastName?.[0] ?? ''}`.toUpperCase() || '?';
  const photoUrl = agent.agent?.photoUrl;
  const { plain: plainAddress, parts: addressParts } = parseAddressBlob(agent.agent?.address);

  // Selected state node for LGA options
  const selectedStateNode = hierarchicalData.find(
    (s: any) => formatLocation(s.state) === assignedState
  );

  // Performance metrics based on agent role
  const isHouseholdAgent = agent.role === 'household_agent';
  const isSurveyAgent = agent.role === 'survey_agent';
  const isCorrectionAgent = agent.role === 'data_correction_agent';
  const isAgriBusinessAgent = agent.role === 'agri_business_agent';

  const farmersCount = agent.stats?.farmersCount ?? agent._count?.farmers ?? 0;
  const householdsCount = agent.stats?.householdsCount ?? agent._count?.capturedHouseholds ?? 0;
  const surveyCount = agent.stats?.surveyResponsesCount ?? 0;
  const correctionsCount = agent.stats?.correctionsCount ?? 0;
  const agriBusinessesCount = agent.stats?.agriBusinessesCount ?? agent._count?.createdAgriBusinesses ?? 0;

  return (
    <div className="space-y-6">
      {/* Breadcrumb Nav */}
      <div className="flex items-center gap-2 text-sm">
        <Link href="/agents" className="p-2 -ml-2 rounded-full hover:bg-muted dark:hover:bg-card text-muted-foreground dark:text-muted-foreground">
          <ArrowLeftIcon className="h-5 w-5" />
        </Link>
        <Link href="/agents" className="text-muted-foreground dark:text-muted-foreground hover:underline">Agents</Link>
        <span className="text-muted-foreground dark:text-muted-foreground">/</span>
        <span className="font-medium text-foreground dark:text-gray-100 truncate max-w-xs">{agent.displayName}</span>
      </div>

      {/* Profile Banner */}
      <div className="workspace-profile-banner overflow-hidden">
        <div className="p-5 flex flex-col xl:flex-row flex-wrap gap-5 items-start">
          {/* Passport Photo */}
          <div className="shrink-0 flex flex-col items-center gap-3">
            {photoUrl ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoUrl}
                  alt={agent.displayName}
                  className="h-20 w-20 rounded-lg object-cover ring-2 ring-gray-200 dark:ring-gray-700 shadow-none"
                />
                <Button variant="outline" size="sm" className="w-full text-xs h-7" asChild>
                  <a href={photoUrl} download={`agent-${agent.id}-photo`}>
                    Download Image
                  </a>
                </Button>
              </>
            ) : (
              <div className="h-20 w-20 rounded-lg bg-indigo-100 dark:bg-indigo-900/40 flex flex-col items-center justify-center text-indigo-600 dark:text-indigo-300 shadow-none ring-2 ring-gray-200 dark:ring-gray-700 select-none">
                <span className="text-4xl font-bold">{initials}</span>
                <span className="mt-1 text-[10px] text-indigo-400 dark:text-indigo-500">No photo</span>
              </div>
            )}
          </div>

          {/* Identity & quick stats */}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-start gap-3">
              <h1 className="text-2xl font-bold text-foreground dark:text-gray-100">{agent.displayName}</h1>
              <div className="flex gap-2 flex-wrap pt-0.5">
                <AgentTypeBadge role={agent.role} />
                <ApplicationStatusBadge status={agent.agent?.status} isActive={agent.isActive} /><span className="text-xs text-muted-foreground self-center">Account {agent.isActive ? 'enabled' : 'disabled'}</span>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-x-8 gap-y-3">
              <div className="text-sm">
                <p className="text-xs uppercase tracking-wide text-muted-foreground dark:text-muted-foreground mb-0.5">Email</p>
                <p className="text-foreground dark:text-gray-200 truncate">{agent.email}</p>
              </div>
              <div className="text-sm">
                <p className="text-xs uppercase tracking-wide text-muted-foreground dark:text-muted-foreground mb-0.5">Phone</p>
                <p className="text-foreground dark:text-gray-200">{agent.agent?.phone || agent.phoneNumber || '—'}</p>
              </div>
              <div className="text-sm">
                <p className="text-xs uppercase tracking-wide text-muted-foreground dark:text-muted-foreground mb-0.5">Location</p>
                <p className="text-foreground dark:text-gray-200">
                  {agent.agent?.state || '—'}{agent.agent?.localGovernment ? `, ${agent.agent.localGovernment}` : ''}
                </p>
              </div>
              <div className="text-sm">
                <p className="text-xs uppercase tracking-wide text-muted-foreground dark:text-muted-foreground mb-0.5">Joined</p>
                <p className="text-foreground dark:text-gray-200">{new Date(agent.createdAt).toLocaleDateString()}</p>
              </div>
            </div>

            {/* Role-specific summary quicklink */}
            {isHouseholdAgent ? (
              <div className="mt-3">
                <Link href={`/households?agentId=${agent.id}`} className="text-sm font-medium text-status-success dark:text-teal-400 hover:underline inline-flex items-center gap-1">
                  <span>{householdsCount} household{householdsCount !== 1 ? 's' : ''} captured</span> &rarr;
                </Link>
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {farmersCount > 0 && (
                  <Link href={`/farmers?agentId=${agent.id}`} className="text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1">
                    <span>{farmersCount} farmer{farmersCount !== 1 ? 's' : ''} registered</span> &rarr;
                  </Link>
                )}
                {householdsCount > 0 && (
                  <Link href={`/households?agentId=${agent.id}`} className="text-sm font-medium text-status-success dark:text-teal-400 hover:underline inline-flex items-center gap-1">
                    <span>{householdsCount} household{householdsCount !== 1 ? 's' : ''} captured</span> &rarr;
                  </Link>
                )}
              </div>
            )}
          </div>

          {/* Edit actions & request update */}
          <div className="workspace-profile-actions flex flex-wrap gap-2">
            {hasPermission(PERMISSIONS.AGENTS_UPDATE) && (
              <Link
                href={`/agents/${id}/edit`}
                className="inline-flex items-center px-4 py-2 border border-border dark:border-border rounded-md shadow-none text-sm font-medium text-muted-foreground dark:text-muted-foreground bg-card dark:bg-card hover:bg-muted dark:hover:bg-card"
              >
                <PencilIcon className="-ml-1 mr-2 h-4 w-4 text-muted-foreground dark:text-muted-foreground" />
                Edit Profile
              </Link>
            )}
            {hasPermission(PERMISSIONS.COMMUNICATIONS_SEND) && (
              <>
                <SendMessageDialog
                  recipientType="agent"
                  recipientId={agent.id}
                  recipientName={agent.displayName}
                  recipientEmail={agent.email}
                  recipientPhone={agent.agent?.phone || agent.phoneNumber}
                />
                <SendMessageDialog
                  recipientType="agent"
                  recipientId={agent.id}
                  recipientName={agent.displayName}
                  recipientEmail={agent.email}
                  recipientPhone={agent.agent?.phone || agent.phoneNumber}
                  defaultSubject="Please Update Your CCSA Profile"
                  defaultBody={`Hello ${agent.firstName},\n\nPlease use the secure link below to update your agent profile records (including NIN, bank details, and operational address).\n\nUpdate link:\n${secureUpdateLink}\n\nThank you,\nCCSA Admin`}
                  trigger={
                    <Button disabled={!secureUpdateLink} size="sm" variant="outline" className="gap-2 border-[#013358] text-primary hover:bg-accent dark:hover:bg-accent">
                      Request Update
                    </Button>
                  }
                />
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!secureUpdateLink}
                  onClick={handleCopyUpdateLink}
                  className="gap-2 border-border dark:border-border text-muted-foreground dark:text-muted-foreground hover:bg-muted dark:hover:bg-card"
                >
                  {copiedUpdateLink ? (
                    <>
                      <CheckIcon className="h-4 w-4 text-status-success dark:text-green-400" />
                      <span className="text-status-success dark:text-green-400">Update Link Copied!</span>
                    </>
                  ) : (
                    <>
                      <ClipboardDocumentIcon className="h-4 w-4 text-muted-foreground dark:text-muted-foreground" />
                      <span>Copy Update Link</span>
                    </>
                  )}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Content Grid */}
      <AgentAssignments agentId={agent.id}/>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Info */}
        <div className="lg:col-span-2 space-y-6">

          {/* ── Operational Assignment (With In-Place Editor) ── */}
          <div className="bg-card dark:bg-card shadow-none rounded-lg overflow-hidden border border-blue-100 dark:border-blue-900/50">
            <div className="px-5 py-4 bg-blue-50/50 dark:bg-blue-950/20 border-b border-border dark:border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BriefcaseIcon className="h-5 w-5 text-primary dark:text-primary" />
                <h3 className="text-base font-semibold text-foreground dark:text-gray-100">
                  Operational Assignment &amp; Role
                </h3>
              </div>
              {hasPermission(PERMISSIONS.AGENTS_UPDATE) && (
                <Button
                  size="sm"
                  variant={editAssignmentOpen ? 'secondary' : 'outline'}
                  onClick={() => setEditAssignmentOpen(!editAssignmentOpen)}
                  className="text-xs h-8"
                >
                  {editAssignmentOpen ? 'Cancel' : 'Change Assignment'}
                </Button>
              )}
            </div>

            <div className="px-5 py-5 space-y-5">
              {/* Quick Assignment Form */}
              {editAssignmentOpen && hasPermission(PERMISSIONS.AGENTS_UPDATE) ? (
                <div className="bg-blue-50/40 dark:bg-blue-900/10 p-4 rounded-lg border border-blue-200 dark:border-blue-800 space-y-4">
                  <p className="text-xs text-muted-foreground">
                    Update the agent&apos;s operational type, geographical deployment, and cluster directly without navigating away.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Agent Role / Type */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-muted-foreground dark:text-muted-foreground">Agent Type / Role</label>
                      <Select value={assignedRole} onValueChange={setAssignedRole}>
                        <SelectTrigger className="bg-card dark:bg-card">
                          <SelectValue placeholder="Select Agent Type" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="agent">Enrollment Agent (Farmers)</SelectItem>
                          <SelectItem value="household_agent">Household Enrollment Agent</SelectItem>
                          <SelectItem value="data_correction_agent">Correction Agent</SelectItem>
                          <SelectItem value="survey_agent">Survey Agent</SelectItem>
                          <SelectItem value="agri_business_agent">Agri-Business Agent</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Assigned State */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-muted-foreground dark:text-muted-foreground">Assigned State</label>
                      <Select
                        value={assignedState}
                        onValueChange={(val) => {
                          setAssignedState(val);
                          setAssignedLGA('');
                        }}
                      >
                        <SelectTrigger className="bg-card dark:bg-card">
                          <SelectValue placeholder="Select Assigned State" />
                        </SelectTrigger>
                        <SelectContent>
                          {states.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Assigned LGA */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-muted-foreground dark:text-muted-foreground">Assigned LGA</label>
                      <Select
                        value={assignedLGA}
                        onValueChange={setAssignedLGA}
                        disabled={!assignedState}
                      >
                        <SelectTrigger className="bg-card dark:bg-card">
                          <SelectValue placeholder={assignedState ? "Select Assigned LGA" : "Choose state first"} />
                        </SelectTrigger>
                        <SelectContent>
                          {selectedStateNode?.lgas.map((l: any) => {
                            const n = formatLocation(l.lga);
                            return <SelectItem key={n} value={n}>{n}</SelectItem>;
                          })}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Assigned Cluster */}
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-muted-foreground dark:text-muted-foreground">Assigned Cluster</label>
                      <Select
                        value={assignedCluster || 'none'}
                        onValueChange={(val) => setAssignedCluster(val === 'none' ? '' : val)}
                      >
                        <SelectTrigger className="bg-card dark:bg-card">
                          <SelectValue placeholder="Assign Cluster" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No Cluster (Unassigned)</SelectItem>
                          {clustersList.map((c) => (
                            <SelectItem key={c.id} value={c.title}>
                              {c.title}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 pt-2">
                    <Button
                      size="sm"
                      onClick={handleAssignmentSave}
                      disabled={assignmentUpdating}
                      className="bg-primary hover:bg-primary/90"
                    >
                      {assignmentUpdating && <ArrowPathIcon className="h-4 w-4 mr-2 animate-spin" />}
                      {assignmentUpdating ? 'Saving...' : 'Save Assignment'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setEditAssignmentOpen(false)}
                      disabled={assignmentUpdating}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : null}

              {assignmentMsg && (
                <div className={`p-3 rounded-md text-sm flex items-center gap-2 ${
                  assignmentMsg.type === 'success'
                    ? 'bg-status-success-soft text-status-success dark:bg-green-950/30 dark:text-green-300 border border-green-200'
                    : 'bg-status-danger-soft text-status-danger dark:bg-red-950/30 dark:text-red-300 border border-red-200'
                }`}>
                  <CheckCircleIcon className="h-4 w-4 shrink-0" />
                  {assignmentMsg.text}
                </div>
              )}

              {/* View current assignment */}
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5">
                <Field label="Current Role / Agent Type">
                  <AgentTypeBadge role={agent.role} />
                </Field>
                <Field label="Assigned Cluster">
                  {addressParts['Cluster'] ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-accent dark:bg-blue-900/30 px-3 py-1 text-xs font-semibold text-primary dark:text-primary border border-border dark:border-blue-700">
                      <BuildingLibraryIcon className="h-3.5 w-3.5" />
                      {addressParts['Cluster']}
                    </span>
                  ) : (
                    'Not Assigned'
                  )}
                </Field>
                <Field label="Assigned State">{agent.agent?.assignedState || 'Not Assigned'}</Field>
                <Field label="Assigned LGA">{agent.agent?.assignedLGA || 'Not Assigned'}</Field>
                {agent.agent?.assignedWards && agent.agent.assignedWards.length > 0 && (
                  <div className="sm:col-span-2">
                    <dt className="text-sm font-medium text-muted-foreground dark:text-muted-foreground">Assigned Wards</dt>
                    <dd className="mt-2 flex flex-wrap gap-1">
                      {agent.agent.assignedWards.map(w => (
                        <span key={w} className="inline-flex items-center rounded-full bg-accent dark:bg-blue-900/30 px-2 py-0.5 text-xs text-primary dark:text-primary">{w}</span>
                      ))}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          {/* ── Personal Information ── */}
          <div className="workspace-profile-banner overflow-hidden">
            <div className="px-4 py-5 sm:px-6 border-b border-border dark:border-border flex items-center gap-2">
              <UserIcon className="h-5 w-5 text-muted-foreground dark:text-muted-foreground" />
              <h3 className="text-lg leading-6 font-medium text-foreground dark:text-gray-100">Personal Information</h3>
            </div>
            <div className="px-4 py-5 sm:p-6">
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5">
                <Field label="Full Name">
                  {agent.firstName} {agent.agent?.middleName ? `${agent.agent.middleName} ` : ''}{agent.lastName}
                </Field>
                <Field label="Email">{agent.email}</Field>
                <Field label="Phone">{agent.agent?.phone || agent.phoneNumber}</Field>
                <Field label="WhatsApp">{agent.agent?.whatsAppNumber || '—'}</Field>
                <Field label="Alternative Phone">{agent.agent?.alternativePhone || '—'}</Field>
                <Field label="NIN">
                  {agent.agent?.nin ? (
                    <span className="font-mono">{agent.agent.nin}</span>
                  ) : (
                    '—'
                  )}
                </Field>
                <Field label="BVN">
                  {agent.agent?.bvn ? (
                    <span className="font-mono">{agent.agent.bvn}</span>
                  ) : (
                    '—'
                  )}
                </Field>
                <Field label="Date of Birth">
                  {agent.agent?.dateOfBirth ? new Date(agent.agent.dateOfBirth).toLocaleDateString() : '—'}
                </Field>
                <Field label="Gender">{agent.agent?.gender || '—'}</Field>
                <Field label="Marital Status">{agent.agent?.maritalStatus || '—'}</Field>
                <Field label="Joined">{new Date(agent.createdAt).toLocaleDateString()}</Field>
                <Field label="Last Login">
                  {agent.lastLogin ? new Date(agent.lastLogin).toLocaleString() : 'Never'}
                </Field>
              </dl>
            </div>
          </div>

          {/* ── Residential Location ── */}
          <div className="workspace-profile-banner overflow-hidden">
            <div className="px-4 py-5 sm:px-6 border-b border-border dark:border-border flex items-center gap-2">
              <MapPinIcon className="h-5 w-5 text-muted-foreground dark:text-muted-foreground" />
              <h3 className="text-lg leading-6 font-medium text-foreground dark:text-gray-100">Residential Location</h3>
            </div>
            <div className="px-4 py-5 sm:p-6">
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5">
                <Field label="State">{agent.agent?.state || '—'}</Field>
                <Field label="LGA">{agent.agent?.localGovernment || '—'}</Field>
                <Field label="Ward">{agent.agent?.ward || '—'}</Field>
                <Field label="Polling Unit">{agent.agent?.pollingUnit || '—'}</Field>
                <Field label="City">{agent.agent?.city || '—'}</Field>
                {plainAddress && (
                  <div className="sm:col-span-2">
                    <dt className="text-sm font-medium text-muted-foreground dark:text-muted-foreground">Residential Address / Note</dt>
                    <dd className="mt-1 text-sm text-foreground dark:text-gray-100 whitespace-pre-line">{plainAddress}</dd>
                  </div>
                )}
              </dl>
            </div>
          </div>

          {/* ── Education & Background ── */}
          <div className="workspace-profile-banner overflow-hidden">
            <div className="px-4 py-5 sm:px-6 border-b border-border dark:border-border flex items-center gap-2">
              <AcademicCapIcon className="h-5 w-5 text-muted-foreground dark:text-muted-foreground" />
              <h3 className="text-lg leading-6 font-medium text-foreground dark:text-gray-100">Education &amp; Background</h3>
            </div>
            <div className="px-4 py-5 sm:p-6 space-y-5">
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-5">
                <Field label="Education Level">{agent.agent?.employmentStatus || '—'}</Field>
                <Field label="Course of Study">{agent.agent?.employmentType || addressParts['Course of Study'] || '—'}</Field>
                {addressParts['Enrollment Code'] && (
                  <Field label="Enrollment Code"><span className="font-mono">{addressParts['Enrollment Code']}</span></Field>
                )}
                {addressParts['Cluster'] && (
                  <Field label="Cluster">{addressParts['Cluster']}</Field>
                )}
              </dl>
              {addressParts['Job History'] && (
                <div>
                  <dt className="text-sm font-medium text-muted-foreground dark:text-muted-foreground">Work History</dt>
                  <dd className="mt-2 text-sm text-foreground dark:text-gray-100 whitespace-pre-line bg-muted dark:bg-gray-700/40 rounded-md p-3">{addressParts['Job History']}</dd>
                </div>
              )}
              {addressParts['Cover Note'] && (
                <div>
                  <dt className="text-sm font-medium text-muted-foreground dark:text-muted-foreground">Motivation / Cover Note</dt>
                  <dd className="mt-2 text-sm text-foreground dark:text-gray-100 italic bg-muted dark:bg-gray-700/40 rounded-md p-3">{addressParts['Cover Note']}</dd>
                </div>
              )}
            </div>
          </div>

          {/* ── Bank Details ── */}
          <div className="workspace-profile-banner overflow-hidden">
            <div className="px-4 py-5 sm:px-6 border-b border-border dark:border-border flex items-center gap-2">
              <BuildingLibraryIcon className="h-5 w-5 text-muted-foreground dark:text-muted-foreground" />
              <h3 className="text-lg leading-6 font-medium text-foreground dark:text-gray-100">Bank Details</h3>
            </div>
            <div className="px-4 py-5 sm:p-6">
              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-5">
                <Field label="Bank Name">{agent.agent?.bankName || '—'}</Field>
                <Field label="Account Number">
                  <span className="font-mono">{agent.agent?.accountNumber || '—'}</span>
                </Field>
                <Field label="Account Name">{agent.agent?.accountName || '—'}</Field>
              </dl>
            </div>
          </div>

        </div>

        {/* Sidebar */}
        <div className="space-y-6">

          {/* Application Status update */}
          {hasPermission(PERMISSIONS.AGENTS_UPDATE) && (
            <div className="workspace-profile-banner overflow-hidden">
              <div className="px-4 py-4 border-b border-border dark:border-border">
                <h3 className="text-base font-medium text-foreground dark:text-gray-100">Application Status</h3>
              </div>
              <div className="px-4 py-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-muted-foreground dark:text-muted-foreground">Current</span>
                  <ApplicationStatusBadge status={agent.agent?.status} isActive={agent.isActive} /><span className="text-xs text-muted-foreground self-center">Account {agent.isActive ? 'enabled' : 'disabled'}</span>
                </div>
                <Select value={newStatus} onValueChange={setNewStatus}>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Change status to…" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Applied">Applied</SelectItem>
                    <SelectItem value="CallForInterview">Call For Interview</SelectItem>
                    <SelectItem value="Accepted">Accepted</SelectItem>
                    <SelectItem value="Enrolled">Enrolled / Active</SelectItem>
                    <SelectItem value="Rejected">Rejected</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  className="w-full bg-primary hover:bg-primary/90"
                  onClick={handleStatusUpdate}
                  disabled={!newStatus || statusUpdating}
                >
                  {statusUpdating ? 'Updating…' : 'Update Status'}
                </Button>
                {statusMsg && (
                  <p className={`text-xs ${statusMsg.type === 'success' ? 'text-status-success dark:text-green-400' : 'text-status-danger dark:text-red-400'}`}>
                    {statusMsg.text}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Performance Card — Tailored by Agent Type */}
          <div className="workspace-profile-banner overflow-hidden">
            <div className="px-4 py-5 sm:px-6 border-b border-border dark:border-border">
              <h3 className="text-base font-semibold text-foreground dark:text-gray-100">Agent Performance</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Based on agent enrollment assignment</p>
            </div>

            <div className="px-4 py-5 sm:p-6 space-y-4">
              {/* Primary Role Metric */}
              {isHouseholdAgent ? (
                <div className="flex items-center">
                  <div className="shrink-0 bg-teal-600 rounded-md p-3">
                    <HomeIcon className="h-6 w-6 text-white" />
                  </div>
                  <div className="ml-4 w-0 flex-1">
                    <dl>
                      <dt className="text-xs font-medium text-muted-foreground dark:text-muted-foreground uppercase tracking-wider">
                        Households Enrolled
                      </dt>
                      <dd>
                        <div className="text-2xl font-bold text-foreground dark:text-gray-100">
                          {householdsCount}
                        </div>
                      </dd>
                    </dl>
                  </div>
                </div>
              ) : isSurveyAgent ? (
                <div className="flex items-center">
                  <div className="shrink-0 bg-purple-600 rounded-md p-3">
                    <ClipboardDocumentCheckIcon className="h-6 w-6 text-white" />
                  </div>
                  <div className="ml-4 w-0 flex-1">
                    <dl>
                      <dt className="text-xs font-medium text-muted-foreground dark:text-muted-foreground uppercase tracking-wider">
                        Surveys Completed
                      </dt>
                      <dd>
                        <div className="text-2xl font-bold text-foreground dark:text-gray-100">
                          {surveyCount}
                        </div>
                      </dd>
                    </dl>
                  </div>
                </div>
              ) : isCorrectionAgent ? (
                <div className="flex items-center">
                  <div className="shrink-0 bg-amber-600 rounded-md p-3">
                    <DocumentMagnifyingGlassIcon className="h-6 w-6 text-white" />
                  </div>
                  <div className="ml-4 w-0 flex-1">
                    <dl>
                      <dt className="text-xs font-medium text-muted-foreground dark:text-muted-foreground uppercase tracking-wider">
                        Corrections Handled
                      </dt>
                      <dd>
                        <div className="text-2xl font-bold text-foreground dark:text-gray-100">
                          {correctionsCount}
                        </div>
                      </dd>
                    </dl>
                  </div>
                </div>
              ) : isAgriBusinessAgent ? (
                <div className="flex items-center">
                  <div className="shrink-0 bg-indigo-600 rounded-md p-3">
                    <BuildingStorefrontIcon className="h-6 w-6 text-white" />
                  </div>
                  <div className="ml-4 w-0 flex-1">
                    <dl>
                      <dt className="text-xs font-medium text-muted-foreground dark:text-muted-foreground uppercase tracking-wider">
                        Agri-Businesses Registered
                      </dt>
                      <dd>
                        <div className="text-2xl font-bold text-foreground dark:text-gray-100">
                          {agriBusinessesCount}
                        </div>
                      </dd>
                    </dl>
                  </div>
                </div>
              ) : householdsCount > 0 && farmersCount === 0 ? (
                <div className="flex items-center">
                  <div className="shrink-0 bg-teal-600 rounded-md p-3">
                    <HomeIcon className="h-6 w-6 text-white" />
                  </div>
                  <div className="ml-4 w-0 flex-1">
                    <dl>
                      <dt className="text-xs font-medium text-muted-foreground dark:text-muted-foreground uppercase tracking-wider">
                        Households Enrolled
                      </dt>
                      <dd>
                        <div className="text-2xl font-bold text-foreground dark:text-gray-100">
                          {householdsCount}
                        </div>
                      </dd>
                    </dl>
                  </div>
                </div>
              ) : (
                <div className="flex items-center">
                  <div className="shrink-0 bg-primary rounded-md p-3">
                    <BriefcaseIcon className="h-6 w-6 text-white" />
                  </div>
                  <div className="ml-4 w-0 flex-1">
                    <dl>
                      <dt className="text-xs font-medium text-muted-foreground dark:text-muted-foreground uppercase tracking-wider">
                        Farmers Registered
                      </dt>
                      <dd>
                        <div className="text-2xl font-bold text-foreground dark:text-gray-100">
                          {farmersCount}
                        </div>
                      </dd>
                    </dl>
                  </div>
                </div>
              )}

              {/* Multi-Metric Breakdown (all categories including Agri-Business) */}
              <div className="pt-3 border-t border-border dark:border-gray-700/60 grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="bg-muted dark:bg-gray-700/40 p-2 rounded">
                  <span className="text-muted-foreground dark:text-muted-foreground block">Farmers</span>
                  <span className="font-semibold text-foreground dark:text-gray-100">{farmersCount}</span>
                </div>
                <div className="bg-muted dark:bg-gray-700/40 p-2 rounded">
                  <span className="text-muted-foreground dark:text-muted-foreground block">Households</span>
                  <span className="font-semibold text-foreground dark:text-gray-100">{householdsCount}</span>
                </div>
                <div className="bg-muted dark:bg-gray-700/40 p-2 rounded">
                  <span className="text-muted-foreground dark:text-muted-foreground block">Surveys</span>
                  <span className="font-semibold text-foreground dark:text-gray-100">{surveyCount}</span>
                </div>
                <div className="bg-muted dark:bg-gray-700/40 p-2 rounded">
                  <span className="text-muted-foreground dark:text-muted-foreground block">Corrections</span>
                  <span className="font-semibold text-foreground dark:text-gray-100">{correctionsCount}</span>
                </div>
                <div className="bg-muted dark:bg-gray-700/40 p-2 rounded col-span-2 sm:col-span-1">
                  <span className="text-muted-foreground dark:text-muted-foreground block">Agri-Business</span>
                  <span className="font-semibold text-foreground dark:text-gray-100">{agriBusinessesCount}</span>
                </div>
              </div>
            </div>

            {/* Quick-links based on role */}
            <div className="bg-muted dark:bg-gray-700/50 px-4 py-3 sm:px-6 text-xs">
              {isHouseholdAgent ? (
                <Link href={`/households?agentId=${agent.id}`} className="font-medium text-status-success dark:text-teal-400 hover:underline">
                  View all enrolled households &rarr;
                </Link>
              ) : isSurveyAgent ? (
                <Link href="/surveys" className="font-medium text-purple-600 dark:text-purple-400 hover:underline">
                  View survey responses &rarr;
                </Link>
              ) : isCorrectionAgent ? (
                <Link href="/corrections" className="font-medium text-status-warning dark:text-amber-400 hover:underline">
                  View data corrections &rarr;
                </Link>
              ) : isAgriBusinessAgent ? (
                <Link href="/agribusiness" className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
                  View agribusiness leads &rarr;
                </Link>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <Link href={`/farmers?agentId=${agent.id}`} className="font-medium text-primary dark:text-primary hover:underline">
                    View all registered farmers &rarr;
                  </Link>
                  {householdsCount > 0 && (
                    <Link href={`/households?agentId=${agent.id}`} className="font-medium text-status-success dark:text-teal-400 hover:underline">
                      View captured households ({householdsCount}) &rarr;
                    </Link>
                  )}
                </div>
              )}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
