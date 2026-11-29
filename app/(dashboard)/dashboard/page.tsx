import { Suspense } from "react";
import {
  ReportingWorkspace,
  ReportSkeleton,
} from "@/components/reporting/workspace";
export default function Page() {
  return (
    <Suspense fallback={<ReportSkeleton />}>
      <ReportingWorkspace mode="dashboard" />
    </Suspense>
  );
}
