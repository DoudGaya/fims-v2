"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** One layout foundation for registries, record details, and long forms. */
export function WorkspaceFrame({children}: {children: ReactNode}) {
  const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean);
  const form = parts.some(part => ["create", "new", "edit"].includes(part));
  const detail = parts.length > 1 && !["pipeline", "roles", "delete-requests", "api-access-requests", "zora-requests", "access-requests"].includes(parts.at(-1)!);
  return <div className={`workspace-page ${form ? "workspace-form" : detail ? "workspace-detail" : "workspace-registry"}`}>{children}</div>;
}
