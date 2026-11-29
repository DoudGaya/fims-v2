"use client";

import { useCallback, useEffect, useState } from "react";

/** Cancel superseded reads so an older response cannot replace a new filter result. */
export function useRegistryResource<T>(url: string, enabled: boolean) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion(v => v + 1), []);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    async function read() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(url, {signal: controller.signal, cache: "no-store"});
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || "Please try again.");
        if (!controller.signal.aborted) setData(body);
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Please try again.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void read();
    return () => controller.abort();
  }, [url, enabled, version]);
  return {data, loading, error, refresh};
}
