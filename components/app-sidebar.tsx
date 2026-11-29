"use client";

import * as React from "react";
import Image from "next/image";
import {
  Home,
  ChartBar,
  Users,
  Building,
  FileText,
  Globe,
  Settings,
  Leaf,
  BriefcaseBusiness,
  Key,
  ClipboardList,
  ClipboardCheck,
  MessageSquare,
  Handshake,
  FileBarChart2,
} from "lucide-react";

import { NavMain } from "@/components/nav-main";
import { NavUser } from "@/components/nav-user";
import logo from "@/public/ccsa-logo.png";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarRail,
} from "@/components/ui/sidebar";
import { usePermissions } from "./PermissionProvider";
import { PERMISSIONS } from "@/lib/permissions";
import { useSession } from "next-auth/react";

// Navigation items with permissions
const navigationConfig = [
  {
    title: "Reports",
    url: "/reports",
    icon: FileBarChart2,
    requiredPermission: PERMISSIONS.ANALYTICS_READ,
  },
  {
    title: "Dashboard",
    url: "/dashboard",
    icon: Home,
    requiredPermission: PERMISSIONS.DASHBOARD_ACCESS,
  },
  {
    title: "Analytics",
    url: "/analytics",
    icon: ChartBar,
    requiredPermission: PERMISSIONS.DASHBOARD_ACCESS,
  },
  {
    title: "Farmers",
    url: "/farmers",
    icon: Users,
    requiredPermission: PERMISSIONS.FARMERS_READ,
  },
  {
    title: "Households",
    url: "/households",
    icon: Home,
    requiredPermission: PERMISSIONS.HOUSEHOLDS_READ,
  },
  {
    title: "Agents",
    url: "/agents",
    icon: BriefcaseBusiness, // UserGroup equivalent
    requiredPermission: PERMISSIONS.AGENTS_READ,
  },
  {
    title: "Clusters",
    url: "/clusters",
    icon: Building,
    requiredPermission: PERMISSIONS.CLUSTERS_READ,
  },
  {
    title: "Farms",
    url: "/farms",
    icon: Leaf, // Farms equivalent
    requiredPermission: PERMISSIONS.FARMS_READ,
  },
  {
    title: "Certificates",
    url: "/certificates",
    icon: FileText,
    requiredPermission: PERMISSIONS.CERTIFICATES_READ,
  },
  {
    title: "Communications",
    url: "/communications",
    icon: MessageSquare,
    requiredPermission: PERMISSIONS.COMMUNICATIONS_READ,
  },
  {
    title: "Agri-Business",
    url: "/agribusiness/pipeline",
    icon: Handshake,
    requiredPermission: PERMISSIONS.AGRIBUSINESS_READ,
  },
  {
    title: "Users",
    url: "/users",
    icon: Users,
    requiredPermission: PERMISSIONS.USERS_READ,
  },
  // {
  //   title: 'Roles',
  //   url: '/roles',
  //   icon: ShieldCheck,
  //   requiredPermission: PERMISSIONS.ROLES_READ
  // },
  {
    title: "GIS",
    url: "/gis-map-google",
    icon: Globe,
    requiredPermission: PERMISSIONS.GIS_VIEW,
    items: [
      { title: "Farm GIS", url: "/gis-map-google" },
      { title: "Farmers GIS", url: "/farmers-gis" },
    ],
  },
  {
    title: "Settings",
    url: "/settings",
    icon: Settings,
    requiredPermission: PERMISSIONS.SETTINGS_READ,
  },
  {
    title: "Surveys",
    url: "/surveys",
    icon: ClipboardList,
    requiredPermission: PERMISSIONS.SURVEYS_READ,
  },
  {
    title: "Corrections",
    url: "/corrections",
    icon: ClipboardCheck,
    requiredPermission: PERMISSIONS.CORRECTIONS_READ,
  },
  {
    title: "API Keys",
    url: "/api-keys",
    icon: Key,
    requiredPermission: PERMISSIONS.SYSTEM_MANAGE_INTEGRATIONS,
  },
  {
    title: "Requests",
    url: "/requests",
    icon: ClipboardList,
    requiredPermission: PERMISSIONS.REQUESTS_READ,
    items: [
      { title: "API Access Requests", url: "/requests/api-access-requests" },
      { title: "Zora Requests", url: "/requests/zora-requests" },
      { title: "Delete Requests", url: "/requests/delete-requests" },
      { title: "Account Deletions", url: "/account-deletions" },
    ],
  },
];

export function AppSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { data: session } = useSession();
  const { hasPermission } = usePermissions();

  // Filter navigation based on permissions
  const filteredNav = navigationConfig.filter((item) => {
    if (!item.requiredPermission) return true;
    return hasPermission(item.requiredPermission);
  });

  const userData = {
    name: session?.user?.name || "User",
    email: session?.user?.email || "",
    avatar: session?.user?.image || "",
  };

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader className="fims-brand">
        <Image src={logo} alt="CCSA FIMS" priority />
        <p>Field information management</p>
      </SidebarHeader>
      <SidebarContent>
        <NavMain
          label="Workspace"
          items={["Dashboard", "Analytics", "Reports"].flatMap((title) =>
            filteredNav.filter((i) => i.title === title),
          )}
        />
        <NavMain
          label="Field operations"
          items={filteredNav.filter((i) =>
            [
              "Farmers",
              "Households",
              "Agents",
              "Clusters",
              "Farms",
              "GIS",
            ].includes(i.title),
          )}
        />
        <NavMain
          label="Programmes"
          items={filteredNav.filter((i) =>
            [
              "Certificates",
              "Communications",
              "Agri-Business",
              "Surveys",
              "Corrections",
            ].includes(i.title),
          )}
        />
        <NavMain
          label="Administration"
          items={filteredNav.filter((i) =>
            ["Users", "API Keys", "Requests", "Settings"].includes(i.title),
          )}
        />
        {/* <NavProjects projects={data.projects} /> */}
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={userData} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
