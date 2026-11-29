"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Fragment } from "react";
const names: Record<string, string> = {
  dashboard: "Overview",
  analytics: "Analytics",
  reports: "Reports",
  agribusiness: "Agri-business",
  pipeline: "Pipeline",
  "gis-map-google": "Farm GIS",
  "farmers-gis": "Farmers GIS",
  create: "Create",
  new: "Create",
  "api-keys": "API keys",
};
export function DynamicBreadcrumb() {
  const path = usePathname().split("/").filter(Boolean);
  return (
    <nav className="fims-breadcrumb" aria-label="Breadcrumb">
      <Link href="/dashboard">CCSA FIMS</Link>
      {path.map((part, i) => {
        const name =
          names[part] ??
          (/^[a-z0-9-]{20,}$/i.test(part)
            ? "Record details"
            : part.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()));
        return (
          <Fragment key={i}>
            <span aria-hidden="true">/</span>
            {i === path.length - 1 ? (
              <span aria-current="page">{name}</span>
            ) : (
              <Link href={"/" + path.slice(0, i + 1).join("/")}>{name}</Link>
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}
