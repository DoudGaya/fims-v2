'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import type { GISRecord } from '@/lib/gis/types';
import { analysisOptions, analysisResult, type AnalysisId } from '@/lib/gis/analysis';

export default function GISAnalysisPanel({ record, onTile }: { record: GISRecord; onTile: (url: string | null) => void }) {
  const [tool, setTool] = useState<AnalysisId>('WEATHER');
  const [start, setStart] = useState(() => new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [end, setEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(false), [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReturnType<typeof analysisResult> | null>(null);
  const [ranAt, setRanAt] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  const tile = useRef(onTile); tile.current = onTile;
  useEffect(() => {
    request.current?.abort(); setResult(null); setError(null); setLoading(false); setRanAt(null); tile.current(null);
    return () => { request.current?.abort(); tile.current(null); };
  }, [record.id, tool, start, end]);
  const option = analysisOptions.find(option => option.id === tool)!;
  const supported = record.geometry?.type === 'Polygon';
  async function run() {
    if (!supported || record.geometry?.type !== 'Polygon') return;
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    setLoading(true); setError(null); setResult(null); onTile(null);
    try {
      const response = await fetch(`/api/${option.api === 'gis' ? 'gis' : 'weather'}/analyze`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({ polygon: record.geometry.coordinates, type: tool, dateRange: { start, end } }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || body.error || 'Analysis could not be completed.');
      if (controller.signal.aborted) return;
      const value = analysisResult(tool, body); setResult(value); onTile(value.tileUrl);
      setRanAt(new Date().toLocaleString('en-GB', { timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short' }));
    } catch (cause) { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Please try again.'); }
    finally { if (!controller.signal.aborted) setLoading(false); }
  }
  return <section className="gis-details-section"><h3>Farm analysis</h3><div className="gis-analysis">
    <label>Analysis tool<select value={tool} onChange={event => setTool(event.target.value as AnalysisId)}>{analysisOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}</select></label>
    {option.api === 'gis' && tool !== 'ELEVATION' && tool !== 'SOIL_MOISTURE' && <div className="grid grid-cols-2 gap-2"><label>From<input type="date" value={start} max={end} onChange={event => setStart(event.target.value)} /></label><label>To<input type="date" value={end} min={start} max={new Date().toISOString().slice(0, 10)} onChange={event => setEnd(event.target.value)} /></label></div>}
    {!supported && <p className="gis-detail-note">These tools currently use a single recorded farm boundary. {record.mapping === 'location' ? 'A location point does not define a farm boundary.' : 'Review the farm record before running boundary analysis.'}</p>}
    <Button size="sm" disabled={loading || !supported || !start || !end || start > end} onClick={run}>{loading ? 'Running analysis…' : 'Run analysis'}</Button>
    {error && <p role="alert" className="gis-detail-note" data-warning="true">{error}</p>}
    {result && <><dl>{result.metrics.map(metric => <div key={metric.label}><dt>{metric.label}</dt><dd>{metric.value}</dd></div>)}</dl>{!result.metrics.length && <p className="gis-detail-note">No readings were returned for this selection.</p>}<p className="gis-scope">Source: {result.source}<br />{result.period || 'Period not supplied'}<br />Retrieved: {ranAt} WAT</p>{result.note && <p className="gis-detail-note">{result.note}</p>}<p className="gis-scope">Location-based estimate at the boundary centre; this is not a parcel-wide field measurement.</p></>}
  </div></section>;
}
