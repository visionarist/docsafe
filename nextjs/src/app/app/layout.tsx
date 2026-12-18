import { Suspense } from "react";
import AppLayout from "@/components/AppLayout";
import { GlobalProvider } from "@/lib/context/GlobalContext";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <GlobalProvider>
      <Suspense fallback={
        <div className="flex items-center justify-center min-h-screen">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600" />
        </div>
      }>
        <AppLayout>{children}</AppLayout>
      </Suspense>
    </GlobalProvider>
  );
}
