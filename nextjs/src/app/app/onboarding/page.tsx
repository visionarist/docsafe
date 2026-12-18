"use client";
import React, { useEffect } from "react";
import { useForm } from "react-hook-form";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Stepper } from "@/components/ui/stepper";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ChevronRight, ChevronLeft, UserPlus, Loader2 } from "lucide-react";
import { createSPASassClient } from "@/lib/supabase/client";
import { useGlobal } from "@/lib/context/GlobalContext";
import { useTranslation } from "react-i18next";
import PasswordStrengthIndicator from "@/components/PasswordStrengthIndicator";

type TeamSizeOption = "1" | "1-5" | "5-20" | "20-50" | "50+";

type SectorOption = "real_estate" | "architecture" | "notary" | "lawyer" | "other";

type FormData = {
  companyName: string;
  siren: string;
  address: string;
  zipcode: string;
  city: string;
  country: string;
  teamSize: TeamSizeOption | "";
  sector: SectorOption | "";
  sectorOther: string;
  adminEmail: string;
  adminPassword: string;
  adminConfirmPassword: string;
  adminFirstName: string;
  adminLastName: string;
};

export default function OnboardingPage() {
  const { t } = useTranslation();
  const { user } = useGlobal();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    watch,
    trigger,
  } = useForm<FormData>({
    defaultValues: {
      country: "France",
      teamSize: "",
      sector: "",
    },
  });

  const sector = watch("sector");
  const [error, setError] = React.useState("");
  const [step, setStep] = React.useState<1 | 2>(1);

  useEffect(() => {
    if (user?.organization_id) {
      if (typeof window !== "undefined") {
        window.location.href = "/app";
      }
    }
  }, [user?.organization_id]);

  const adminPassword = watch("adminPassword");
  const handleNext = async () => {
    const valid = await trigger(["adminFirstName", "adminLastName", "adminEmail", "adminPassword", "adminConfirmPassword"]);
    if (valid) setStep(2);
  };

  const onSubmit = async (data: FormData) => {
    setError("");

    try {
      const response = await fetch("/api/auth/onboarding", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...data,
        }),
      });

      const responseData = await response.json();
      if (!response.ok || !responseData.success) {
        setError(responseData.error || t("onboarding.saveError"));
        return;
      }

      const supabase = await createSPASassClient();
      const { error: signInError } = await supabase.loginEmail(data.adminEmail.trim(), data.adminPassword);
      if (signInError) {
        setError(signInError.message || t("onboarding.signInError"));
        return;
      }

      window.location.href = "/app/organization-settings";
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(t("onboarding.genericError"));
      }
    }
  };

  return (
    <div className="bg-gray-100 py-5 px-4">
      <div className="max-w-xl w-full mx-auto">
        {error && (
          <Alert variant="destructive" className="mb-6">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <Card>
          <CardHeader className="space-y-4">
            <CardTitle>{t("onboarding.title")}</CardTitle>
            <Stepper
              steps={[
                { label: t("onboarding.step1Subtitle") },
                { label: t("onboarding.step2Subtitle") },
              ]}
              currentStep={step}
              className="mb-2"
            />
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
              {step === 1 && (
                <>
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="block text-sm font-medium text-gray-700">
                          {t("onboarding.adminFirstNameLabel")}
                          <span className="text-red-500">*</span>
                        </label>
                        <Input
                          {...register("adminFirstName", {
                            required: t("onboarding.fieldRequired"),
                          })}
                          placeholder={t("onboarding.adminFirstNamePlaceholder")}
                          className={errors.adminFirstName ? "border-destructive focus-visible:ring-destructive" : ""}
                          aria-invalid={!!errors.adminFirstName}
                          aria-describedby={errors.adminFirstName ? "admin-first-name-error" : undefined}
                        />
                        {errors.adminFirstName && (
                          <p id="admin-first-name-error" className="text-sm text-destructive">
                            {errors.adminFirstName.message}
                          </p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <label className="block text-sm font-medium text-gray-700">
                          {t("onboarding.adminLastNameLabel")}
                          <span className="text-red-500">*</span>
                        </label>
                        <Input
                          {...register("adminLastName", {
                            required: t("onboarding.fieldRequired"),
                          })}
                          placeholder={t("onboarding.adminLastNamePlaceholder")}
                          className={errors.adminLastName ? "border-destructive focus-visible:ring-destructive" : ""}
                          aria-invalid={!!errors.adminLastName}
                          aria-describedby={errors.adminLastName ? "admin-last-name-error" : undefined}
                        />
                        {errors.adminLastName && (
                          <p id="admin-last-name-error" className="text-sm text-destructive">
                            {errors.adminLastName.message}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-sm font-medium text-gray-700">
                        {t("onboarding.adminEmailLabel")}
                        <span className="text-red-500">*</span>
                      </label>
                      <Input
                        type="email"
                        {...register("adminEmail", {
                          required: t("onboarding.fieldRequired"),
                          pattern: {
                            value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                            message: t("onboarding.emailInvalid"),
                          },
                        })}
                        placeholder={t("onboarding.adminEmailPlaceholder")}
                        className={errors.adminEmail ? "border-destructive focus-visible:ring-destructive" : ""}
                        aria-invalid={!!errors.adminEmail}
                        aria-describedby={errors.adminEmail ? "admin-email-error" : undefined}
                      />
                      {errors.adminEmail && (
                        <p id="admin-email-error" className="text-sm text-destructive">
                          {errors.adminEmail.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label className="block text-sm font-medium text-gray-700">
                        {t("onboarding.adminPasswordLabel")}
                        <span className="text-red-500">*</span>
                      </label>
                      <Input
                        type="password"
                        {...register("adminPassword", {
                          required: t("onboarding.fieldRequired"),
                          minLength: {
                            value: 6,
                            message: t("onboarding.passwordMinLength"),
                          },
                        })}
                        placeholder={t("onboarding.adminPasswordPlaceholder")}
                        className={errors.adminPassword ? "border-destructive focus-visible:ring-destructive" : ""}
                        aria-invalid={!!errors.adminPassword}
                        aria-describedby={errors.adminPassword ? "admin-password-error" : undefined}
                      />
                      {errors.adminPassword && (
                        <p id="admin-password-error" className="text-sm text-destructive">
                          {errors.adminPassword.message}
                        </p>
                      )}
                      <PasswordStrengthIndicator password={adminPassword || ""} />
                    </div>

                    <div className="space-y-1">
                      <label className="block text-sm font-medium text-gray-700">
                        {t("onboarding.confirmPasswordLabel")}
                        <span className="text-red-500">*</span>
                      </label>
                      <Input
                        type="password"
                        {...register("adminConfirmPassword", {
                          required: t("onboarding.fieldRequired"),
                          validate: (value) => value === adminPassword || t("auth.passwordsDoNotMatch"),
                        })}
                        placeholder={t("onboarding.confirmPasswordPlaceholder")}
                        className={errors.adminConfirmPassword ? "border-destructive focus-visible:ring-destructive" : ""}
                        aria-invalid={!!errors.adminConfirmPassword}
                        aria-describedby={errors.adminConfirmPassword ? "admin-confirm-password-error" : undefined}
                      />
                      {errors.adminConfirmPassword && (
                        <p id="admin-confirm-password-error" className="text-sm text-destructive">
                          {errors.adminConfirmPassword.message}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="w-full">
                    <Button
                      type="button"
                      onClick={handleNext}
                      className="w-full bg-primary-600 text-white hover:bg-primary-700"
                    >
                      {t("onboarding.next")}
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </>
              )}

              {step === 2 && (
                <>
                  <div className="space-y-4">
                    <div className="space-y-1">
                      <label className="block text-sm font-medium text-gray-700">
                        {t("onboarding.companyNameLabel")}
                        <span className="text-red-500">*</span>
                      </label>
                      <Input
                        {...register("companyName", {
                          required: t("onboarding.fieldRequired"),
                        })}
                        placeholder={t("onboarding.companyNamePlaceholder")}
                        className={errors.companyName ? "border-destructive focus-visible:ring-destructive" : ""}
                        aria-invalid={!!errors.companyName}
                        aria-describedby={errors.companyName ? "company-name-error" : undefined}
                      />
                      {errors.companyName && (
                        <p id="company-name-error" className="text-sm text-destructive">
                          {errors.companyName.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label className="block text-sm font-medium text-gray-700">
                        {t("onboarding.addressLabel")}
                        <span className="text-red-500">*</span>
                      </label>
                      <Input
                        {...register("address", {
                          required: t("onboarding.fieldRequired"),
                        })}
                        placeholder={t("onboarding.addressPlaceholder")}
                        className={errors.address ? "border-destructive focus-visible:ring-destructive" : ""}
                        aria-invalid={!!errors.address}
                        aria-describedby={errors.address ? "address-error" : undefined}
                      />
                      {errors.address && (
                        <p id="address-error" className="text-sm text-destructive">
                          {errors.address.message}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="block text-sm font-medium text-gray-700">
                          {t("onboarding.zipcodeLabel")}
                          <span className="text-red-500">*</span>
                        </label>
                        <Input
                          {...register("zipcode", {
                            required: t("onboarding.fieldRequired"),
                          })}
                          placeholder={t("onboarding.zipcodePlaceholder")}
                          className={errors.zipcode ? "border-destructive focus-visible:ring-destructive" : ""}
                          aria-invalid={!!errors.zipcode}
                          aria-describedby={errors.zipcode ? "zipcode-error" : undefined}
                        />
                        {errors.zipcode && (
                          <p id="zipcode-error" className="text-sm text-destructive">
                            {errors.zipcode.message}
                          </p>
                        )}
                      </div>
                      <div className="space-y-1">
                        <label className="block text-sm font-medium text-gray-700">
                          {t("onboarding.cityLabel")}
                          <span className="text-red-500">*</span>
                        </label>
                        <Input
                          {...register("city", {
                            required: t("onboarding.fieldRequired"),
                          })}
                          placeholder={t("onboarding.cityPlaceholder")}
                          className={errors.city ? "border-destructive focus-visible:ring-destructive" : ""}
                          aria-invalid={!!errors.city}
                          aria-describedby={errors.city ? "city-error" : undefined}
                        />
                        {errors.city && (
                          <p id="city-error" className="text-sm text-destructive">
                            {errors.city.message}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-sm font-medium text-gray-700">
                        {t("onboarding.countryLabel")}
                        <span className="text-red-500">*</span>
                      </label>
                      <Input
                        {...register("country", {
                          required: t("onboarding.fieldRequired"),
                        })}
                        placeholder={t("onboarding.countryPlaceholder")}
                        className={errors.country ? "border-destructive focus-visible:ring-destructive" : ""}
                        aria-invalid={!!errors.country}
                        aria-describedby={errors.country ? "country-error" : undefined}
                      />
                      {errors.country && (
                        <p id="country-error" className="text-sm text-destructive">
                          {errors.country.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <label className="block text-sm font-medium text-gray-700">
                        {t("onboarding.sirenCompanyIdLabel")}
                        <span className="text-red-500">*</span>
                      </label>
                      <Input
                        {...register("siren", {
                          required: t("onboarding.fieldRequired"),
                        })}
                        placeholder={t("onboarding.sirenPlaceholder")}
                        className={errors.siren ? "border-destructive focus-visible:ring-destructive" : ""}
                        aria-invalid={!!errors.siren}
                        aria-describedby={errors.siren ? "siren-error" : undefined}
                      />
                      {errors.siren && (
                        <p id="siren-error" className="text-sm text-destructive">
                          {errors.siren.message}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1">
                        <label className="block text-sm font-medium text-gray-700">
                          {t("onboarding.teamSizeLabel")}
                        </label>
                        <select
                          {...register("teamSize")}
                          className="w-full cursor-pointer px-3 py-2 border rounded-md bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary-600 focus:border-transparent"
                        >
                          <option value="">
                            {t("onboarding.selectPlaceholder")}
                          </option>
                          <option value="1">1</option>
                          <option value="1-5">1-5</option>
                          <option value="5-20">5-20</option>
                          <option value="20-50">20-50</option>
                          <option value="50+">50+</option>
                        </select>
                      </div>
                      <div className="space-y-1">
                        <label className="block text-sm font-medium text-gray-700">
                          {t("onboarding.sectorLabel")}
                        </label>
                        <select
                          {...register("sector", {
                            onChange: () => {
                              if (sector !== "other") {
                                trigger("sectorOther");
                              }
                            },
                          })}
                          className="w-full cursor-pointer px-3 py-2 border rounded-md bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary-600 focus:border-transparent"
                        >
                          <option value="">
                            {t("onboarding.selectPlaceholder")}
                          </option>
                          <option value="real_estate">
                            {t("onboarding.sectorRealEstate")}
                          </option>
                          <option value="architecture">
                            {t("onboarding.sectorArchitecture")}
                          </option>
                          <option value="notary">
                            {t("onboarding.sectorNotary")}
                          </option>
                          <option value="lawyer">
                            {t("onboarding.sectorLawyer")}
                          </option>
                          <option value="other">
                            {t("onboarding.sectorOther")}
                          </option>
                        </select>
                        {sector === "other" && (
                          <div className="mt-2">
                            <Input
                              {...register("sectorOther", {
                                validate: (value) => {
                                  if (sector === "other" && !value?.trim()) {
                                    return t("onboarding.fieldRequired");
                                  }
                                  return true;
                                },
                              })}
                              placeholder={t("onboarding.sectorOtherPlaceholder")}
                              className={errors.sectorOther ? "border-destructive focus-visible:ring-destructive" : ""}
                              aria-invalid={!!errors.sectorOther}
                              aria-describedby={errors.sectorOther ? "sector-other-error" : undefined}
                            />
                            {errors.sectorOther && (
                              <p id="sector-other-error" className="text-sm text-destructive mt-1">
                                {errors.sectorOther.message}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-4 w-full">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setStep(1)}
                      className="flex-1"
                    >
                      <ChevronLeft className="h-4 w-4" />
                      {t("onboarding.back")}
                    </Button>
                    <Button
                      type="submit"
                      disabled={isSubmitting}
                      className="flex-1 bg-primary-600 text-white hover:bg-primary-700"
                    >
                      {isSubmitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <UserPlus className="h-4 w-4" />
                      )}
                      {isSubmitting ? t("onboarding.submitting") : t("onboarding.submit")}
                    </Button>
                  </div>
                </>
              )}
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
