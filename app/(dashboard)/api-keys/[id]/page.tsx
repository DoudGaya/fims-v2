'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter, useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeftIcon,
  KeyIcon,
  ClipboardDocumentIcon,
  CheckIcon,
  XCircleIcon,
  CheckCircleIcon,
  ArrowPathIcon,
  ExclamationTriangleIcon,
  ChartBarIcon,
  ClockIcon,
  ShieldCheckIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

const VALID_SCOPES = [
  { id: 'farmers:read', label: 'Farmers' },
  { id: 'farms:read', label: 'Farms' },
  { id: 'clusters:read', label: 'Clusters' },
  { id: 'analytics:read', label: 'Analytics' },
  { id: 'nin:verify', label: 'NIN Verification' },
];

interface ApiKeyDetail {
  id: string;
  keyPrefix: string;
  name: string;
  description: string | null;
  scopes: string[];
  allowSensitiveFields: boolean;
  rateLimit: number;
  isActive: boolean;
  expiresAt: string | null;
  lastUsedAt: string | null;
  requestCount: number;
  createdAt: string;
  updatedAt: string;
  createdBy: { displayName: string; email: string } | null;
}

interface UsageLog {
  id: string;
  endpoint: string;
  method: string;
  statusCode: number;
  ipAddress: string | null;
  createdAt: string;
}

interface UsageData {
  logs: UsageLog[];
  stats?: {
    totalRequests: number;
    lastUsedAt: string | null;
    endpointBreakdown?: Array<{ endpoint: string; count: number }>;
    statusBreakdown?: Array<{ statusCode: number; count: number }>;
  };
}

interface RotatedKey {
  token: string;
  name: string;
}

export default function ApiKeyDetailPage() {
  const { data: session } = useSession();
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [apiKey, setApiKey] = useState<ApiKeyDetail | null>(null);
  const [usage, setUsage] = useState<UsageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit state
  const [editForm, setEditForm] = useState({
    name: '',
    description: '',
    scopes: [] as string[],
    rateLimit: 100,
    allowSensitiveFields: false,
    isActive: true,
    expiresAt: '',
  });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Rotate state
  const [showRotate, setShowRotate] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [rotatedKey, setRotatedKey] = useState<RotatedKey | null>(null);
  const [copied, setCopied] = useState(false);

  // Delete state
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [keyRes, usageRes] = await Promise.all([
        fetch(`/api/admin/api-keys/${id}`),
        fetch(`/api/admin/api-keys/${id}/usage`),
      ]);
      if (!keyRes.ok) throw new Error('API key not found');
      const keyJson = await keyRes.json();
      const rawKey = keyJson.data ?? keyJson;
      const keyData: ApiKeyDetail = {
        ...rawKey,
        requestCount: Number(rawKey.requestCount ?? 0),
        scopes: Array.isArray(rawKey.scopes) ? rawKey.scopes : [],
      };
      setApiKey(keyData);
      setEditForm({
        name: keyData.name || '',
        description: keyData.description ?? '',
        scopes: keyData.scopes,
        rateLimit: keyData.rateLimit ?? 100,
        allowSensitiveFields: !!keyData.allowSensitiveFields,
        isActive: !!keyData.isActive,
        expiresAt: keyData.expiresAt ? keyData.expiresAt.slice(0, 10) : '',
      });
      if (usageRes.ok) {
        const usageJson = await usageRes.json();
        const usagePayload = usageJson.data ?? usageJson;
        setUsage({
          logs: usagePayload.recentLogs ?? usagePayload.logs ?? [],
          stats: usagePayload.stats,
        });
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    if (session) fetchData();
  }, [session, fetchData]);

  function toggleScope(scope: string) {
    setEditForm(f => ({
      ...f,
      scopes: f.scopes.includes(scope) ? f.scopes.filter(s => s !== scope) : [...f.scopes, scope],
    }));
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveError(null);
    setSaveSuccess(false);
    try {
      const body: Record<string, any> = {
        name: editForm.name,
        scopes: editForm.scopes,
        rateLimit: editForm.rateLimit,
        allowSensitiveFields: editForm.allowSensitiveFields,
        isActive: editForm.isActive,
      };
      if (editForm.description) body.description = editForm.description;
      body.expiresAt = editForm.expiresAt ? new Date(editForm.expiresAt).toISOString() : null;

      const res = await fetch(`/api/admin/api-keys/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Failed to save');
      const updatedKey = json.data ?? json;
      setApiKey(prev => (prev ? {
        ...prev,
        ...updatedKey,
        requestCount: Number(updatedKey.requestCount ?? prev.requestCount ?? 0),
        scopes: Array.isArray(updatedKey.scopes) ? updatedKey.scopes : prev.scopes,
      } : updatedKey));
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (e: any) {
      setSaveError(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleRotate() {
    setRotating(true);
    try {
      const res = await fetch(`/api/admin/api-keys/${id}/rotate`, { method: 'POST' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? 'Failed to rotate');
      setRotatedKey({ token: json.token, name: apiKey?.name ?? '' });
      await fetchData();
    } catch (e: any) {
      alert(e.message);
    } finally {
      setRotating(false);
    }
  }

  async function handleDeleteKey() {
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/api-keys/${id}?permanent=true`, { method: 'DELETE' });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error ?? 'Failed to delete key');
      }
      router.push('/api-keys');
    } catch (e: any) {
      alert(e.message);
      setDeleting(false);
    }
  }

  function copyToken(token: string) {
    navigator.clipboard.writeText(token);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  function formatDate(d: string | null) {
    if (!d) return '—';
    return new Date(d).toLocaleString('en-GB', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  }

  function statusColor(code: number) {
    if (code < 300) return 'text-status-success dark:text-green-400';
    if (code < 500) return 'text-status-warning dark:text-amber-400';
    return 'text-status-danger dark:text-red-400';
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32 text-muted-foreground">
        <ArrowPathIcon className="h-6 w-6 animate-spin mr-2" /> Loading…
      </div>
    );
  }

  if (error || !apiKey) {
    return (
      <div className="p-6">
        <div className="flex items-center gap-2 text-red-500 mb-4">
          <ExclamationTriangleIcon className="h-5 w-5" />
          {error ?? 'Key not found'}
        </div>
        <Link href="/api-keys">
          <Button variant="outline" size="sm" className="gap-2">
            <ArrowLeftIcon className="h-4 w-4" /> Back to API Keys
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Link href="/api-keys">
          <Button variant="ghost" size="sm" className="gap-1.5 dark:text-muted-foreground dark:hover:text-white">
            <ArrowLeftIcon className="h-4 w-4" /> API Keys
          </Button>
        </Link>
        <span className="text-muted-foreground dark:text-muted-foreground">/</span>
        <h1 className="text-xl font-bold text-foreground dark:text-foreground truncate">{apiKey.name}</h1>
        {apiKey.isActive ? (
          <span className="inline-flex items-center gap-1 text-xs text-status-success dark:text-green-400 bg-status-success-soft dark:bg-green-900/20 px-2 py-0.5 rounded-full">
            <CheckCircleIcon className="h-3.5 w-3.5" /> Active
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground dark:text-muted-foreground bg-muted dark:bg-card px-2 py-0.5 rounded-full">
            <XCircleIcon className="h-3.5 w-3.5" /> Revoked
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Stats + Usage */}
        <div className="lg:col-span-2 space-y-6">
          {/* Stats */}
          <div className="grid grid-cols-3 gap-4">
            <Card className="dark:bg-card dark:border-border">
              <CardContent className="pt-4">
                <div className="text-2xl font-bold text-primary dark:text-primary">
                  {(apiKey.requestCount ?? 0).toLocaleString()}
                </div>
                <div className="text-xs text-muted-foreground dark:text-muted-foreground mt-0.5">Total Requests</div>
              </CardContent>
            </Card>
            <Card className="dark:bg-card dark:border-border">
              <CardContent className="pt-4">
                <div className="text-2xl font-bold text-foreground dark:text-foreground">{apiKey.rateLimit ?? 100}</div>
                <div className="text-xs text-muted-foreground dark:text-muted-foreground mt-0.5">Req/min limit</div>
              </CardContent>
            </Card>
            <Card className="dark:bg-card dark:border-border">
              <CardContent className="pt-4">
                <div className="text-sm font-semibold text-foreground dark:text-foreground leading-tight">
                  {apiKey.lastUsedAt ? formatDate(apiKey.lastUsedAt) : 'Never used'}
                </div>
                <div className="text-xs text-muted-foreground dark:text-muted-foreground mt-0.5">Last Used</div>
              </CardContent>
            </Card>
          </div>

          {/* Recent Logs */}
          <Card className="dark:bg-card dark:border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-base dark:text-foreground flex items-center gap-2">
                <ChartBarIcon className="h-4 w-4 text-primary dark:text-primary" />
                Recent Requests
              </CardTitle>
              <CardDescription className="dark:text-muted-foreground">Last 50 API calls</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              {!usage || !usage.logs || usage.logs.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-muted-foreground">
                  <ClockIcon className="h-8 w-8 mb-2 opacity-40" />
                  <p className="text-sm">No requests logged yet.</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="dark:border-border">
                      <TableHead className="dark:text-muted-foreground">Endpoint</TableHead>
                      <TableHead className="dark:text-muted-foreground">Method</TableHead>
                      <TableHead className="dark:text-muted-foreground">Status</TableHead>
                      <TableHead className="dark:text-muted-foreground">IP</TableHead>
                      <TableHead className="dark:text-muted-foreground">Time</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {usage.logs.map(log => (
                      <TableRow key={log.id} className="dark:border-border text-sm">
                        <TableCell className="font-mono text-xs dark:text-muted-foreground">{log.endpoint}</TableCell>
                        <TableCell className="dark:text-muted-foreground">{log.method}</TableCell>
                        <TableCell className={`font-semibold ${statusColor(log.statusCode)}`}>{log.statusCode}</TableCell>
                        <TableCell className="dark:text-muted-foreground text-xs">{log.ipAddress ?? '—'}</TableCell>
                        <TableCell className="dark:text-muted-foreground text-xs whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString('en-GB', {
                            day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
                          })}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Edit + Actions */}
        <div className="space-y-4">
          {/* Key Info */}
          <Card className="dark:bg-card dark:border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm dark:text-foreground flex items-center gap-2">
                <KeyIcon className="h-4 w-4 text-primary dark:text-primary" />
                Key Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <div className="text-xs text-muted-foreground dark:text-muted-foreground">Prefix</div>
                <code className="text-xs bg-muted dark:bg-card dark:text-muted-foreground px-1.5 py-0.5 rounded">
                  {apiKey.keyPrefix}…
                </code>
              </div>
              <div>
                <div className="text-xs text-muted-foreground dark:text-muted-foreground">Created</div>
                <div className="dark:text-muted-foreground">{formatDate(apiKey.createdAt)}</div>
              </div>
              {apiKey.createdBy && (
                <div>
                  <div className="text-xs text-muted-foreground dark:text-muted-foreground">Created By</div>
                  <div className="dark:text-muted-foreground">{apiKey.createdBy.displayName}</div>
                </div>
              )}
              {apiKey.expiresAt && (
                <div>
                  <div className="text-xs text-muted-foreground dark:text-muted-foreground">Expires</div>
                  <div className="dark:text-muted-foreground">{formatDate(apiKey.expiresAt)}</div>
                </div>
              )}
              <div>
                <div className="text-xs text-muted-foreground dark:text-muted-foreground mb-1">Scopes</div>
                <div className="flex flex-wrap gap-1">
                  {apiKey.scopes.map(s => (
                    <Badge key={s} variant="secondary" className="text-xs dark:bg-card dark:text-muted-foreground">{s}</Badge>
                  ))}
                </div>
              </div>
              {apiKey.allowSensitiveFields && (
                <div className="flex items-center gap-1.5 text-status-warning dark:text-amber-400">
                  <ShieldCheckIcon className="h-4 w-4" />
                  <span className="text-xs font-medium">Sensitive fields enabled</span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Rotate Key */}
          <Card className="dark:bg-card dark:border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm dark:text-foreground">Rotate Key</CardTitle>
              <CardDescription className="text-xs dark:text-muted-foreground">
                Generate a new secret. The old key stops working immediately.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                variant="outline"
                size="sm"
                className="w-full gap-2 border-amber-300 text-status-warning hover:bg-status-warning-soft dark:border-amber-700 dark:text-amber-400 dark:hover:bg-amber-900/20"
                onClick={() => setShowRotate(true)}
                disabled={!apiKey.isActive}
              >
                <ArrowPathIcon className="h-4 w-4" />
                Rotate API Key
              </Button>
            </CardContent>
          </Card>

          {/* Edit Form */}
          <Card className="dark:bg-card dark:border-border">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm dark:text-foreground">Edit Settings</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSave} className="space-y-3">
                {saveError && (
                  <div className="text-xs text-status-danger dark:text-red-400 rounded border border-red-200 dark:border-red-700 bg-status-danger-soft dark:bg-red-900/20 p-2">
                    {saveError}
                  </div>
                )}
                {saveSuccess && (
                  <div className="text-xs text-status-success dark:text-green-400 rounded border border-green-200 dark:border-green-700 bg-status-success-soft dark:bg-green-900/20 p-2">
                    Changes saved.
                  </div>
                )}

                <div className="space-y-1">
                  <Label htmlFor="edit-name" className="text-xs dark:text-muted-foreground">Name</Label>
                  <Input
                    id="edit-name"
                    value={editForm.name}
                    onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))}
                    required
                    className="h-8 text-sm dark:bg-card dark:border-border dark:text-foreground"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs dark:text-muted-foreground">Scopes</Label>
                  <div className="grid grid-cols-2 gap-1">
                    {VALID_SCOPES.map(s => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => toggleScope(s.id)}
                        className={`text-xs py-1.5 px-2 rounded border transition-colors ${
                          editForm.scopes.includes(s.id)
                            ? 'border-[#013358] bg-[#013358]/5 dark:bg-[#013358]/20 text-primary dark:text-primary'
                            : 'border-border dark:border-border text-muted-foreground dark:text-muted-foreground'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="edit-rate" className="text-xs dark:text-muted-foreground">Rate Limit (req/min)</Label>
                  <Input
                    id="edit-rate"
                    type="number"
                    min={1}
                    max={5000}
                    value={editForm.rateLimit}
                    onChange={e => setEditForm(f => ({ ...f, rateLimit: parseInt(e.target.value) || 100 }))}
                    className="h-8 text-sm dark:bg-card dark:border-border dark:text-foreground"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <input
                    id="edit-active"
                    type="checkbox"
                    checked={editForm.isActive}
                    onChange={e => setEditForm(f => ({ ...f, isActive: e.target.checked }))}
                    className="h-4 w-4 rounded border-border text-primary"
                  />
                  <Label htmlFor="edit-active" className="text-xs cursor-pointer dark:text-muted-foreground">Active</Label>
                </div>

                <Button
                  type="submit"
                  size="sm"
                  disabled={saving || editForm.scopes.length === 0}
                  className="w-full bg-primary hover:bg-[#01254a] text-primary-foreground"
                >
                  {saving ? <ArrowPathIcon className="h-3.5 w-3.5 animate-spin" /> : 'Save Changes'}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Danger Zone */}
          <Card className="border-red-200 dark:border-red-900/40 bg-red-50/20 dark:bg-red-950/10">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-status-danger dark:text-red-400 flex items-center gap-1.5">
                <TrashIcon className="h-4 w-4" />
                Danger Zone
              </CardTitle>
              <CardDescription className="text-xs text-red-700/80 dark:text-red-300/70">
                Permanently delete this key, revoke all access, and cascade purge related usage logs.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button
                variant="destructive"
                size="sm"
                className="w-full gap-2 bg-red-600 hover:bg-red-700 text-white text-xs"
                onClick={() => setShowDeleteModal(true)}
              >
                <TrashIcon className="h-3.5 w-3.5" />
                Delete API Key Access
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Rotate confirmation dialog */}
      <Dialog open={showRotate} onOpenChange={open => { if (!open) { setShowRotate(false); setRotatedKey(null); setCopied(false); } }}>
        <DialogContent className="max-w-md dark:bg-card dark:border-border">
          {rotatedKey ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-status-success dark:text-green-400">
                  <CheckCircleIcon className="h-5 w-5" />
                  Key Rotated
                </DialogTitle>
                <DialogDescription className="dark:text-muted-foreground">Copy your new token — it will not be shown again.</DialogDescription>
              </DialogHeader>
              <div className="space-y-3 py-2">
                <div className="rounded-lg border border-amber-200 dark:border-amber-700 bg-status-warning-soft dark:bg-amber-900/20 p-3 flex gap-2">
                  <ExclamationTriangleIcon className="h-4 w-4 text-status-warning dark:text-amber-400 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-status-warning dark:text-amber-300">The previous token is now invalid. Update your integrations immediately.</p>
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-xs bg-muted dark:bg-card dark:text-gray-200 px-2 py-2 rounded border dark:border-border font-mono break-all select-all">
                    {rotatedKey.token}
                  </code>
                  <Button size="sm" variant="outline" className="shrink-0 gap-1 dark:border-border" onClick={() => copyToken(rotatedKey.token)}>
                    {copied ? <CheckIcon className="h-4 w-4 text-green-500" /> : <ClipboardDocumentIcon className="h-4 w-4" />}
                    {copied ? 'Copied' : 'Copy'}
                  </Button>
                </div>
              </div>
              <DialogFooter>
                <Button onClick={() => { setShowRotate(false); setRotatedKey(null); setCopied(false); }} className="bg-primary hover:bg-[#01254a] text-primary-foreground">
                  Done
                </Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="dark:text-foreground">Rotate API Key?</DialogTitle>
                <DialogDescription className="dark:text-muted-foreground">
                  This will invalidate the current token and generate a new one. Any integrations using the old token will break immediately.
                </DialogDescription>
              </DialogHeader>
              <div className="rounded-lg border border-red-200 dark:border-red-700 bg-status-danger-soft dark:bg-red-900/20 p-3 flex gap-2">
                <ExclamationTriangleIcon className="h-4 w-4 text-status-danger dark:text-red-400 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-status-danger dark:text-red-300">This action cannot be undone.</p>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setShowRotate(false)} className="dark:border-border dark:text-muted-foreground">
                  Cancel
                </Button>
                <Button
                  onClick={handleRotate}
                  disabled={rotating}
                  className="bg-red-600 hover:bg-red-700 text-white gap-2"
                >
                  {rotating ? <ArrowPathIcon className="h-4 w-4 animate-spin" /> : null}
                  {rotating ? 'Rotating…' : 'Rotate Key'}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
      {/* Delete confirmation dialog */}
      <Dialog open={showDeleteModal} onOpenChange={setShowDeleteModal}>
        <DialogContent className="max-w-md dark:bg-card dark:border-border">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-status-danger dark:text-red-400">
              <TrashIcon className="h-5 w-5" />
              Permanently Delete API Key?
            </DialogTitle>
            <DialogDescription className="dark:text-muted-foreground">
              Are you sure you want to delete <span className="font-semibold text-foreground dark:text-foreground">"{apiKey?.name}"</span>?
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border border-red-200 dark:border-red-700 bg-status-danger-soft dark:bg-red-900/20 p-3 flex gap-2">
            <ExclamationTriangleIcon className="h-4 w-4 text-status-danger dark:text-red-400 flex-shrink-0 mt-0.5" />
            <div className="text-xs text-status-danger dark:text-red-300 space-y-1">
              <p className="font-semibold">This operation cannot be reversed.</p>
              <p>All recorded usage logs, telemetry, and access credentials for this key will be permanently expunged.</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteModal(false)} disabled={deleting} className="dark:border-border dark:text-muted-foreground">
              Cancel
            </Button>
            <Button
              onClick={handleDeleteKey}
              disabled={deleting}
              className="bg-red-600 hover:bg-red-700 text-white gap-2"
            >
              {deleting ? <ArrowPathIcon className="h-4 w-4 animate-spin" /> : <TrashIcon className="h-4 w-4" />}
              {deleting ? 'Deleting…' : 'Delete Key'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
