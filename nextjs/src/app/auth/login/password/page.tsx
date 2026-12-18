import { Suspense } from "react";
import { PasswordLoginForm } from "./PasswordLoginForm";

// DISABLE_SIGNUP is read when the page is requested, not at build time.
export const dynamic = "force-dynamic";

export default function PasswordLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
          <div className="text-sm text-gray-500">Chargement...</div>
        </div>
      }
    >
      <PasswordLoginForm signupEnabled={process.env.DISABLE_SIGNUP !== "true"} />
    </Suspense>
  );
}
