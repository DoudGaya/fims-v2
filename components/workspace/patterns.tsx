"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, Columns3, Loader2, Search, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TableCell, TableRow } from "@/components/ui/table";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger, DropdownMenuCheckboxItem, DropdownMenuLabel } from "@/components/ui/dropdown-menu";

export function PageHeader({ title, description, actions, back }: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return <header className="workspace-page-header">
    <div className="min-w-0">
      {back && <Link className="workspace-back" href={back.href}><ArrowLeft size={14} />{back.label}</Link>}
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
    {actions && <div className="workspace-page-actions">{actions}</div>}
  </header>;
}

export function RecordSummary({ items, dataset, note }: {
  items: { label: string; value: ReactNode }[];
  dataset?: string;
  note?: string;
}) {
  return <section className="workspace-summary" aria-label="Record summary">
    <div className="workspace-summary-values">{items.map(item => <div key={item.label}><span>{item.label}</span><strong>{item.value ?? "—"}</strong></div>)}</div>
    <div className="workspace-summary-aside">
      {note && <span>{note}</span>}
      {dataset && <Link href={`/analytics?dataset=${dataset}`}>Explore insights <ArrowUpRight size={14}/></Link>}
    </div>
  </section>;
}

export function SearchField({ value, onChange, placeholder, label = "Search records" }: {
  value: string; onChange: (value: string) => void; placeholder: string; label?: string;
}) {
  return <label className="workspace-search"><span className="sr-only">{label}</span><Search size={16} aria-hidden="true"/><Input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}/></label>;
}

export function FilterField({ label, children }: {label: string; children: ReactNode}) {
  return <div className="workspace-filter-field"><span>{label}</span>{children}</div>;
}

export function FilterSummary({ filtered, pending, children }: {filtered: boolean; pending?: boolean; children?: ReactNode}) {
  return <div className="workspace-filter-summary" aria-live="polite"><span>{children || (filtered ? "Filters applied" : "Showing all records")}</span>{pending && <span className="text-report-amber">Changes ready to apply</span>}</div>;
}

export function useRegistryColumns<const T extends readonly {id: string; label: string; defaultVisible?: boolean}[]>(definitions: T) {
  const [hidden, setHidden] = useState<Set<string>>(() => new Set(definitions.filter(c => c.defaultVisible === false).map(c => c.id)));
  const visible = (id: T[number]["id"]) => !hidden.has(id);
  const menu = <DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="sm"><Columns3 size={14}/>Columns</Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuLabel>Optional columns</DropdownMenuLabel>{definitions.map(c => <DropdownMenuCheckboxItem key={c.id} checked={!hidden.has(c.id)} onSelect={e => e.preventDefault()} onCheckedChange={checked => setHidden(prev => {const next = new Set(prev); if (checked) next.delete(c.id); else next.add(c.id); return next;})}>{c.label}</DropdownMenuCheckboxItem>)}</DropdownMenuContent></DropdownMenu>;
  return { visible, menu };
}

export function RegistryPagination({page, pageSize, total, onPageChange, onPageSizeChange, loading = false}: {
  page: number; pageSize: number; total: number; onPageChange: (page: number) => void; onPageSizeChange?: (size: number) => void; loading?: boolean;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = total ? (page - 1) * pageSize + 1 : 0;
  return <footer className="workspace-pagination">
    <span>{loading ? "Loading records…" : `Showing ${first.toLocaleString()}–${Math.min(page * pageSize, total).toLocaleString()} of ${total.toLocaleString()}`}</span>
    <div>{onPageSizeChange && <label>Rows <select value={pageSize} onChange={e => onPageSizeChange(Number(e.target.value))} disabled={loading}>{[10, 20, 50].map(size => <option key={size} value={size}>{size}</option>)}</select></label>}
      <Button variant="outline" size="sm" onClick={() => onPageChange(page - 1)} disabled={loading || page <= 1} aria-label="Previous page"><ChevronLeft size={14}/>Previous</Button>
      <span className="workspace-page-number">{page} / {pages}</span>
      <Button variant="outline" size="sm" onClick={() => onPageChange(page + 1)} disabled={loading || page >= pages} aria-label="Next page">Next<ChevronRight size={14}/></Button>
    </div>
  </footer>;
}

export function TableFeedback({ columns, loading, error, empty, onRetry, onReset }: {
  columns: number; loading?: boolean; error?: string | null; empty: string; onRetry?: () => void; onReset?: () => void;
}) {
  return <TableRow><TableCell colSpan={columns}><div className="workspace-table-feedback" role={error ? "alert" : "status"}>
    {loading ? <><Loader2 className="animate-spin" size={22}/><strong>Loading records…</strong></> : error ? <><AlertCircle size={22}/><strong>We couldn’t load these records</strong><span>{error}</span>{onRetry && <Button variant="outline" size="sm" onClick={onRetry}>Try again</Button>}</> : <><Search size={22}/><strong>{empty}</strong><span>Try another search or clear your filters.</span>{onReset && <Button variant="outline" size="sm" onClick={onReset}>Clear filters</Button>}</>}
  </div></TableCell></TableRow>;
}

export function FormSectionNav({ sections }: {sections: {id: string; label: string}[]}) {
  return <nav className="workspace-section-nav" aria-label="Form sections"><span>Jump to section</span>{sections.map(s => <a key={s.id} href={`#${s.id}`}>{s.label}</a>)}</nav>;
}
