"use client";

import React, { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { AlertCircle, Loader2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useGlobal } from "@/lib/context/GlobalContext";
import { createSPASassClientAuthenticated as createSPASassClient } from "@/lib/supabase/client";

type InviteRole = "advisor" | "customer";

type Contact = {
  id: string;
  email: string;
  firstname: string | null;
  lastname: string | null;
  phone: string | null;
};

type InviteDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: InviteRole;
  email: string;
  onEmailChange: (value: string) => void;
  loading: boolean;
  error: string;
  onSubmit: () => void;
  participantType?: string | null;
  onParticipantTypeChange?: (value: string) => void;
  contactId?: string | null;
  onContactIdChange?: (value: string | null) => void;
  requireParticipantType?: boolean;
  firstname?: string;
  onFirstnameChange?: (value: string) => void;
  lastname?: string;
  onLastnameChange?: (value: string) => void;
  phone?: string;
  onPhoneChange?: (value: string) => void;
};

function getTitle(role: InviteRole) {
  if (role === "advisor") {
    return "inviteAdvisor";
  }
  if (role === "customer") {
    return "inviteParticipant";
  }
  return "inviteUser";
}

export function InviteDialog({
  open,
  onOpenChange,
  role,
  email,
  onEmailChange,
  loading,
  error,
  onSubmit,
  participantType,
  onParticipantTypeChange,
  contactId,
  onContactIdChange,
  requireParticipantType = false,
  firstname,
  onFirstnameChange,
  lastname,
  onLastnameChange,
  phone,
  onPhoneChange,
}: InviteDialogProps) {
  const { t } = useTranslation();
  const { user } = useGlobal();
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);

  useEffect(() => {
    if (open && role === "customer" && user?.organization_id) {
      loadContacts();
    }
  }, [open, role, user?.organization_id]);

  const loadContacts = async () => {
    if (!user?.organization_id) return;

    try {
      setLoadingContacts(true);
      const supabase = await createSPASassClient();
      const { data, error: contactsError } =
        await supabase.getOrganizationContacts(user.organization_id);

      if (contactsError) {
        console.error("Error loading contacts:", contactsError);
        return;
      }

      setContacts(data.map((oc) => oc.contact) as Contact[]);
    } catch (err) {
      console.error("Error loading contacts:", err);
    } finally {
      setLoadingContacts(false);
    }
  };

  const handleContactSelect = (selectedContactId: string) => {
    if (onContactIdChange) {
      onContactIdChange(selectedContactId);
    }
    const selectedContact = contacts.find((c) => c.id === selectedContactId);
    if (selectedContact && onEmailChange) {
      onEmailChange(selectedContact.email);
    }
  };

  const contactSuggestions =
    role === "customer" &&
    contacts.length > 0 &&
    email.trim().length >= 1 &&
    !contactId
      ? contacts
          .filter((c) =>
            c.email.toLowerCase().startsWith(email.trim().toLowerCase())
          )
          .slice(0, 20)
      : [];

  const participantTypeOptions = [
    { value: "notary", label: t("app.notary") },
    { value: "real_estate_agent", label: t("app.realEstateAgent") },
    { value: "architect", label: t("app.architect") },
    { value: "customer", label: t("app.customer") },
    { value: "other", label: t("app.other") },
  ];

  const canSubmit =
    !loading &&
    email.trim() &&
    (!requireParticipantType || participantType);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t(`app.${getTitle(role)}`)}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {role === "customer" && requireParticipantType && (
            <div className="space-y-2">
              <label htmlFor="participant-type" className="text-sm font-medium">
                {t("app.participantType")} <span className="text-red-500">*</span>
              </label>
              <select
                id="participant-type"
                value={participantType || ""}
                onChange={(e) =>
                  onParticipantTypeChange && onParticipantTypeChange(e.target.value)
                }
                disabled={loading}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <option value="">{t("app.selectParticipantType")}</option>
                {participantTypeOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {role === "customer" && loadingContacts && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              {t("app.loading")}
            </div>
          )}

          <div className="space-y-2">
            <label htmlFor="invite-email" className="text-sm font-medium">
              {t("app.emailAddress")} <span className="text-red-500">*</span>
            </label>
            <Input
              id="invite-email"
              type="email"
              placeholder="user@example.com"
              value={email}
              onChange={(e) => {
                const value = e.target.value;
                if (role === "customer" && onContactIdChange && contactId) {
                  onContactIdChange(null);
                }
                onEmailChange(value);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && canSubmit) {
                  e.preventDefault();
                  onSubmit();
                }
              }}
              disabled={loading}
            />
            {contactSuggestions.length > 0 && (
              <div className="rounded-md border border-input bg-background">
                {contactSuggestions.map((contact) => {
                  const displayName =
                    contact.firstname || contact.lastname
                      ? `${contact.firstname || ""} ${
                          contact.lastname || ""
                        }`.trim()
                      : contact.email;
                  return (
                    <button
                      key={contact.id}
                      type="button"
                      onClick={() => handleContactSelect(contact.id)}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-muted"
                    >
                      {displayName} ({contact.email})
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {role === "customer" && !contactId && onFirstnameChange && onLastnameChange && (
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label htmlFor="invite-firstname" className="text-sm font-medium">
                  {t("app.firstName")}
                </label>
                <Input
                  id="invite-firstname"
                  value={firstname || ""}
                  onChange={(e) => onFirstnameChange(e.target.value)}
                  placeholder={t("app.enterFirstName")}
                  disabled={loading}
                />
              </div>
              <div className="space-y-2">
                <label htmlFor="invite-lastname" className="text-sm font-medium">
                  {t("app.lastName")}
                </label>
                <Input
                  id="invite-lastname"
                  value={lastname || ""}
                  onChange={(e) => onLastnameChange(e.target.value)}
                  placeholder={t("app.enterLastName")}
                  disabled={loading}
                />
              </div>
            </div>
          )}

          {role === "customer" && !contactId && onPhoneChange && (
            <div className="space-y-2">
              <label htmlFor="invite-phone" className="text-sm font-medium">
                {t("app.phone")}
              </label>
              <Input
                id="invite-phone"
                type="tel"
                value={phone || ""}
                onChange={(e) => onPhoneChange(e.target.value)}
                placeholder={t("app.enterPhone")}
                disabled={loading}
              />
            </div>
          )}
        </div>
        <div className="flex items-center justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            {t("app.cancel")}
          </Button>
          <Button
            onClick={() => onSubmit()}
            disabled={!canSubmit}
          >
            {loading ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              t("app.sendInvitation")
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
