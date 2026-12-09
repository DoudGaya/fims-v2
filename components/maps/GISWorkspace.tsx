'use client';

import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { usePermissions } from '@/components/PermissionProvider';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ChevronLeft, ChevronRight, Download, ExternalLink, Layers, MapPin, RefreshCw, Search, X } from 'lucide-react';
import { NIGERIAN_STATES } from '@/lib/registry-query';
import { registryDate, recordLabel } from '@/lib/registry-display';
import { intersects, mapCollections } from '@/lib/gis/geometry';
import { canReadGIS } from '@/lib/gis/query';
import { mappingLabels, recordKey, type Bounds, type GISMode, type GISRecord, type MappingKind } from '@/lib/gis/types';
import { useGISRecords } from './use-gis-records';
import GISAnalysisPanel from './GISAnalysisPanel';

const RegistryMap = dynamic(() => import('./RegistryMap'), { ssr: false, loading: () => <div className="gis-feedback" role="status">Starting map…</div> });
const initial = { search: '', state: '', lga: '', cluster: '', crop: '', status: '' };
const emptyRecords: GISRecord[] = [];

function MappingLabel({ record }: { record: GISRecord }) { return <span className="gis-mapping" data-mapping={record.mapping}><MapPin size={11} />{record.kind === 'farmer' && record.mapping === 'location' ? 'Registered location' : mappingLabels[record.mapping]}</span>; }

export default function GISWorkspace({ mode }: { mode: GISMode }) {
  const { status } = useSession();
  const { hasPermission, loading: permissionLoading, permissions } = usePermissions();
  const authorized = canReadGIS(permissions, mode);
  const enabled = status === 'authenticated' && !permissionLoading && authorized;
  const [draft, setDraft] = useState(initial), [filters, setFilters] = useState(initial);
  const [page, setPage] = useState(1), [limit, setLimit] = useState(250), [version, setVersion] = useState(0);
  const [selectedKey, setSelectedKey] = useState<string | null>(null), [relatedSelection, setRelatedSelection] = useState<GISRecord | null>(null);
  const [mapping, setMapping] = useState<MappingKind | 'all'>('all');
  const [viewport, setViewport] = useState<Bounds | null>(null), [visibleOnly, setVisibleOnly] = useState(false);
  const [mobileView, setMobileView] = useState<'map' | 'list'>('map');
  const [focusToken, setFocusToken] = useState(0), [analysisTile, setAnalysisTile] = useState<string | null>(null);
  const [layers, setLayers] = useState({ farmers: true, locations: true, boundaries: true });
  const [deleteTarget, setDeleteTarget] = useState<GISRecord | null>(null), [reason, setReason] = useState(''), [requestLoading, setRequestLoading] = useState(false), [requestMessage, setRequestMessage] = useState<string | null>(null);
  const query = useMemo(() => {
    const params = new URLSearchParams({ mode, page: String(page), limit: String(limit) });
    Object.entries(filters).forEach(([name, value]) => { if (value.trim()) params.set(name, value.trim()); });
    return `/api/gis/records?${params}`;
  }, [mode, page, limit, filters]);
  const resource = useGISRecords(enabled ? query : null, version);
  const records = resource.data?.records || emptyRecords;
  const selectedMain = records.find(record => recordKey(record) === selectedKey) || null;
  const relatedUrl = selectedMain?.kind === 'farmer' && hasPermission('farms.read') ? `/api/gis/records?mode=farms&farmerId=${encodeURIComponent(selectedMain.id)}&limit=500` : null;
  const related = useGISRecords(relatedUrl);
  const relatedRecords = related.data?.records || emptyRecords;
  const selected = relatedSelection || selectedMain;
  const byMapping = useMemo(() => records.filter(record => mapping === 'all' || record.mapping === mapping), [records, mapping]);
  const visible = useMemo(() => viewport ? byMapping.filter(record => intersects(record.bounds, viewport)) : byMapping.filter(record => record.geometry), [byMapping, viewport]);
  const list = visibleOnly ? visible : byMapping;
  const mapRecords = useMemo(() => [...byMapping, ...relatedRecords].filter(record => record.kind === 'farmer' ? layers.farmers : record.mapping === 'boundary' ? layers.boundaries : layers.locations), [byMapping, relatedRecords, layers]);
  useEffect(() => { setSelectedKey(null); setRelatedSelection(null); setAnalysisTile(null); }, [query, version]);
  useEffect(() => { if (resource.data && page > resource.data.pagination.pages) setPage(resource.data.pagination.pages); }, [resource.data, page]);

  function select(record: GISRecord | null) {
    if (!record) { setSelectedKey(null); setRelatedSelection(null); return; }
    setAnalysisTile(null);
    if (record.kind === 'farm' && mode === 'farmers') setRelatedSelection(record);
    else { setSelectedKey(recordKey(record)); setRelatedSelection(null); }
    setLayers(previous => ({ ...previous, ...(record.kind === 'farmer' ? { farmers: true } : record.mapping === 'boundary' ? { boundaries: true } : { locations: true }) }));
    setFocusToken(value => value + 1);
    if (record.geometry) setMobileView('map');
  }
  function selectFromMap(key: string | null) { select([...records, ...relatedRecords].find(record => recordKey(record) === key) || null); }
  function reset() { setDraft(initial); setFilters(initial); setPage(1); setMapping('all'); setVisibleOnly(false); }
  function exportLoaded() {
    const data = mapCollections(mapRecords);
    const collection: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [...data.boundaries.features, ...data.points.features.filter(point => point.properties?.mapping !== 'boundary')] };
    const url = URL.createObjectURL(new Blob([JSON.stringify(collection)], { type: 'application/geo+json' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `fims-${mode}-loaded-page-${page}.geojson`; anchor.click(); URL.revokeObjectURL(url);
  }
  async function submitDelete() {
    if (!deleteTarget || !reason.trim()) return;
    setRequestLoading(true); setRequestMessage(null);
    try {
      const response = await fetch('/api/farms/delete-requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ farmId: deleteTarget.id, reason: reason.trim() }) });
      const body = await response.json(); if (!response.ok) throw new Error(body.error || 'Request could not be submitted.');
      setDeleteTarget(null); setReason(''); setRequestMessage('Deletion request submitted for administrator review.');
    } catch (error) { setRequestMessage(error instanceof Error ? error.message : 'Please try again.'); }
    finally { setRequestLoading(false); }
  }
  const coverage = resource.data?.coverage;
  const pagination = resource.data?.pagination;
  const field = (name: keyof typeof initial, label: string, placeholder = '') => <label>{label}<input value={draft[name]} placeholder={placeholder} onChange={event => setDraft(value => ({ ...value, [name]: event.target.value }))} /></label>;
  if (status === 'loading' || permissionLoading) return <div className="gis-feedback" role="status">Loading map workspace…</div>;
  if (!enabled) return <div className="gis-feedback" role="alert">You do not have access to these GIS records.</div>;
  return <div className="gis-workspace">
    <header className="gis-heading"><div><h1>{mode === 'farms' ? 'Farms map' : 'Farmers map'}</h1><p>{mode === 'farms' ? 'Explore farm locations, inspect recorded boundaries and connect parcels to farmer records.' : 'Explore registered farmer locations and inspect their linked farm records.'}</p></div><div className="gis-heading-actions"><nav className="gis-tabs" aria-label="GIS record type">{hasPermission('farms.read') && <Link href="/gis-map-google" aria-current={mode === 'farms' ? 'page' : undefined}>Farms</Link>}{hasPermission('farmers.read') && <Link href="/farmers-gis" aria-current={mode === 'farmers' ? 'page' : undefined}>Farmers</Link>}</nav><Button size="sm" variant="outline" disabled={resource.loading} onClick={() => setVersion(value => value + 1)}><RefreshCw size={14} />Refresh</Button></div></header>
    <form className="gis-filters" onSubmit={event => { event.preventDefault(); setFilters({ ...draft }); setPage(1); }}>
      <div className="gis-filter-grid">{field('search', 'Search records', mode === 'farms' ? 'Farmer name, farm reference or crop' : 'Farmer name or reference')}<label>State<select value={draft.state} onChange={event => setDraft(value => ({ ...value, state: event.target.value }))}><option value="">All states</option>{NIGERIAN_STATES.map(state => <option key={state}>{state}</option>)}</select></label>{field('lga', 'LGA', 'All LGAs')}<label>Farmer registration status<select value={draft.status} onChange={event => setDraft(value => ({ ...value, status: event.target.value }))}><option value="">Any status</option>{['Enrolled', 'Pending', 'FarmCaptured', 'Validated', 'Verified', 'Rejected', 'active'].map(value => <option key={value} value={value}>{recordLabel(value)}</option>)}</select></label>{field('cluster', 'Cluster', 'Any cluster')}{field('crop', 'Crop', 'Any crop')}</div>
      <div className="gis-filter-bottom"><span>Filters apply to records across the registry. Mapping and in-view controls apply to the loaded page.</span><div className="gis-inline-actions"><Button size="sm" type="submit"><Search size={13} />Apply filters</Button><Button size="sm" type="button" variant="outline" onClick={reset}>Reset</Button></div></div>
    </form>
    <div className="gis-coverage" aria-label="Record and mapping counts"><div><span>Matching {mode}</span><strong>{pagination?.total.toLocaleString('en-GB') ?? '—'}</strong></div><div><span>Loaded on this page</span><strong>{coverage?.loaded.toLocaleString('en-GB') ?? '—'}</strong></div><div><span>{mode === 'farms' ? 'Recorded boundaries' : 'Registered locations'}</span><strong>{(mode === 'farms' ? coverage?.boundaries : coverage?.mapped)?.toLocaleString('en-GB') ?? '—'}</strong></div><div><span>{mode === 'farms' ? 'Location only' : 'Linked farms loaded'}</span><strong>{(mode === 'farms' ? coverage?.locations : relatedRecords.length)?.toLocaleString('en-GB') ?? '—'}</strong></div><div><span>No usable location</span><strong>{coverage?.unmapped.toLocaleString('en-GB') ?? '—'}</strong></div></div>
    <div className="gis-filter-bottom" style={{ marginTop: -6 }}><p className="gis-scope">Mapping counts describe this page{mode === 'farmers' ? '; linked farms describe the selected farmer' : ''}. {coverage?.needsReview ? `${coverage.needsReview} loaded record(s) need coordinate review.` : ''}</p><div className="gis-inline-actions"><div className="gis-mobile-views"><button type="button" aria-pressed={mobileView === 'map'} onClick={() => setMobileView('map')}>Map</button><button type="button" aria-pressed={mobileView === 'list'} onClick={() => setMobileView('list')}>List</button></div>{hasPermission('gis.export') && <Button size="sm" variant="ghost" disabled={!mapRecords.some(record => record.geometry)} onClick={exportLoaded}><Download size={13} />Export loaded map features</Button>}</div></div>
    {requestMessage && !deleteTarget && <p role="status" className="gis-detail-note">{requestMessage}</p>}
    <div className="gis-explorer" data-selected={Boolean(selected)} data-mobile-view={mobileView}>
      <section className="gis-results" aria-label="Loaded GIS records"><div className="gis-results-header"><strong>{list.length.toLocaleString('en-GB')} {visibleOnly ? 'in-view' : 'loaded'} result(s)</strong><select aria-label="Mapping filter for loaded page" value={mapping} onChange={event => setMapping(event.target.value as MappingKind | 'all')}><option value="all">All loaded records</option>{mode === 'farms' && <option value="boundary">Recorded boundary</option>}<option value="location">{mode === 'farmers' ? 'Registered location' : 'Location only'}</option><option value="unmapped">No usable location</option></select><label><input type="checkbox" checked={visibleOnly} onChange={event => setVisibleOnly(event.target.checked)} />Only loaded locations in view</label></div>
        <div className="gis-results-list" aria-busy={resource.loading}>{resource.loading ? <div className="gis-feedback" role="status">Loading records…</div> : resource.error ? <div className="gis-feedback" role="alert">{resource.error}<button type="button" onClick={() => setVersion(value => value + 1)}>Try again</button></div> : !list.length ? <div className="gis-feedback">{records.length ? 'No loaded records match these list controls.' : 'No records match your filters.'}<button type="button" onClick={() => { setMapping('all'); setVisibleOnly(false); if (!records.length) reset(); }}>Reset filters</button></div> : list.map(record => <button type="button" key={recordKey(record)} className="gis-record" aria-pressed={selectedKey === recordKey(record)} onClick={() => select(record)}><strong>{mode === 'farmers' ? record.title : record.farmerName}</strong><small>{mode === 'farms' ? `${record.crop || 'Crop not recorded'} · ` : ''}{[record.lga, record.state].filter(Boolean).join(', ') || 'Location not recorded'}</small><div className="gis-record-line"><MappingLabel record={record} /><small>{record.kind === 'farm' ? record.area == null ? 'Area not recorded' : `${record.area.toLocaleString('en-GB', { maximumFractionDigits: 2 })} ha` : `${record.farmCount} farms`}</small></div></button>)}</div>
        <div className="gis-pager"><button type="button" aria-label="Previous GIS page" disabled={resource.loading || page <= 1} onClick={() => setPage(value => value - 1)}><ChevronLeft size={15} /></button><span>Page {page} / {pagination?.pages ?? '—'}</span><button type="button" aria-label="Next GIS page" disabled={resource.loading || !pagination || page >= pagination.pages} onClick={() => setPage(value => value + 1)}><ChevronRight size={15} /></button><select aria-label="GIS records per page" value={limit} onChange={event => { setLimit(Number(event.target.value)); setPage(1); }} disabled={resource.loading}>{[100, 250, 500].map(value => <option key={value} value={value}>{value} / page</option>)}</select></div>
      </section>
      <section className="gis-map-pane" aria-label="Map view"><div className="min-h-0 flex-1"><RegistryMap records={mapRecords} selected={selected} onSelect={selectFromMap} onViewport={setViewport} fitToken={query} focusToken={focusToken} loading={resource.loading} analysisTileUrl={analysisTile} /></div><div className="gis-layer-bar"><Layers size={13} />{mode === 'farmers' && <label><input type="checkbox" checked={layers.farmers} onChange={event => setLayers(value => ({ ...value, farmers: event.target.checked }))} /><i className="gis-dot" />Farmer location</label>}<label><input type="checkbox" checked={layers.locations} onChange={event => setLayers(value => ({ ...value, locations: event.target.checked }))} /><i className="gis-dot" data-kind="farm" />Farm location only</label><label><input type="checkbox" checked={layers.boundaries} onChange={event => setLayers(value => ({ ...value, boundaries: event.target.checked }))} /><i className="gis-boundary-key" />Recorded boundary</label><span>{visible.length} loaded {mode} in view</span></div></section>
      {selected && <aside className="gis-details" aria-label="Selected record details"><div className="gis-details-header"><div>{relatedSelection && <button className="gis-scope mb-2" type="button" onClick={() => { setRelatedSelection(null); setAnalysisTile(null); }}>← Back to farmer</button>}<h2>{selected.kind === 'farm' ? selected.title : selected.farmerName}</h2><p>{selected.kind === 'farm' ? selected.farmerName : 'Farmer registration'}</p></div><button type="button" aria-label="Close record details" onClick={() => select(null)}><X size={17} /></button></div><div className="gis-details-body"><MappingLabel record={selected} /><dl><div><dt>Registration status</dt><dd>{recordLabel(selected.status)}</dd></div><div><dt>{selected.kind === 'farm' ? 'Recorded area' : 'Registered farms'}</dt><dd>{selected.kind === 'farm' ? selected.area == null ? 'Not recorded' : `${selected.area.toLocaleString('en-GB', { maximumFractionDigits: 2 })} ha` : selected.farmCount}</dd></div><div><dt>State / LGA</dt><dd>{[selected.lga, selected.state].filter(Boolean).join(', ') || 'Not recorded'}</dd></div><div><dt>Ward</dt><dd>{selected.ward || 'Not recorded'}</dd></div><div><dt>Cluster</dt><dd>{selected.cluster || 'Not assigned'}</dd></div><div><dt>Registered</dt><dd>{registryDate(selected.registeredAt)}</dd></div>{selected.kind === 'farm' && <div><dt>Primary crop</dt><dd>{selected.crop || 'Not recorded'}</dd></div>}</dl>
        {selected.issue && <p className="gis-detail-note" data-warning="true">{selected.issue}</p>}
        <p className="gis-detail-note">{selected.kind === 'farmer' ? 'This point is the farmer’s registered location. Linked farm boundaries are shown separately.' : selected.mapping === 'boundary' ? 'The boundary uses recorded GPS vertices. Registration status is shown separately.' : selected.mapping === 'location' ? 'A recorded farm location is available. No usable boundary is stored for this parcel.' : 'This record is listed without a usable map location.'}</p>
        <div className="gis-inline-actions mt-4">{selected.householdId&&hasPermission("households.read")&&<Button size="sm" variant="outline" asChild><Link href={`/households/${selected.householdId}`}>View household</Link></Button>}<Button size="sm" asChild><Link href={`/${selected.kind === 'farm' ? 'farms' : 'farmers'}/${selected.id}`}>Open record <ExternalLink size={12} /></Link></Button>{selected.geometry && <Button size="sm" variant="outline" onClick={() => { setMobileView('map'); setFocusToken(value => value + 1); }}>Locate</Button>}{selected.kind === 'farm' && !!selected.farmerId && hasPermission('farmers.read') && <Button size="sm" variant="ghost" asChild><Link href={`/farmers/${selected.farmerId}`}>View farmer</Link></Button>}</div>
        {selected.kind === 'farmer' && <section className="gis-details-section"><h3>Linked farms ({selected.farmCount})</h3>{!hasPermission('farms.read') ? <p className="gis-scope">Farm read access is required to inspect linked parcels.</p> : related.loading ? <p className="gis-scope" role="status">Loading linked farms…</p> : related.error ? <p className="gis-scope" role="alert">{related.error}</p> : !relatedRecords.length ? <p className="gis-scope">No linked farm records.</p> : <>{relatedRecords.map(farm => <button type="button" key={farm.id} className="gis-related" onClick={() => select(farm)}>{farm.crop || 'Farm record'}<span>{mappingLabels[farm.mapping]} · {farm.area == null ? 'Area not recorded' : `${farm.area} ha`}</span></button>)}{related.data && related.data.pagination.total > relatedRecords.length && <p className="gis-scope">Showing {relatedRecords.length} of {related.data.pagination.total} linked farms. Open the farmer record for all parcels.</p>}</>}</section>}
        {selected.kind === 'farm' && <><GISAnalysisPanel record={selected} onTile={setAnalysisTile} /><section className="gis-details-section"><details><summary className="gis-scope cursor-pointer">Record actions</summary><p className="gis-scope mt-2 break-all">Reference: {selected.id}</p><Button size="sm" variant="ghost" className="mt-2 text-status-warning" onClick={() => { setDeleteTarget(selected); setReason(''); setRequestMessage(null); }}>Request deletion</Button></details></section></>}
      </div></aside>}
    </div>
    <Dialog open={Boolean(deleteTarget)} onOpenChange={open => { if (!open && !requestLoading) setDeleteTarget(null); }}><DialogContent><DialogHeader><DialogTitle>Request farm deletion</DialogTitle><DialogDescription>The farm remains in the registry until an administrator reviews your request.</DialogDescription></DialogHeader><label className="text-sm">Reason<textarea className="mt-2 w-full rounded-md border border-input bg-card p-3 text-sm" rows={4} value={reason} onChange={event => setReason(event.target.value)} /></label>{requestMessage && <p role="alert" className="text-sm text-status-danger">{requestMessage}</p>}<DialogFooter><Button variant="outline" disabled={requestLoading} onClick={() => setDeleteTarget(null)}>Cancel</Button><Button disabled={requestLoading || !reason.trim()} onClick={submitDelete}>{requestLoading ? 'Submitting…' : 'Submit request'}</Button></DialogFooter></DialogContent></Dialog>
  </div>;
}
