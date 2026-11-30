"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  REPORT_DATASETS,
  type DatasetId,
  type ReportFilters,
} from "@/lib/reporting/catalog";
import { RECORD_FIELDS } from "@/lib/reporting/record-fields";

export function saveDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob),
    link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function FieldExport({
  dataset,
  query,
  endpoint,
  selectedIds = [],
}: {
  dataset: DatasetId;
  query: Record<string, string>;
  endpoint: string;
  selectedIds?: string[];
}) {
  const fields = RECORD_FIELDS[dataset];
  const defaults = fields
    .slice(0, dataset === "agents" ? 3 : 6)
    .map((field) => field.key);
  const [keys, setKeys] = useState(defaults),
    [format, setFormat] = useState("xlsx"),
    [selected, setSelected] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const download = async () => {
    setBusy(true);
    setError("");
    try {
      const params = new URLSearchParams({
        ...query,
        dataset,
        columns: keys.join(","),
        format,
      });
      if (selected && selectedIds.length)
        params.set("ids", selectedIds.join(","));
      const response = await fetch(`${endpoint}?${params}`, {
        cache: "no-store",
      });
      if (!response.ok) {
        const result = await response.json();
        throw Error(result.error || "Could not download this report.");
      }
      saveDownload(
        await response.blob(),
        `ccsa-fims-${dataset}-${new Date().toISOString().slice(0, 10)}.${format}`,
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not download this report.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => setKeys(defaults)}
        >
          {dataset === "agents"
            ? "Name, email & performance"
            : "Recommended fields"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => setKeys(fields.map((field) => field.key))}
        >
          Select all
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => setKeys([])}
        >
          Clear
        </Button>
      </div>
      <fieldset
        disabled={busy}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        <legend className="mb-3 text-sm font-semibold">
          Fields to include ({keys.length})
        </legend>
        {fields.map((field) => (
          <label key={field.key} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="accent-primary size-4"
              checked={keys.includes(field.key)}
              onChange={(e) =>
                setKeys((current) =>
                  e.target.checked
                    ? [...current, field.key]
                    : current.filter((key) => key !== field.key),
                )
              }
            />
            {field.label}
          </label>
        ))}
      </fieldset>
      {!!selectedIds.length && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={selected}
            disabled={busy}
            onChange={(e) => setSelected(e.target.checked)}
          />
          Only the {selectedIds.length} selected agents
        </label>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">
          File format
          <select
            className="rounded-md border bg-background px-3 py-2"
            disabled={busy}
            value={format}
            onChange={(e) => setFormat(e.target.value)}
          >
            <option value="xlsx">Excel workbook (.xlsx)</option>
            <option value="csv">CSV (.csv)</option>
            <option value="pdf">CCSA FIMS PDF (.pdf)</option>
          </select>
        </label>
        <Button
          type="button"
          disabled={busy || !keys.length}
          onClick={download}
        >
          {busy ? <Loader2 className="animate-spin" /> : <Download />}
          {busy ? "Preparing download…" : "Download records"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Includes every matching record, using the applied filters. PDF supports
        up to 5,000 rows; Excel and CSV support up to 100,000. Larger results
        require narrower filters.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function AgentExportDialog({
  filters,
  selectedIds,
}: {
  filters: Record<string, string>;
  selectedIds: string[];
}) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Download />
          Export report
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Export agent records</DialogTitle>
          <DialogDescription>
            Choose the fields you need. Performance uses the same activity dates
            and counts as the agent registry.
          </DialogDescription>
        </DialogHeader>
        <FieldExport
          dataset="agents"
          query={filters}
          endpoint="/api/agents/export"
          selectedIds={selectedIds}
        />
      </DialogContent>
    </Dialog>
  );
}

export function RecordExportBuilder({
  datasets,
  filters,
  asOf,
}: {
  datasets: DatasetId[];
  filters: ReportFilters;
  asOf: string;
}) {
  const [chosen, setChosen] = useState<DatasetId>(
    datasets.includes("agents") ? "agents" : datasets[0],
  );
  const dataset = datasets.includes(chosen) ? chosen : datasets[0];
  if (!dataset) return null;
  return (
    <section className="report-panel no-print">
      <div className="report-panel-heading">
        <div>
          <h2>Export individual records</h2>
          <p>
            Choose a dataset and fields. Uses the reporting period and state
            applied above.
          </p>
        </div>
      </div>
      <label className="mb-5 grid max-w-sm gap-1 text-sm font-medium">
        Dataset
        <select
          className="rounded-md border bg-background p-2"
          value={dataset}
          onChange={(e) => setChosen(e.target.value as DatasetId)}
        >
          {REPORT_DATASETS.filter((d) => datasets.includes(d.id)).map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </select>
      </label>
      {dataset === "agents" && (
        <p className="mb-4 text-sm text-muted-foreground">
          Agents are selected by join date; performance measures their activity
          during the same reporting period. For all agents with a specific
          activity range, export from the Agents registry.
        </p>
      )}
      <FieldExport
        key={dataset}
        dataset={dataset}
        query={{ ...filters, asOf }}
        endpoint="/api/reporting/records/export"
      />
    </section>
  );
}
