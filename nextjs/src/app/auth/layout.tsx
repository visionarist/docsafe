import { AuthBackLink, AuthSidePanel } from "./AuthSidebar";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import SecurityFooter from "@/components/SecurityFooter";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const productName = process.env.NEXT_PUBLIC_PRODUCTNAME;

  return (
    <div className="flex min-h-screen">
      <div className="w-full lg:w-1/2 flex flex-col justify-center min-h-screen py-12 px-4 sm:px-6 lg:px-8 bg-white relative">
        <div>
          <AuthBackLink />
          <div className="absolute right-8 top-8">
            <LanguageSwitcher />
          </div>

          <div className="sm:mx-auto sm:w-full sm:max-w-md">
            <div className="sm:mx-auto sm:w-full sm:max-w-md">
              <div className="flex flex-col items-center">
                {/* Div bleu pour le fond du badge */}
                <div className="flex h-12 w-12 items-center justify-center rounded-md bg-primary-600 mb-2">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="120"
                    height="120"
                    viewBox="0 0 24 24"
                    fill="#0887c2"
                    stroke="white"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="h-6 w-6"
                  >
                    <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"></path>
                  </svg>
                </div>

                <h2 className="text-center text-3xl font-bold tracking-tight text-gray-900">
                  {productName}
                </h2>
              </div>
            </div>
          </div>

          <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
            {children}
          </div>
        </div>
      </div>

      <div className="absolute bottom-4 w-full lg:w-1/2 flex flex-col items-center justify-center px-4 sm:px-6 lg:px-8">
        <SecurityFooter />
      </div>

      <AuthSidePanel />
    </div>
  );
}
