"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3 } from "lucide-react";
import { usePermissions } from "@/components/PermissionProvider";
const datasets: Record<string, string> = {
  farmers: "farmers",
  farms: "farms",
  agents: "agents",
  households: "households",
  clusters: "clusters",
  agribusiness: "businesses",
  certificates: "certificates",
  surveys: "surveys",
  corrections: "corrections",
  communications: "communications",
  users: "users",
  requests: "requests",
};
export function RegistryInsightsLink() {
  const path = usePathname();
  const { hasAnyPermission } = usePermissions();
  const dataset = datasets[path.split("/")[1]];
  if (!dataset || !hasAnyPermission(["analytics.read", "dashboard.access"]))
    return null;
  return (
    <Link href={`/analytics?dataset=${dataset}`}>
      <BarChart3 size={15} />
      View insights
    </Link>
  );
}
