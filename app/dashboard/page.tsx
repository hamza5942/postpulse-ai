import { Suspense } from "react";
import { Loader2 } from "lucide-react";
import StudioDashboard from "@/components/StudioDashboard";

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
        </div>
      }
    >
      <StudioDashboard />
    </Suspense>
  );
}
