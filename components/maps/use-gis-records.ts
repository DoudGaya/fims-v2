'use client';
import { useEffect, useState } from 'react';
import type { GISResult } from '@/lib/gis/types';

export function useGISRecords(url: string | null, version = 0) {
  const key = `${url}:${version}`;
  const [result, setResult] = useState<{ key: string; data: GISResult | null; error: string | null; loading: boolean }>({ key: '', data: null, error: null, loading: true });
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    void fetch(url, { cache: 'no-store', signal: controller.signal }).then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Records could not be loaded.');
      if (!controller.signal.aborted) setResult({ key, data: body, error: null, loading: false });
    }).catch(error => { if (!controller.signal.aborted) setResult({ key, data: null, error: error instanceof Error ? error.message : 'Please try again.', loading: false }); });
    return () => controller.abort();
  }, [url, key]);
  return result.key === key ? result : { key, data: null, error: null, loading: Boolean(url) };
}
