"use client";

import {LocationFields} from '@/components/workspace/location-fields';
import { useState, useEffect, useCallback, Suspense } from "react";
import { useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { usePermissions } from "@/components/PermissionProvider";
import { PERMISSIONS } from "@/lib/permissions";

// UI components
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { formatPollingUnit } from "@/lib/textUtils";

// Icons
import {
  HomeIcon,
  BoltIcon,
  ArrowDownTrayIcon,
  MagnifyingGlassIcon,
  EyeIcon,
  ArrowPathIcon,
  TrashIcon,
  DocumentTextIcon,
  PhoneIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";

function HouseholdsDirectoryContent() {
  const { data: session, status } = useSession();
  const router = useRouter();
  const searchParams = useSearchParams();
  const agentId = searchParams.get("agentId") || "";
  const clusterId=searchParams.get("clusterId")||"";
  const includeSubclusters=searchParams.get("includeSubclusters")||"true";
  const { hasPermission, loading: permissionsLoading } = usePermissions();

  const [households, setHouseholds] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({
    totalHouseholds: 0,
    totalMembers: 0,
    totalChildren: 0,
    totalCommercialCustomers: 0,
    pueAdopters: 0,
  });
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [telcoFilter, setTelcoFilter] = useState("all");
  const [pueFilter, setPueFilter] = useState("all");
  const [networkFilter, setNetworkFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [location,setLocation]=useState({state:'',lga:'',ward:'',pollingUnit:'',min_children:'',min_wives:'',min_animals:'',sort:'newest'});
  const [appliedLocation,setAppliedLocation]=useState(location);
  const [page, setPage] = useState(1);
  const [showAllColumns, setShowAllColumns] = useState(false);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  // Debounce search input to avoid pounding the database on every keystroke
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  // Deletion request state
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [targetHousehold, setTargetHousehold] = useState<any | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [isSubmittingDelete, setIsSubmittingDelete] = useState(false);

  // Phone verification & bulk audit state
  const [phoneAuditOpen, setPhoneAuditOpen] = useState(false);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditData, setAuditData] = useState<any | null>(null);
  const [batchRunning, setBatchRunning] = useState<string | null>(null);
  const [batchResultMsg, setBatchResultMsg] = useState<string | null>(null);

  // Single-row phone verification modal
  const [verifyPhoneHousehold, setVerifyPhoneHousehold] = useState<any | null>(null);
  const [otpVerificationId, setOtpVerificationId] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [phoneVerifyBusy, setPhoneVerifyBusy] = useState(false);
  const [phoneVerifyMsg, setPhoneVerifyMsg] = useState<string | null>(null);

  const loadPhoneAudit = async () => {
    setAuditLoading(true);
    setBatchResultMsg(null);
    try {
      const res = await fetch("/api/households/verify-phones");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to audit phones");
      setAuditData(data);
    } catch (e: any) {
      setBatchResultMsg(`Audit error: ${e.message}`);
    } finally {
      setAuditLoading(false);
    }
  };

  const runBatchPhoneVerify = async (mode: "nimc_match" | "termii_status") => {
    setBatchRunning(mode);
    setBatchResultMsg(null);
    try {
      const res = await fetch("/api/households/verify-phones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, limit: 25 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Batch verification failed");
      setBatchResultMsg(
        mode === "nimc_match"
          ? `NIMC Match: checked ${data.checked}, verified ${data.verified}, mismatched ${data.mismatched}, failed ${data.failed}.`
          : `Termii SIM Status: checked ${data.checked}, active & verified ${data.verified}, unreachable ${data.unreachable}, failed ${data.failed}.`
      );
      await Promise.all([loadPhoneAudit(), fetchHouseholds()]);
    } catch (e: any) {
      setBatchResultMsg(`Error: ${e.message}`);
    } finally {
      setBatchRunning(null);
    }
  };

  const handleSendSingleOtp = async () => {
    if (!verifyPhoneHousehold) return;
    setPhoneVerifyBusy(true);
    setPhoneVerifyMsg(null);
    try {
      const res = await fetch("/api/households/verify-phones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "send_otp", householdId: verifyPhoneHousehold.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send OTP");
      setOtpVerificationId(data.verificationId);
      setPhoneVerifyMsg("OTP sent via Termii SMS. Enter the 6-digit code below.");
    } catch (e: any) {
      setPhoneVerifyMsg(`Error: ${e.message}`);
    } finally {
      setPhoneVerifyBusy(false);
    }
  };

  const handleVerifySingleOtp = async () => {
    if (!verifyPhoneHousehold || !otpVerificationId || !otpCode.trim()) return;
    setPhoneVerifyBusy(true);
    setPhoneVerifyMsg(null);
    try {
      const res = await fetch("/api/households/verify-phones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "verify_otp",
          householdId: verifyPhoneHousehold.id,
          verificationId: otpVerificationId,
          code: otpCode.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Invalid OTP code");
      setVerifyPhoneHousehold(null);
      setOtpVerificationId(null);
      setOtpCode("");
      await fetchHouseholds();
    } catch (e: any) {
      setPhoneVerifyMsg(`Error: ${e.message}`);
    } finally {
      setPhoneVerifyBusy(false);
    }
  };

  const handleManualVerifyPhone = async () => {
    if (!verifyPhoneHousehold) return;
    setPhoneVerifyBusy(true);
    setPhoneVerifyMsg(null);
    try {
      const res = await fetch("/api/households/verify-phones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "manual_verify", householdId: verifyPhoneHousehold.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to verify phone");
      setVerifyPhoneHousehold(null);
      await fetchHouseholds();
    } catch (e: any) {
      setPhoneVerifyMsg(`Error: ${e.message}`);
    } finally {
      setPhoneVerifyBusy(false);
    }
  };

  const handleDeleteRequest = async () => {
    if (!targetHousehold || !deleteReason.trim()) return;
    setIsSubmittingDelete(true);
    try {
      const res = await fetch("/api/households/delete-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          householdId: targetHousehold.id,
          reason: deleteReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit delete request");
      }
      setDeleteDialogOpen(false);
      setTargetHousehold(null);
      setDeleteReason("");
      alert(
        "Deletion request submitted successfully. It will be reviewed by an administrator.",
      );
    } catch (err: any) {
      alert(err.message || "Failed to submit delete request");
    } finally {
      setIsSubmittingDelete(false);
    }
  };

  const fetchHouseholds = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMessage(null);
      const params = new URLSearchParams({
        page: page.toString(),
        limit: "20",
      });
      if (debouncedSearch.trim())
        params.append("search", debouncedSearch.trim());
      if (telcoFilter !== "all") params.append("telco", telcoFilter);
      if (pueFilter === "yes") params.append("hasPue", "true");
      if (pueFilter === "no") params.append("hasPue", "false");
      if (networkFilter !== "all") params.append("network", networkFilter);
      if (statusFilter !== "all") params.append("status", statusFilter);
      if (agentId) params.append("agentId", agentId);
      if(clusterId){params.set("clusterId",clusterId);params.set("includeSubclusters",includeSubclusters);}

      Object.entries(appliedLocation).forEach(([key,value])=>{if(value)params.set(key,value);});
      const res = await fetch(`/api/households?${params.toString()}`);
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(
          errorData.error || `Failed to load households (HTTP ${res.status})`,
        );
      }
      const data = await res.json();
      setHouseholds(data.households || []);
      setStats(data.stats || {});
      setTotalPages(data.pagination?.pages || 1);
      setTotalCount(data.pagination?.total || 0);
    } catch (err: any) {
      console.error("Error fetching households:", err);
      setErrorMessage(err.message || "Failed to load households");
    } finally {
      setLoading(false);
    }
  }, [
    page,
    debouncedSearch,
    telcoFilter,
    pueFilter,
    networkFilter,
    statusFilter,
    agentId,clusterId,includeSubclusters,appliedLocation,
  ]);

  useEffect(() => {
    if (status === "loading" || permissionsLoading) return;
    if (status === "unauthenticated") {
      router.push("/auth/signin");
      return;
    }
    const userRole = (session?.user as any)?.role?.toLowerCase();
    const isPrivileged = ["admin", "super_admin", "manager"].includes(userRole);
    if (
      !isPrivileged &&
      !hasPermission(PERMISSIONS.HOUSEHOLDS_READ) &&
      !hasPermission(PERMISSIONS.FARMERS_READ) &&
      !hasPermission(PERMISSIONS.DASHBOARD_ACCESS)
    ) {
      router.push("/dashboard");
      return;
    }
    fetchHouseholds();
  }, [status, permissionsLoading, fetchHouseholds]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setDebouncedSearch(search);
    setAppliedLocation(location);
    setPage(1);
  };

  const handleExportCsv = () => {
    const params = new URLSearchParams({ export: "csv" });
    if (debouncedSearch.trim()) params.append("search", debouncedSearch.trim());
    if (telcoFilter !== "all") params.append("telco", telcoFilter);
    if (pueFilter === "yes") params.append("hasPue", "true");
    if (pueFilter === "no") params.append("hasPue", "false");
    if (networkFilter !== "all") params.append("network", networkFilter);
    if (statusFilter !== "all") params.append("status", statusFilter);
    if (agentId) params.append("agentId", agentId);
      if(clusterId){params.set("clusterId",clusterId);params.set("includeSubclusters",includeSubclusters);}

    Object.entries(appliedLocation).forEach(([key,value])=>{if(value)params.set(key,value);});
    window.open(`/api/households?${params.toString()}`, "_blank");
  };

  return (
    <div className="registry-page w-full min-w-0 space-y-5">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground dark:text-gray-100">
            Household Interventions
          </h1>
          <p className="text-sm text-muted-foreground dark:text-muted-foreground mt-1">
            Capture, trace, and manage individuals, households, connectivity,
            and productive use of energy.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={fetchHouseholds}
            disabled={loading}
            className="gap-1.5 border-border text-primary hover:bg-muted"
          >
            <ArrowPathIcon
              className={`size-4 ${loading ? "animate-spin" : ""}`}
            />{" "}
            Refresh
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setPhoneAuditOpen(true);
              loadPhoneAudit();
            }}
            className="gap-1.5 border-border text-primary hover:bg-muted"
          >
            <ShieldCheckIcon className="size-4" /> Verify Phones
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!hasPermission(PERMISSIONS.HOUSEHOLDS_EXPORT)&&!hasPermission(PERMISSIONS.REPORTS_EXPORT)}
            onClick={handleExportCsv}
            className="gap-1.5 border-border text-primary hover:bg-muted"
          >
            <ArrowDownTrayIcon className="size-4" /> Export CSV
          </Button>
        </div>
      </div>

      {/* Error alert if any */}
      {errorMessage && (
        <div className="rounded-lg border border-red-200 bg-status-danger-soft p-4 text-sm text-status-danger flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-semibold">Notice:</span>
            <span>{errorMessage}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchHouseholds}
            className="border-red-300 text-status-danger hover:bg-status-danger-soft"
          >
            Retry
          </Button>
        </div>
      )}

      <div className="registry-summary-strip">
        {[
          ["Households", "totalHouseholds"],
          ["Residents", "totalMembers"],
          ["Children", "totalChildren"],
          ["PUE adopters", "pueAdopters"],
          ["Wives", "totalWives"],
          ["Small ruminants", "smallRuminants"],
          ["Large ruminants", "largeRuminants"],
          ["Birds", "birds"],
        ].map(([label, key]) => (
          <span key={key}>
            {label}
            <strong>
              {loading ? "—" : (stats[key] ?? 0).toLocaleString()}
            </strong>
          </span>
        ))}
        <Link
          className="registry-insights-link"
          href="/analytics?dataset=households"
        >
          Explore insights →
        </Link>
      </div>

      {/* Active agent filter notice */}
      {agentId && (
        <div className="flex items-center justify-between px-4 py-2.5 bg-status-success-soft dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 rounded-lg text-sm text-status-success dark:text-teal-200">
          <span>
            Filtering households captured by Agent ID:{" "}
            <code className="font-mono font-semibold px-1.5 py-0.5 rounded bg-status-success-soft dark:bg-teal-900/60">
              {agentId}
            </code>
          </span>
          <Link
            href="/households"
            className="underline font-medium hover:text-status-success dark:hover:text-white"
          >
            Clear Agent Filter
          </Link>
        </div>
      )}

      {/* 3. Filter Bar */}
      <Card className="border-border dark:border-border bg-card dark:bg-card shadow-none">
        <CardContent className="pt-4 pb-4">
          <form
            onSubmit={handleSearchSubmit}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3"
          >
            <LocationFields value={location} onChange={next=>setLocation({...location,...next})}/>{(['min_children','min_wives','min_animals'] as const).map(key=><label key={key} className="grid gap-1 text-xs text-muted-foreground">{{state:'State',lga:'LGA',ward:'Ward',pollingUnit:'Polling unit',min_children:'Minimum children',min_wives:'Minimum wives',min_animals:'Minimum animals'}[key]}<Input type={key.startsWith('min_')?'number':'text'} min="0" value={location[key]} onChange={e=>setLocation({...location,[key]:e.target.value})} placeholder="All"/></label>)}
            <label className="grid gap-1 text-xs text-muted-foreground">Sort by<select className="h-9 rounded-md border bg-background px-2" value={location.sort} onChange={e=>setLocation({...location,sort:e.target.value})}>{[['newest','Newest'],['oldest','Oldest'],['state','State'],['lga','LGA'],['ward','Ward'],['pollingUnit','Polling unit'],['children','Children · highest'],['wives','Wives · highest'],['animals','Animals · highest']].map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
            <Button type="submit">Apply location & counts</Button>
            {/* Search */}
            <div className="lg:col-span-2 relative">
              <MagnifyingGlassIcon className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                placeholder="Search House No, Leader, NIN, Phone…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 text-sm"
              />
            </div>

            {/* Telco Filter */}
            <Select
              value={telcoFilter}
              onValueChange={(val) => {
                setTelcoFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Telco Provider" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Telcos</SelectItem>
                <SelectItem value="MTN">MTN</SelectItem>
                <SelectItem value="AIRTEL">Airtel</SelectItem>
                <SelectItem value="GLO">Glo</SelectItem>
                <SelectItem value="9MOBILE">9mobile</SelectItem>
              </SelectContent>
            </Select>

            {/* Network Filter */}
            <Select
              value={networkFilter}
              onValueChange={(val) => {
                setNetworkFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Network Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Networks</SelectItem>
                <SelectItem value="5G">5G</SelectItem>
                <SelectItem value="4G">4G</SelectItem>
                <SelectItem value="3G">3G</SelectItem>
                <SelectItem value="2G">2G</SelectItem>
              </SelectContent>
            </Select>

            {/* PUE Filter */}
            <Select
              value={pueFilter}
              onValueChange={(val) => {
                setPueFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Productive Power (PUE)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Households</SelectItem>
                <SelectItem value="yes">PUE Active (Yes)</SelectItem>
                <SelectItem value="no">Residential Only (No)</SelectItem>
              </SelectContent>
            </Select>

            {/* Status Filter */}
            <Select
              value={statusFilter}
              onValueChange={(val) => {
                setStatusFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger className="text-sm">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="Captured">Captured</SelectItem>
                <SelectItem value="Validated">Validated</SelectItem>
                <SelectItem value="InterventionApproved">Approved</SelectItem>
                <SelectItem value="Disbursed">Disbursed</SelectItem>
              </SelectContent>
            </Select>
          </form>
        </CardContent>
      </Card>

      <div className="registry-table-tools">
        <span>{totalCount.toLocaleString()} households</span>
        <Button
          variant="outline"
          size="sm"
          aria-pressed={showAllColumns}
          onClick={() => setShowAllColumns((v) => !v)}
        >
          {showAllColumns ? "Essential columns" : "Show all columns"}
        </Button>
      </div>
      {/* 4. Table */}
      <Card
        className="household-registry-table border-border bg-card shadow-none overflow-hidden"
        data-details={showAllColumns}
      >
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted dark:bg-gray-800/80 border-b border-border dark:border-border">
                <TableHead className="w-40 font-semibold">
                  House Number
                </TableHead>
                <TableHead className="font-semibold">
                  House Leader & NIN
                </TableHead>
                <TableHead className="font-semibold">Location</TableHead>
                <TableHead className="font-semibold text-center">
                  Dependents
                </TableHead>
                <TableHead className="font-semibold">Telco / Network</TableHead>
                <TableHead className="font-semibold">
                  Animals & PUE
                </TableHead>
                <TableHead className="font-semibold">Status</TableHead>
                <TableHead className="font-semibold">Agent</TableHead>
                <TableHead className="text-right font-semibold">
                  Action
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell
                    colSpan={9}
                    className="text-center py-12 text-muted-foreground"
                  >
                    <div className="flex flex-col items-center justify-center gap-2">
                      <ArrowPathIcon className="size-5 animate-spin text-primary" />
                      <span className="text-xs font-medium text-muted-foreground">
                        Loading household records…
                      </span>
                    </div>
                  </TableCell>
                </TableRow>
              ) : households.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-12">
                    <HomeIcon className="mx-auto size-10 text-muted-foreground mb-2" />
                    <p className="text-sm font-medium text-muted-foreground">
                      No households captured yet
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Household records captured from the mobile app will
                      automatically appear here.
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                households.map((h) => (
                  <TableRow key={h.id} className="hover:bg-slate-50/50">
                    {/* House Number */}
                    <TableCell className="font-mono text-xs font-semibold text-primary">
                      <Link
                        href={`/households/${h.id}`}
                        className="hover:underline flex items-center gap-1.5"
                      >
                        <Badge
                          variant="outline"
                          className="font-mono bg-muted text-primary border-border hover:bg-[#E3EFF7]"
                        >
                          {h.houseNumber}
                        </Badge>
                      </Link>
                    </TableCell>
                    {/* House Leader */}
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="h-9 w-9 border">
                          {h.headPhotoUrl ? (
                            <AvatarImage src={h.headPhotoUrl} alt="Face" />
                          ) : (
                            <AvatarFallback className="bg-muted text-muted-foreground text-xs font-bold">
                              {h.headFirstName?.[0]}
                              {h.headLastName?.[0]}
                            </AvatarFallback>
                          )}
                        </Avatar>
                        <div>
                          <p className="font-medium text-sm text-foreground">
                            {h.headFirstName} {h.headLastName}
                          </p>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
                            <span>{h.headPhone}</span>
                            {h.headPhoneVerified ? (
                              <Badge
                                variant="outline"
                                className="text-[10px] bg-status-success-soft text-status-success border-emerald-200 py-0 px-1"
                              >
                                Validated
                              </Badge>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setVerifyPhoneHousehold(h);
                                  setOtpVerificationId(null);
                                  setOtpCode("");
                                  setPhoneVerifyMsg(null);
                                }}
                                title="Click to validate this phone number"
                                className="inline-flex items-center rounded-full border border-amber-200 bg-status-warning-soft px-1.5 py-0 text-[10px] font-medium text-status-warning hover:bg-amber-100 cursor-pointer"
                              >
                                Not Validated • Verify
                              </button>
                            )}
                            {h.headNin && (
                              <span className="font-mono bg-muted px-1 rounded text-[11px]">
                                NIN: {h.headNin}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </TableCell>

                    {/* Location */}
                    <TableCell>
                      <p className="text-sm text-foreground font-medium">
                        {h.ward}, {h.lga}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {h.state} • PU: {formatPollingUnit(h.pollingUnit)}
                      </p>
                    </TableCell>

                    {/* Dependents */}
                    <TableCell className="text-center">
                      <Badge
                        variant="secondary"
                        className="font-semibold text-xs"
                      >
                        {h.totalHouseholdMembers ||
                          1 +
                            (h.wivesCount || 0) +
                            (h.childrenCount || 0) +
                            (h.otherDependentsCount || 0)}{" "}
                        Members
                      </Badge>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {h.wivesCount || 0} W • {h.childrenCount || 0} Ch
                      </p>
                    </TableCell>

                    {/* Telco / Network */}
                    <TableCell>
                      <div className="flex flex-wrap gap-1 items-center">
                        {(h.telcoProviders || []).length > 0 ? (
                          h.telcoProviders.map((t: string) => (
                            <span
                              key={t}
                              className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                                t === "MTN"
                                  ? "bg-status-warning-soft text-status-warning"
                                  : t === "AIRTEL"
                                    ? "bg-status-danger-soft text-status-danger"
                                    : t === "GLO"
                                      ? "bg-status-success-soft text-status-success"
                                      : "bg-indigo-100 text-indigo-800"
                              }`}
                            >
                              {t}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-muted-foreground italic">
                            None
                          </span>
                        )}
                        {h.networkType && (
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1 py-0 h-4 border-border"
                          >
                            {h.networkType}
                          </Badge>
                        )}
                      </div>
                    </TableCell>

                    {/* Animals & PUE */}
                    <TableCell>
                      <div className="space-y-1">
                        {h.hasPUE ? (
                          <Badge className="bg-amber-500 text-white hover:bg-amber-600 text-[11px] gap-1">
                            <BoltIcon className="size-3" />{" "}
                            {h.pueType || "PUE Active"}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Residential
                          </span>
                        )}
                        {h.totalAnimalsCount > 0 && (
                          <p className="text-[11px] text-indigo-600 font-medium">
                            {h.sheepCount+h.goatsCount} small ruminants · {h.cattleCount} cattle · {h.poultryCount} birds
                          </p>
                        )}
                      </div>
                    </TableCell>

                    {/* Status */}
                    <TableCell>
                      <Badge
                        variant={
                          h.interventionStatus === "Validated"
                            ? "secondary"
                            : h.interventionStatus === "InterventionApproved" ||
                                h.interventionStatus === "Disbursed"
                              ? "default"
                              : "outline"
                        }
                        className="text-xs capitalize"
                      >
                        {h.interventionStatus}
                      </Badge>
                    </TableCell>

                    {/* Agent */}
                    <TableCell>
                      {h.agent ? (
                        <Link
                          href={`/agents/${h.agent.id}`}
                          className="text-xs font-medium text-primary dark:text-primary hover:underline inline-flex items-center gap-0.5 group"
                        >
                          {h.agent.firstName} {h.agent.lastName}
                        </Link>
                      ) : (
                        <span className="text-xs text-muted-foreground italic">
                          Unknown
                        </span>
                      )}
                    </TableCell>

                    {/* Action */}
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          asChild
                          className="h-8 px-2 text-primary hover:text-primary hover:bg-muted"
                        >
                          <Link href={`/households/${h.id}`}>
                            <EyeIcon className="size-4 mr-1" /> View
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          asChild
                          className="h-8 px-2 text-[#081B33] hover:text-[#0369a1] hover:bg-muted"
                          title="Print / View Official Dwelling Document"
                        >
                          <a
                            href={`/api/households/${h.id}/document`}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <DocumentTextIcon className="size-4 mr-1 text-muted-foreground" />{" "}
                            Slip
                          </a>
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 px-2 text-status-warning hover:text-status-warning hover:bg-status-warning-soft"
                          onClick={() => {
                            setTargetHousehold(h);
                            setDeleteReason("");
                            setDeleteDialogOpen(true);
                          }}
                          title="Request Deletion"
                        >
                          <TrashIcon className="size-4 mr-1" /> Request Delete
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* 5. Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground pt-2">
          <span>
            Showing {(page - 1) * 20 + 1} to {Math.min(page * 20, totalCount)}{" "}
            of {totalCount} records
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <span className="text-xs font-semibold px-2">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      {/* Request Deletion Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Request Household Deletion</DialogTitle>
            <DialogDescription>
              Submit a formal request to delete this household record. An
              administrator must approve this request before the record is
              permanently removed.
            </DialogDescription>
          </DialogHeader>
          {targetHousehold && (
            <div className="space-y-3 py-2 text-sm">
              <div className="bg-muted dark:bg-card p-3 rounded-lg border space-y-1">
                <p className="font-semibold text-foreground dark:text-gray-100">
                  {targetHousehold.headFirstName} {targetHousehold.headLastName}
                </p>
                <p className="text-xs font-mono text-muted-foreground">
                  Code: {targetHousehold.houseNumber} • Phone:{" "}
                  {targetHousehold.headPhone}
                </p>
                <p className="text-xs text-muted-foreground">
                  Location: {targetHousehold.ward}, {targetHousehold.lga},{" "}
                  {targetHousehold.state} (PU:{" "}
                  {formatPollingUnit(targetHousehold.pollingUnit)})
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="del-reason" className="text-xs font-medium">
                  Reason for deletion <span className="text-red-500">*</span>
                </Label>
                <Textarea
                  id="del-reason"
                  placeholder="Explain why this household should be deleted (e.g. duplicate record, data entry error, demolition)..."
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  rows={3}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              variant="ghost"
              disabled={isSubmittingDelete}
              onClick={() => {
                setDeleteDialogOpen(false);
                setTargetHousehold(null);
                setDeleteReason("");
              }}
            >
              Cancel
            </Button>
            <Button
              className="bg-amber-600 hover:bg-amber-700 text-white"
              disabled={isSubmittingDelete || !deleteReason.trim()}
              onClick={handleDeleteRequest}
            >
              {isSubmittingDelete ? "Submitting…" : "Submit Deletion Request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Bulk Phone Audit & Batch Verification Modal */}
      <Dialog open={phoneAuditOpen} onOpenChange={setPhoneAuditOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheckIcon className="size-5 text-primary" />
              Household Phone Audit & Batch Verification
            </DialogTitle>
            <DialogDescription>
              Audit invalid formats and duplicate numbers, then batch-verify unvalidated phone numbers via NIMC match or Termii SIM status.
            </DialogDescription>
          </DialogHeader>

          {auditLoading && !auditData ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              Running format & duplicate audit…
            </div>
          ) : auditData ? (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div className="rounded-lg border p-2.5">
                  <p className="text-[11px] text-muted-foreground">Total</p>
                  <p className="text-lg font-bold">{auditData.summary.total}</p>
                </div>
                <div className="rounded-lg border p-2.5 bg-emerald-50/50">
                  <p className="text-[11px] text-emerald-700">Validated</p>
                  <p className="text-lg font-bold text-emerald-700">{auditData.summary.verifiedCount}</p>
                </div>
                <div className="rounded-lg border p-2.5 bg-amber-50/50">
                  <p className="text-[11px] text-amber-700">Not Validated</p>
                  <p className="text-lg font-bold text-amber-700">{auditData.summary.unverifiedCount}</p>
                </div>
                <div className="rounded-lg border p-2.5">
                  <p className="text-[11px] text-muted-foreground">Invalid Format</p>
                  <p className="text-lg font-bold text-red-600">{auditData.summary.invalidFormatCount}</p>
                </div>
                <div className="rounded-lg border p-2.5">
                  <p className="text-[11px] text-muted-foreground">Duplicates</p>
                  <p className="text-lg font-bold text-amber-600">{auditData.summary.duplicateNumbersCount}</p>
                </div>
              </div>

              {batchResultMsg && (
                <div className="rounded-lg border bg-muted/60 p-3 text-xs font-medium">
                  {batchResultMsg}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  disabled={Boolean(batchRunning) || !auditData.capabilities?.hasNimc || auditData.summary.nimcMatchableCount === 0}
                  onClick={() => runBatchPhoneVerify("nimc_match")}
                  className="gap-1.5"
                >
                  {batchRunning === "nimc_match" ? "Matching NIMC…" : `Verify via NIMC Match (Batch 25 • ${auditData.summary.nimcMatchableCount} eligible)`}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={Boolean(batchRunning) || !auditData.capabilities?.hasTermii || auditData.summary.unverifiedCount === 0}
                  onClick={() => runBatchPhoneVerify("termii_status")}
                  className="gap-1.5"
                >
                  {batchRunning === "termii_status" ? "Checking Termii…" : "Verify Active SIMs via Termii (Batch 25)"}
                </Button>
              </div>

              {auditData.duplicates?.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-foreground">
                    Duplicate Phone Numbers (Top {auditData.duplicates.length})
                  </p>
                  <div className="max-h-36 overflow-y-auto rounded-lg border divide-y text-xs">
                    {auditData.duplicates.map((d: any) => (
                      <div key={d.phone} className="p-2 flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold">{d.phone}</span>
                        <span className="text-muted-foreground truncate">
                          {d.count} households ({d.households.slice(0, 2).map((x: any) => x.houseNumber).join(", ")})
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {auditData.invalidFormat?.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-red-600">
                    Invalid Nigerian GSM Format (Top {auditData.invalidFormat.length})
                  </p>
                  <div className="max-h-32 overflow-y-auto rounded-lg border divide-y text-xs">
                    {auditData.invalidFormat.map((inv: any) => (
                      <div key={inv.id} className="p-2 flex items-center justify-between gap-2">
                        <span className="font-mono">{inv.houseNumber}</span>
                        <span>{inv.name}</span>
                        <span className="font-mono text-red-600">{inv.phone || "Empty"}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : null}

          <DialogFooter>
            <Button variant="ghost" onClick={() => setPhoneAuditOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Single Household Phone Verification Modal */}
      <Dialog
        open={Boolean(verifyPhoneHousehold)}
        onOpenChange={(open) => {
          if (!open) setVerifyPhoneHousehold(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <PhoneIcon className="size-5 text-primary" />
              Validate Household Phone
            </DialogTitle>
            <DialogDescription>
              Send an SMS OTP via Termii or mark verified after confirming by phone call.
            </DialogDescription>
          </DialogHeader>

          {verifyPhoneHousehold && (
            <div className="space-y-3 text-sm">
              <div className="rounded-lg border bg-muted p-3 space-y-1">
                <p className="font-semibold">
                  {verifyPhoneHousehold.headFirstName} {verifyPhoneHousehold.headLastName}
                </p>
                <p className="text-xs font-mono text-muted-foreground">
                  {verifyPhoneHousehold.houseNumber} • Phone: {verifyPhoneHousehold.headPhone}
                </p>
              </div>

              {phoneVerifyMsg && (
                <div className="rounded-md border bg-muted/60 p-2.5 text-xs">{phoneVerifyMsg}</div>
              )}

              {otpVerificationId && (
                <div className="space-y-1.5">
                  <Label htmlFor="otp-code" className="text-xs font-medium">
                    6-Digit OTP Code
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="otp-code"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="123456"
                      maxLength={6}
                    />
                    <Button
                      size="sm"
                      disabled={phoneVerifyBusy || otpCode.trim().length < 4}
                      onClick={handleVerifySingleOtp}
                    >
                      Confirm OTP
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={phoneVerifyBusy}
              onClick={handleSendSingleOtp}
            >
              {otpVerificationId ? "Resend Termii OTP" : "Send Termii OTP"}
            </Button>
            <Button
              size="sm"
              disabled={phoneVerifyBusy}
              onClick={handleManualVerifyPhone}
              className="bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              Mark Validated
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function HouseholdsDirectoryPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-64 w-full items-center justify-center text-sm text-muted-foreground">
          Loading households…
        </div>
      }
    >
      <HouseholdsDirectoryContent />
    </Suspense>
  );
}
