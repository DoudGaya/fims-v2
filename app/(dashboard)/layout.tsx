import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { DynamicBreadcrumb } from "@/components/dynamic-breadcrumb";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { RegistryInsightsLink } from "@/components/reporting/registry-insights-link";
import { WorkspaceFrame } from "@/components/workspace/frame";
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="fims-app">
      <a href="#main-content" className="workspace-skip-link">Skip to content</a>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset className="min-w-0">
          <header className="fims-topbar">
            <div className="flex min-w-0 items-center gap-4">
              <SidebarTrigger />
              <DynamicBreadcrumb />
            </div>
            <div className="fims-topbar-right">
              <RegistryInsightsLink />
              <ThemeToggle />
            </div>
          </header>
          <main id="main-content" className="fims-content">
            <WorkspaceFrame>{children}</WorkspaceFrame>
          </main>
        </SidebarInset>
      </SidebarProvider>
    </div>
  );
}
