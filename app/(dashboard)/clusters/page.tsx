"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { Plus, RefreshCw, Pencil } from "lucide-react";
import { usePermissions } from "@/components/PermissionProvider";
import { PERMISSIONS } from "@/lib/permissionConstants";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, RecordSummary, SearchField, FilterField, FilterSummary, RegistryPagination, TableFeedback, useRegistryColumns } from "@/components/workspace/patterns";
import { useRegistryResource } from "@/components/workspace/use-registry-resource";

interface Cluster {id: string; title: string; description: string; clusterLeadFirstName: string; clusterLeadLastName: string; clusterLeadPhone: string; clusterLeadEmail: string; isActive: boolean; _count: {farmers: number;households:number|null};}
interface ClusterResponse {clusters: Cluster[]; totalCount: number; stats: {totalClusters: number; activeClusters: number; totalFarmers: number; totalFarms: number;totalHouseholds:number|null};}
const defaults = {search: "", status: "all", sort: "newest"};
const columns = [{id: "contact", label: "Lead contact"}] as const;

export default function ClustersPage() {
  const {status} = useSession();
  const {hasPermission, loading: permissionLoading} = usePermissions();
  const [draft, setDraft] = useState(defaults);
  const [applied, setApplied] = useState(defaults);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const {visible, menu} = useRegistryColumns(columns);
  const enabled = status === "authenticated" && !permissionLoading && hasPermission(PERMISSIONS.CLUSTERS_READ);
  const query = new URLSearchParams({...applied, page: String(page), limit: String(pageSize)});
  const {data, loading, error, refresh} = useRegistryResource<ClusterResponse>(`/api/clusters?${query}`, enabled);
  const filtered = applied.search !== "" || applied.status !== "all";
  const reset = () => {setDraft(defaults); setApplied(defaults); setPage(1);};
  const total = data?.totalCount ?? 0;
  const number = (value?: number) => value?.toLocaleString() ?? "—";
  return <div className="workspace-page registry-page space-y-5 pb-6">
    <PageHeader title="Clusters" description="Manage cluster leads, membership, and operational coverage." actions={hasPermission(PERMISSIONS.CLUSTERS_CREATE) && <Button asChild><Link href="/clusters/create"><Plus size={16}/>Create cluster</Link></Button>}/>
    {!permissionLoading && !hasPermission(PERMISSIONS.CLUSTERS_READ) ? <p role="alert">You don’t have access to cluster records.</p> : <>
      <Link href="/clusters/structure" className="inline-flex text-sm font-medium text-primary">Cluster & subcluster structure →</Link>
      <RecordSummary dataset="clusters" note="Across all clusters" items={[{label: "Total clusters", value: number(data?.stats.totalClusters)}, {label: "Active clusters", value: number(data?.stats.activeClusters)}, {label: "Assigned farmers", value: number(data?.stats.totalFarmers)}, {label: "Linked farms", value: number(data?.stats.totalFarms)}, {label:"Households",value:number(data?.stats.totalHouseholds??undefined)}]}/>
      <form className="workspace-toolbar" onSubmit={e => {e.preventDefault(); setApplied({...draft, search: draft.search.trim()}); setPage(1);}}>
        <div className="workspace-filter-row">
          <SearchField value={draft.search} onChange={search => setDraft(d => ({...d, search}))} placeholder="Search cluster, lead name, email or phone"/>
          <FilterField label="Status"><select aria-label="Cluster status" value={draft.status} onChange={e => setDraft(d => ({...d, status: e.target.value}))}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option></select></FilterField>
          <FilterField label="Sort by"><select aria-label="Sort clusters" value={draft.sort} onChange={e => setDraft(d => ({...d, sort: e.target.value}))}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Cluster A–Z</option><option value="farmers">Most farmers</option></select></FilterField>
          <Button type="submit">Apply filters</Button><Button type="button" variant="outline" onClick={reset}>Reset</Button>
        </div>
        <FilterSummary filtered={filtered} pending={JSON.stringify(draft) !== JSON.stringify(applied)}>{filtered ? [applied.search && `Search: “${applied.search}”`, applied.status !== "all" && applied.status].filter(Boolean).join(" · ") : "Showing all clusters"}</FilterSummary>
      </form>
      <section className="workspace-records" aria-label="Cluster records" aria-busy={loading}>
        <div className="workspace-table-toolbar"><span><strong>{total.toLocaleString()} clusters</strong>{filtered && " match your filters"}</span><div><Button variant="ghost" size="sm" onClick={refresh} disabled={loading}><RefreshCw size={14}/>Refresh</Button>{menu}</div></div>
        <Table><TableHeader><TableRow><TableHead>Cluster</TableHead><TableHead>Lead</TableHead>{visible("contact") && <TableHead>Lead contact</TableHead>}<TableHead className="text-right">Farmers</TableHead><TableHead className="text-right">Households</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>
          {loading || error || !data?.clusters.length ? <TableFeedback columns={6 + Number(visible('contact'))} loading={loading} error={error} empty="No clusters match your filters" onRetry={refresh} onReset={reset}/> : data.clusters.map(cluster => <TableRow key={cluster.id}>
            <TableCell><Link href={`/clusters/${cluster.id}`} className="font-medium">{cluster.title}</Link><div className="text-xs text-muted-foreground mt-1 max-w-64 truncate">{cluster.description}</div></TableCell>
            <TableCell>{[cluster.clusterLeadFirstName, cluster.clusterLeadLastName].filter(Boolean).join(" ") || <span className="text-muted-foreground">No lead assigned</span>}</TableCell>
            {visible("contact") && <TableCell><div>{cluster.clusterLeadPhone || "Not recorded"}</div><div className="text-xs text-muted-foreground mt-1">{cluster.clusterLeadEmail}</div></TableCell>}
            <TableCell className="text-right">{cluster._count.farmers.toLocaleString()}</TableCell>
            <TableCell className="text-right">{cluster._count.households?.toLocaleString()??"—"}</TableCell>
            <TableCell><Badge className={cluster.isActive ? "bg-status-success-soft text-status-success border-transparent" : "bg-secondary text-muted-foreground border-transparent"}>{cluster.isActive ? "Active" : "Inactive"}</Badge></TableCell>
            <TableCell><div className="workspace-row-actions"><Button variant="ghost" size="sm" asChild><Link href={`/clusters/${cluster.id}`}>View</Link></Button>{hasPermission(PERMISSIONS.CLUSTERS_UPDATE) && <Button variant="ghost" size="icon-sm" asChild><Link aria-label={`Edit ${cluster.title}`} href={`/clusters/${cluster.id}/edit`}><Pencil size={14}/></Link></Button>}</div></TableCell>
          </TableRow>)}
        </TableBody></Table>
        <RegistryPagination page={page} pageSize={pageSize} total={total} loading={loading} onPageChange={setPage} onPageSizeChange={size => {setPageSize(size); setPage(1);}}/>
      </section>
    </>}
  </div>;
}
