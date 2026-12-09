"use client";

import {LocationFields} from '@/components/workspace/location-fields';
import { useState, useEffect, useCallback, Suspense } from "react";
import { useSession } from "next-auth/react";
import { ZoraAccessButton } from "@/components/ZoraAccessButton";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { usePermissions } from "@/components/PermissionProvider";
import { PERMISSIONS } from "@/lib/permissions";
import {
  MagnifyingGlassIcon,
  EyeIcon,
  PencilIcon,
  PlusIcon,
  ArrowPathIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CheckBadgeIcon,
  XCircleIcon,
  ClockIcon,
  EllipsisHorizontalIcon,
} from "@heroicons/react/24/outline";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";

// Interface definitions
interface Farmer {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  state: string;
  status: string;
  nin: string;
  cluster?: {
    title: string;
  };
  createdAt: string;
}

interface AnalyticsData {
  totalFarmers: number;
  farmersByStatus: Record<string, number>;
  farmersByState: { state: string; _count: { id: number } }[];
  recentRegistrations: unknown[];
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

function FarmersContent() {
  const { status } = useSession();
  const router = useRouter();
  const { hasPermission } = usePermissions();

  // Data States
  const [farmers, setFarmers] = useState<Farmer[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  // Batch Selection States
  const [selectedFarmers, setSelectedFarmers] = useState<Set<string>>(
    new Set(),
  );
  const [batchLoading, setBatchLoading] = useState(false);

  // Filter States
  const [pagination, setPagination] = useState<Pagination>({
    page: 1,
    limit: 20,
    total: 0,
    pages: 0,
  });
  const [searchTerm, setSearchTerm] = useState("");
  const [geo,setGeo]=useState({lga:"",ward:"",pollingUnit:""});
  const [filterState, setFilterState] = useState("all"); // 'all' or state name
  const [filterStatus, setFilterStatus] = useState("all");

  // Fetch Analytics
  const fetchAnalytics = useCallback(async () => {
    if (status !== "authenticated") return;
    try {
      const res = await fetch("/api/farmers/analytics");
      if (res.ok) {
        const data = await res.json();
        setAnalytics(data);
      }
    } catch (err) {
      console.error("Failed to fetch analytics", err);
    }
  }, [status]);

  // Fetch Farmers
  const fetchFarmers = useCallback(async () => {
    if (status !== "authenticated") return;

    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.append("page", pagination.page.toString());
      params.append("limit", pagination.limit.toString());
      if (searchTerm) params.append("search", searchTerm);
      if (filterState && filterState !== "all")
        params.append("state", filterState);
      Object.entries(geo).forEach(([key,value])=>{if(value)params.append(key,value);});
      if (filterStatus && filterStatus !== "all")
        params.append("status", filterStatus);

      const res = await fetch(`/api/farmers?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch farmers");

      const data = await res.json();
      setFarmers(data.farmers);
      setPagination((prev) => ({ ...prev, ...data.pagination }));
    } catch (error) {
      console.error("Error fetching farmers:", error);
    } finally {
      setLoading(false);
    }
  }, [
    status,
    pagination.page,
    pagination.limit,
    searchTerm,
    filterState,
    geo,
    filterStatus,
  ]);

  // Initial Load
  useEffect(() => {
    if (status === "authenticated") {
      fetchFarmers();
      fetchAnalytics();
    }
  }, [status, fetchFarmers, fetchAnalytics]);

  // Event Handlers
  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPagination((prev) => ({ ...prev, page: 1 }));
    fetchFarmers();
  };

  const handleReset = () => {
    setSearchTerm("");
    setFilterStatus("all");
    setFilterState("all");setGeo({lga:"",ward:"",pollingUnit:""});
    setPagination((prev) => ({ ...prev, page: 1 }));
  };

  // Batch Selection Handlers
  const toggleSelectAll = () => {
    if (selectedFarmers.size === farmers.length) {
      setSelectedFarmers(new Set());
    } else {
      setSelectedFarmers(new Set(farmers.map((f) => f.id)));
    }
  };

  const toggleSelectFarmer = (id: string) => {
    const newSelected = new Set(selectedFarmers);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedFarmers(newSelected);
  };

  const updateFarmerStatus = async (id: string, newStatus: string) => {
    try {
      const res = await fetch(`/api/farmers/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });

      if (res.ok) {
        // Fetch fresh data to ensure consistency
        await fetchFarmers();
        await fetchAnalytics();
      } else {
        const error = await res.json();
        console.error("Failed to update status:", error);
        alert(`Failed to update status: ${error.message || "Unknown error"}`);
      }
    } catch (err) {
      console.error("Error updating status", err);
      alert("Error updating farmer status. Please try again.");
    }
  };

  const batchUpdateStatus = async (newStatus: string) => {
    if (selectedFarmers.size === 0) {
      alert("Please select at least one farmer");
      return;
    }

    if (
      !confirm(
        `Update ${selectedFarmers.size} farmer(s) to status: ${newStatus}?`,
      )
    ) {
      return;
    }

    setBatchLoading(true);
    try {
      const res = await fetch("/api/farmers/batch-update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          farmerIds: Array.from(selectedFarmers),
          status: newStatus,
        }),
      });

      if (res.ok) {
        // Fetch fresh data
        await fetchFarmers();
        await fetchAnalytics();
        setSelectedFarmers(new Set());
        alert(`Successfully updated ${selectedFarmers.size} farmer(s)`);
      } else {
        const error = await res.json();
        console.error("Batch update failed:", error);
        alert(`Failed to update farmers: ${error.message || "Unknown error"}`);
      }
    } catch (err) {
      console.error("Error in batch update", err);
      alert("Error updating farmers. Please try again.");
    } finally {
      setBatchLoading(false);
    }
  };

  if (status === "loading") {
    // Initial Auth Check
    return <div className="p-8 text-center">Loading...</div>;
  }

  return (
    <div className="registry-page space-y-5 pb-6">
      {/* Header */}
      <div className="registry-page-heading">
        <div>
          <h1 className="mt-2 text-3xl font-bold tracking-normal text-foreground dark:text-gray-100 dark:text-foreground">
            Farmers
          </h1>
          <p className="mt-1 text-muted-foreground dark:text-muted-foreground">
            Find, review and manage farmer records.
          </p>
        </div>
        {hasPermission(PERMISSIONS.FARMERS_CREATE) && (
          <Button asChild>
            <Link href="/farmers/create">
              <PlusIcon className="mr-2 h-4 w-4" />
              Register Farmer
            </Link>
          </Button>
        )}
      </div>

      <div className="registry-summary-strip">
        <span>
          Registered farmers
          <strong>
            {analytics ? analytics.totalFarmers.toLocaleString() : "—"}
          </strong>
        </span>
        {["Enrolled", "FarmCaptured", "Validated", "Verified"].map((key) => (
          <span key={key}>
            {key === "FarmCaptured" ? "Farm captured" : key}
            <strong>
              {analytics
                ? (analytics.farmersByStatus[key] ?? 0).toLocaleString()
                : "—"}
            </strong>
          </span>
        ))}
        <Link
          href="/analytics?dataset=farmers"
          className="registry-insights-link"
        >
          Explore insights →
        </Link>
      </div>

      {/* Filters & Actions */}
      <Card className="border-border dark:border-border bg-card dark:bg-card shadow-none">
        <CardContent className="p-4">
          <form
            onSubmit={handleSearch}
            className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 xl:grid-cols-4"
          >
            <div className="relative sm:col-span-2">
              <MagnifyingGlassIcon className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search farmers by name, phone, NIN..."
                className="pl-8"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="min-w-0">
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger>
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Statuses</SelectItem>
                  <SelectItem value="Enrolled">Enrolled</SelectItem>
                  <SelectItem value="FarmCaptured">Farm Captured</SelectItem>
                  <SelectItem value="Validated">Validated</SelectItem>
                  <SelectItem value="Verified">Verified</SelectItem>
                  <SelectItem value="Rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 sm:col-span-2 xl:col-span-1"><Button type="submit">Apply filters</Button><Button variant="outline" type="button" onClick={handleReset}>Reset</Button></div>
            <div className="grid min-w-0 gap-3 sm:col-span-2 sm:grid-cols-2 xl:col-span-4 xl:grid-cols-4">
              <LocationFields value={{state:filterState==='all'?'':filterState,...geo}} onChange={next=>{setFilterState(next.state||'all');setGeo({lga:next.lga,ward:next.ward,pollingUnit:next.pollingUnit});}}/>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Batch Actions */}
      {selectedFarmers.size > 0 && (
        <Card className="border-border bg-muted shadow-none">
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Badge variant="default">
                  {selectedFarmers.size} farmer
                  {selectedFarmers.size !== 1 ? "s" : ""} selected
                </Badge>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedFarmers(new Set())}
                  className="h-8"
                >
                  Clear Selection
                </Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => batchUpdateStatus("Validated")}
                  disabled={batchLoading}
                  className="border-border bg-card dark:bg-card hover:bg-muted dark:hover:bg-card"
                >
                  <CheckBadgeIcon className="mr-1 h-4 w-4 text-[#F59E0B]" />
                  Validate
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => batchUpdateStatus("Verified")}
                  disabled={batchLoading}
                  className="border-border bg-card dark:bg-card hover:bg-muted dark:hover:bg-card"
                >
                  <CheckBadgeIcon className="mr-1 h-4 w-4 text-[#10B981]" />
                  Verify
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => batchUpdateStatus("Enrolled")}
                  disabled={batchLoading}
                  className="border-border bg-card dark:bg-card hover:bg-muted dark:hover:bg-card"
                >
                  <ClockIcon className="mr-1 h-4 w-4 text-primary" />
                  Reset
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => batchUpdateStatus("Rejected")}
                  disabled={batchLoading}
                  className="border-[#FECACA] bg-card dark:bg-card hover:bg-status-danger-soft dark:hover:bg-red-900/20"
                >
                  <XCircleIcon className="mr-1 h-4 w-4 text-[#EF4444]" />
                  Reject
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-lg border border-border dark:border-border bg-card dark:bg-card shadow-none">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[50px]">
                <input
                  type="checkbox"
                  checked={
                    selectedFarmers.size === farmers.length &&
                    farmers.length > 0
                  }
                  onChange={toggleSelectAll}
                  className="h-4 w-4 rounded border-border dark:border-border cursor-pointer"
                />
              </TableHead>
              <TableHead className="w-[300px]">Farmer</TableHead>
              <TableHead>ID / NIN</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Registered</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center">
                  <div className="flex justify-center items-center">
                    <ArrowPathIcon className="h-6 w-6 animate-spin text-muted-foreground" />
                    <span className="ml-2">Loading farmers...</span>
                  </div>
                </TableCell>
              </TableRow>
            ) : farmers.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="h-24 text-center text-muted-foreground"
                >
                  No farmers found.
                </TableCell>
              </TableRow>
            ) : (
              farmers.map((farmer) => (
                <TableRow
                  key={farmer.id}
                  className={`cursor-pointer ${selectedFarmers.has(farmer.id) ? "bg-muted" : ""}`}
                >
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedFarmers.has(farmer.id)}
                      onChange={() => toggleSelectFarmer(farmer.id)}
                      className="h-4 w-4 rounded border-border dark:border-border cursor-pointer"
                    />
                  </TableCell>
                  <TableCell
                    onClick={() => router.push(`/farmers/${farmer.id}`)}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted dark:bg-accent text-sm font-bold text-primary dark:text-primary">
                        {farmer.firstName[0]}
                        {farmer.lastName[0]}
                      </div>
                      <div>
                        <div className="font-semibold text-foreground dark:text-gray-100">
                          {farmer.firstName} {farmer.lastName}
                        </div>
                        <div className="text-xs text-muted-foreground dark:text-muted-foreground">
                          {farmer.phone}
                        </div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell
                    onClick={() => router.push(`/farmers/${farmer.id}`)}
                  >
                    <div className="text-sm">{farmer.nin || "N/A"}</div>
                    <div className="text-xs font-mono text-muted-foreground">
                      ID: {farmer.id.substring(0, 8)}...
                    </div>
                  </TableCell>
                  <TableCell
                    onClick={() => router.push(`/farmers/${farmer.id}`)}
                  >
                    <div className="text-sm font-medium">{farmer.state}</div>
                    <div className="text-xs text-muted-foreground dark:text-muted-foreground">
                      {farmer.cluster?.title || "No Cluster"}
                    </div>
                  </TableCell>
                  <TableCell
                    onClick={() => router.push(`/farmers/${farmer.id}`)}
                  >
                    <Badge
                      variant="outline"
                      className={`
                      ${farmer.status === "Verified" ? "border-emerald-200 bg-status-success-soft text-status-success" : ""}
                      ${farmer.status === "Validated" ? "border-amber-200 bg-status-warning-soft text-status-warning" : ""}
                      ${farmer.status === "Enrolled" ? "border-border bg-muted text-primary" : ""}
                      ${farmer.status === "FarmCaptured" ? "border-blue-200 bg-accent text-primary" : ""}
                      ${farmer.status === "Rejected" ? "border-red-200 bg-status-danger-soft text-status-danger" : ""}
                      ${farmer.status === "Pending" ? "border-border bg-muted text-muted-foreground" : ""}
                    `}
                    >
                      {farmer.status}
                    </Badge>
                  </TableCell>
                  <TableCell
                    onClick={() => router.push(`/farmers/${farmer.id}`)}
                    className="text-muted-foreground dark:text-muted-foreground"
                  >
                    {new Date(farmer.createdAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell
                    className="text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ZoraAccessButton type="farmer" id={farmer.id} />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" className="h-8 w-8 p-0">
                          <span className="sr-only">Open menu</span>
                          <EllipsisHorizontalIcon className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuLabel>Actions</DropdownMenuLabel>
                        <DropdownMenuItem
                          onClick={() => router.push(`/farmers/${farmer.id}`)}
                        >
                          <EyeIcon className="mr-2 h-4 w-4" /> View Details
                        </DropdownMenuItem>
                        {hasPermission(PERMISSIONS.FARMERS_UPDATE) && (
                          <>
                            <DropdownMenuItem
                              onClick={() =>
                                router.push(`/farmers/${farmer.id}/edit`)
                              }
                            >
                              <PencilIcon className="mr-2 h-4 w-4" /> Edit
                              Farmer
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuLabel>Update Status</DropdownMenuLabel>
                            <DropdownMenuItem
                              onClick={() =>
                                updateFarmerStatus(farmer.id, "Validated")
                              }
                            >
                              <CheckBadgeIcon className="mr-2 h-4 w-4 text-indigo-600" />{" "}
                              Validate
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                updateFarmerStatus(farmer.id, "Verified")
                              }
                            >
                              <CheckBadgeIcon className="mr-2 h-4 w-4 text-status-success" />{" "}
                              Verify
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                updateFarmerStatus(farmer.id, "Enrolled")
                              }
                            >
                              <ClockIcon className="mr-2 h-4 w-4 text-primary" />{" "}
                              Reset to Enrolled
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() =>
                                updateFarmerStatus(farmer.id, "Rejected")
                              }
                            >
                              <XCircleIcon className="mr-2 h-4 w-4 text-status-danger" />{" "}
                              Reject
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

      {/* Pagination */}
      <div className="flex items-center justify-between px-2">
        <div className="text-sm text-muted-foreground dark:text-muted-foreground">
          Showing {(pagination.page - 1) * pagination.limit + 1} to{" "}
          {Math.min(pagination.page * pagination.limit, pagination.total)} of{" "}
          {pagination.total} entries
        </div>
        <div className="flex items-center space-x-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setPagination((prev) => ({ ...prev, page: prev.page - 1 }))
            }
            disabled={pagination.page <= 1}
          >
            <ChevronLeftIcon className="h-4 w-4" />
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setPagination((prev) => ({ ...prev, page: prev.page + 1 }))
            }
            disabled={pagination.page >= pagination.pages}
          >
            Next
            <ChevronRightIcon className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

// Icon helper

export default function FarmersPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <FarmersContent />
    </Suspense>
  );
}
