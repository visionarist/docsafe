import { Suspense } from "react";
import { SetPasswordForm } from "./SetPasswordForm";

export default function SetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
          <div className="text-sm text-gray-500">Chargement...</div>
        </div>
      }
    >
      <SetPasswordForm />
    </Suspense>
  );
}
