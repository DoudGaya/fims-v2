"use client";

import {LocationFields} from '@/components/workspace/location-fields';
import { useState } from "react";
import { useSession } from "next-auth/react";
import Link from "next/link";
import { Plus, RefreshCw, Pencil } from "lucide-react";
import { usePermissions } from "@/components/PermissionProvider";
import { PERMISSIONS } from "@/lib/permissionConstants";
import { NIGERIAN_STATES } from "@/lib/registry-query";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, RecordSummary, SearchField, FilterField, FilterSummary, RegistryPagination, TableFeedback, useRegistryColumns } from "@/components/workspace/patterns";
import { useRegistryResource } from "@/components/workspace/use-registry-resource";

interface Farm {id: string; farmSize: number | null; primaryCrop: string; farmState: string; farmLocalGovernment: string; createdAt: string; household?:{id:string;houseNumber:string;headFirstName:string;headLastName:string}; farmer: {id: string; firstName: string; lastName: string; nin: string};}
interface FarmResponse {farms: Farm[]; pagination: {total: number; pages: number};}
interface FarmSummary {totalFarms: number; totalArea: number; avgSize: number;}
const defaults = {search: "", state: "", lga:"",ward:"",pollingUnit:"",sort: "newest"};
const columns = [{id: "nin", label: "Farmer NIN", defaultVisible: false}, {id: "registered", label: "Registered date"}] as const;

export default function FarmsPage() {
  const {status} = useSession();
  const {hasPermission, loading: permissionLoading} = usePermissions();
  const [draft, setDraft] = useState(defaults);
  const [applied, setApplied] = useState(defaults);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const {visible, menu} = useRegistryColumns(columns);
  const enabled = status === "authenticated" && !permissionLoading && hasPermission(PERMISSIONS.FARMS_READ);
  const query = new URLSearchParams({...applied, page: String(page), limit: String(pageSize)});
  const {data, loading, error, refresh} = useRegistryResource<FarmResponse>(`/api/farms?${query}`, enabled);
  const summary = useRegistryResource<FarmSummary>("/api/farms/analytics", enabled);
  const filtered = !!(applied.search || applied.state || applied.lga || applied.ward || applied.pollingUnit);
  const reset = () => {setDraft(defaults); setApplied(defaults); setPage(1);};
  const total = data?.pagination.total ?? 0;
  const number = (value?: number, digits = 0) => value == null ? "—" : value.toLocaleString(undefined, {maximumFractionDigits: digits});
  return <div className="workspace-page registry-page space-y-5 pb-6">
    <PageHeader title="Farms" description="Find farm records, review crops and locations, and manage mapped land." actions={hasPermission(PERMISSIONS.FARMS_CREATE) && <Button asChild><Link href="/farms/create"><Plus size={16}/>Register farm</Link></Button>}/>
    {!permissionLoading && !hasPermission(PERMISSIONS.FARMS_READ) ? <p role="alert">You don’t have access to farm records.</p> : <>
      <RecordSummary dataset="farms" note="Across all farm records" items={[{label: "Registered farms", value: summary.error ? "Unavailable" : number(summary.data?.totalFarms)}, {label: "Recorded area", value: `${number(summary.data?.totalArea, 1)} ha`}, {label: "Average recorded size", value: `${number(summary.data?.avgSize, 2)} ha`}]}/>
      <form className="workspace-toolbar" onSubmit={e => {e.preventDefault(); setApplied({...draft, search: draft.search.trim()}); setPage(1);}}>
        <div className="workspace-filter-row">
          <SearchField value={draft.search} onChange={search => setDraft(d => ({...d, search}))} placeholder="Search crop, farmer name, NIN or farm ID"/>
          <LocationFields value={draft} onChange={next=>setDraft({...draft,...next})}/>
          <FilterField label="Sort by"><select aria-label="Sort farms" value={draft.sort} onChange={e => setDraft(d => ({...d, sort: e.target.value}))}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="crop">Crop A–Z</option><option value="size">Largest area</option></select></FilterField>
          <Button type="submit">Apply filters</Button><Button type="button" variant="outline" onClick={reset}>Reset</Button>
        </div>
        <FilterSummary filtered={filtered} pending={JSON.stringify(draft) !== JSON.stringify(applied)}>{filtered ? [applied.search && `Search: “${applied.search}”`, applied.state !== "all" && applied.state].filter(Boolean).join(" · ") : "Showing all farms"}</FilterSummary>
      </form>
      <section className="workspace-records" aria-label="Farm records" aria-busy={loading}>
        <div className="workspace-table-toolbar"><span><strong>{total.toLocaleString()} farms</strong>{filtered && " match your filters"}</span><div><Button variant="ghost" size="sm" onClick={() => {refresh(); summary.refresh();}} disabled={loading}><RefreshCw size={14}/>Refresh</Button>{menu}</div></div>
        <Table><TableHeader><TableRow><TableHead>Farm / crop</TableHead><TableHead>Area (ha)</TableHead><TableHead>Location</TableHead><TableHead>Farmer</TableHead>{visible("nin") && <TableHead>Farmer NIN</TableHead>}{visible("registered") && <TableHead>Registered</TableHead>}<TableHead className="text-right">Actions</TableHead></TableRow></TableHeader><TableBody>
          {loading || error || !data?.farms.length ? <TableFeedback columns={5 + Number(visible('nin')) + Number(visible('registered'))} loading={loading} error={error} empty="No farms match your filters" onRetry={refresh} onReset={reset}/> : data.farms.map(farm => <TableRow key={farm.id}>
            <TableCell><Link href={`/farms/${farm.id}`} className="font-medium">{farm.primaryCrop || "Crop not recorded"}</Link><div className="text-xs text-muted-foreground mt-1">{farm.id.slice(-10).toUpperCase()}</div></TableCell>
            <TableCell>{farm.farmSize != null && farm.farmSize > 0 ? number(farm.farmSize, 2) : <span className="text-muted-foreground">Not recorded</span>}</TableCell>
            <TableCell><div>{farm.farmState || "Not recorded"}</div><div className="text-xs text-muted-foreground mt-1">{farm.farmLocalGovernment}</div></TableCell>
            <TableCell>{farm.farmer?<Link href={`/farmers/${farm.farmer.id}`}>{farm.farmer.firstName} {farm.farmer.lastName}</Link>:<Link href={`/households/${farm.household?.id}`}>{farm.household?.headFirstName} {farm.household?.headLastName}<span className="block text-xs text-muted-foreground">{farm.household?.houseNumber}</span></Link>}</TableCell>
            {visible("nin") && <TableCell>{farm.farmer?.nin || "Not recorded"}</TableCell>}
            {visible("registered") && <TableCell className="text-muted-foreground">{new Date(farm.createdAt).toLocaleDateString("en-GB", {day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos"})}</TableCell>}
            <TableCell><div className="workspace-row-actions"><Button variant="ghost" size="sm" asChild><Link href={`/farms/${farm.id}`}>View</Link></Button>{hasPermission(PERMISSIONS.FARMS_UPDATE) && <Button variant="ghost" size="icon-sm" asChild><Link aria-label={`Edit ${farm.primaryCrop || "farm"}`} href={`/farms/${farm.id}/edit`}><Pencil size={14}/></Link></Button>}</div></TableCell>
          </TableRow>)}
        </TableBody></Table>
        <RegistryPagination page={page} pageSize={pageSize} total={total} loading={loading} onPageChange={setPage} onPageSizeChange={size => {setPageSize(size); setPage(1);}}/>
      </section>
    </>}
  </div>;
}
