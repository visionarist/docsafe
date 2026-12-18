"use client";

import React, { useState, useEffect } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useGlobal, ROLES } from "@/lib/context/GlobalContext";
import { createSPASassClientAuthenticated as createSPASassClient } from "@/lib/supabase/client";
import {
  Users,
  AlertCircle,
  Trash2,
  UserPlus,
  Edit,
  Loader2,
  FileDown,
  Upload,
  CheckCircle,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { parseContactsImportFile } from "@/lib/contacts/parseContactsImportFile";

type Contact = {
  id: string;
  email: string;
  firstname: string | null;
  lastname: string | null;
  phone: string | null;
  created_at: string | null;
};

type OrganizationContact = {
  id: string;
  organization_id: string;
  contact_id: string;
  created_at: string | null;
  contact: Contact;
};

export default function ContactsPage() {
  const { user, loading: globalLoading } = useGlobal();
  const { t } = useTranslation();
  const [contacts, setContacts] = useState<OrganizationContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>("");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [formData, setFormData] = useState({
    email: "",
    firstname: "",
    lastname: "",
    phone: "",
  });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<{
    processed: number;
    failed: number;
    errors: { index: number; message: string }[];
  } | null>(null);

  useEffect(() => {
    if (user?.organization_id) {
      loadContacts();
    } else if (!globalLoading && user && !user.organization_id) {
      setError(t("app.youAreNotAssociatedWithAnOrganization"));
      setLoading(false);
    }
  }, [user?.organization_id, globalLoading]);

  const loadContacts = async () => {
    if (!user?.organization_id) return;

    try {
      setLoading(true);
      setError("");

      const supabase = await createSPASassClient();
      const { data, error: contactsError } =
        await supabase.getOrganizationContacts(user.organization_id);

      if (contactsError) {
        throw new Error(contactsError.message || t("app.failedToLoadContacts"));
      }

      const typedContacts = (data || []) as OrganizationContact[];
      setContacts(typedContacts);
    } catch (err: Error | unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(t("app.failedToLoadContacts"));
      }
      console.error("Error loading contacts:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleAddContact = async () => {
    if (!user?.organization_id || !formData.email.trim()) return;

    try {
      setSaving(true);
      setError("");

      const response = await fetch("/api/contacts/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: formData.email.trim(),
          firstname: formData.firstname.trim() || null,
          lastname: formData.lastname.trim() || null,
          phone: formData.phone.trim() || null,
          organizationId: user.organization_id,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || t("app.failedToCreateContact"));
      }

      setFormData({ email: "", firstname: "", lastname: "", phone: "" });
      setIsAddDialogOpen(false);
      await loadContacts();
    } catch (err: Error | unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(t("app.failedToCreateContact"));
      }
      console.error("Error creating contact:", err);
    } finally {
      setSaving(false);
    }
  };

  const handleEditContact = async () => {
    if (!selectedContact) return;

    try {
      setSaving(true);
      setError("");

      const supabase = await createSPASassClient();
      const { data, error: updateError } = await supabase.updateContact(
        selectedContact.id,
        {
          email: formData.email.trim(),
          firstname: formData.firstname.trim() || null,
          lastname: formData.lastname.trim() || null,
          phone: formData.phone.trim() || null,
        }
      );

      if (updateError || !data) {
        throw new Error(updateError?.message || t("app.failedToUpdateContact"));
      }

      setSelectedContact(null);
      setFormData({ email: "", firstname: "", lastname: "", phone: "" });
      setIsEditDialogOpen(false);
      await loadContacts();
    } catch (err: Error | unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(t("app.failedToUpdateContact"));
      }
      console.error("Error updating contact:", err);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteContact = async () => {
    if (!selectedContact || !user?.organization_id) return;

    try {
      setDeleting(true);
      setError("");

      const supabase = await createSPASassClient();
      const { error: deleteError } = await supabase.deleteContact(
        selectedContact.id,
        user.organization_id
      );

      if (deleteError) {
        throw new Error(deleteError.message || t("app.failedToDeleteContact"));
      }

      setSelectedContact(null);
      setIsDeleteDialogOpen(false);
      await loadContacts();
    } catch (err: Error | unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(t("app.failedToDeleteContact"));
      }
      console.error("Error deleting contact:", err);
    } finally {
      setDeleting(false);
    }
  };

  const openEditDialog = (contact: Contact) => {
    setSelectedContact(contact);
    setFormData({
      email: contact.email,
      firstname: contact.firstname || "",
      lastname: contact.lastname || "",
      phone: contact.phone || "",
    });
    setIsEditDialogOpen(true);
  };

  const openDeleteDialog = (contact: Contact) => {
    setSelectedContact(contact);
    setIsDeleteDialogOpen(true);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user?.organization_id) return;

    setImporting(true);
    setError("");
    setImportSummary(null);

    try {
      const buffer = await file.arrayBuffer();
      const { rows, parseError } = parseContactsImportFile(buffer);
      if (parseError) {
        throw new Error(parseError);
      }
      const toSend = rows.filter((r) => r.email.trim().length > 0);
      if (toSend.length === 0) {
        setError(t("app.importNoValidRows"));
        return;
      }

      const response = await fetch("/api/contacts/import", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          organizationId: user.organization_id,
          rows: toSend.map((r) => ({
            email: r.email.trim(),
            firstname: r.firstname,
            lastname: r.lastname,
            phone: r.phone,
          })),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || t("app.importContactsFailed"));
      }

      setImportSummary({
        processed: data.processed,
        failed: data.failed,
        errors: data.errors || [],
      });
      await loadContacts();
    } catch (err: Error | unknown) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(t("app.importContactsFailed"));
      }
      console.error("Error importing contacts:", err);
    } finally {
      setImporting(false);
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "N/A";
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    } catch {
      return dateString;
    }
  };

  const formatName = (firstname: string | null, lastname: string | null) => {
    const parts = [firstname, lastname].filter(Boolean);
    return parts.length > 0 ? parts.join(" ") : "-";
  };

  const canAccess = user?.role === ROLES.ADMIN || user?.role === ROLES.ADVISOR;

  if (globalLoading || loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex items-center gap-2">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
        </div>
      </div>
    );
  }

  if (!globalLoading && user && !canAccess) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>
          <strong>{t("app.accessDenied")}</strong>
          <br />
          {t("app.youDoNotHavePermissionToViewContacts")}
          <br />
          <span className="text-xs mt-2 block">
            {t("app.yourCurrentRole")}:{" "}
            <strong>{user.role || t("app.notAssigned")}</strong>
          </span>
        </AlertDescription>
      </Alert>
    );
  }

  if (error && contacts.length === 0) {
    return (
      <Card>
        <CardContent className="pt-6">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <AlertDialog
        open={isDeleteDialogOpen}
        onOpenChange={(open) => {
          setIsDeleteDialogOpen(open);
          if (!open) {
            setSelectedContact(null);
          }
        }}
      >
        <AlertDialogContent
          onKeyDown={(e) => {
            if (e.key === "Enter" && !deleting) {
              e.preventDefault();
              void handleDeleteContact();
            }
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t("app.deleteContact")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("app.areYouSureYouWantToDeleteContact")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setIsDeleteDialogOpen(false);
                setSelectedContact(null);
              }}
              disabled={!!deleting}
            >
              {t("app.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDeleteContact}
              disabled={!!deleting}
            >
              {deleting ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
                </>
              ) : (
                t("app.delete")
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("app.createContact")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-2">
              <label htmlFor="email" className="text-sm font-medium">
                {t("app.emailAddress")} *
              </label>
              <Input
                id="email"
                type="email"
                placeholder={t("app.enterEmail")}
                value={formData.email}
                onChange={(e) =>
                  setFormData({ ...formData, email: e.target.value })
                }
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="firstname" className="text-sm font-medium">
                {t("app.firstName")}
              </label>
              <Input
                id="firstname"
                type="text"
                placeholder={t("app.enterFirstName")}
                value={formData.firstname}
                onChange={(e) =>
                  setFormData({ ...formData, firstname: e.target.value })
                }
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="lastname" className="text-sm font-medium">
                {t("app.lastName")}
              </label>
              <Input
                id="lastname"
                type="text"
                placeholder={t("app.enterLastName")}
                value={formData.lastname}
                onChange={(e) =>
                  setFormData({ ...formData, lastname: e.target.value })
                }
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="phone" className="text-sm font-medium">
                {t("app.phone")}
              </label>
              <Input
                id="phone"
                type="tel"
                placeholder={t("app.enterPhone")}
                value={formData.phone}
                onChange={(e) =>
                  setFormData({ ...formData, phone: e.target.value })
                }
                disabled={saving}
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setIsAddDialogOpen(false);
                setFormData({ email: "", firstname: "", lastname: "", phone: "" });
                setError("");
              }}
              disabled={saving}
            >
              {t("app.cancel")}
            </Button>
            <Button onClick={handleAddContact} disabled={saving || !formData.email.trim()}>
              {saving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                t("app.create")
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("app.editContact")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {error && (
              <Alert variant="destructive">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="space-y-2">
              <label htmlFor="edit-email" className="text-sm font-medium">
                {t("app.emailAddress")} *
              </label>
              <Input
                id="edit-email"
                type="email"
                placeholder={t("app.enterEmail")}
                value={formData.email}
                onChange={(e) =>
                  setFormData({ ...formData, email: e.target.value })
                }
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="edit-firstname" className="text-sm font-medium">
                {t("app.firstName")}
              </label>
              <Input
                id="edit-firstname"
                type="text"
                placeholder={t("app.enterFirstName")}
                value={formData.firstname}
                onChange={(e) =>
                  setFormData({ ...formData, firstname: e.target.value })
                }
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="edit-lastname" className="text-sm font-medium">
                {t("app.lastName")}
              </label>
              <Input
                id="edit-lastname"
                type="text"
                placeholder={t("app.enterLastName")}
                value={formData.lastname}
                onChange={(e) =>
                  setFormData({ ...formData, lastname: e.target.value })
                }
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="edit-phone" className="text-sm font-medium">
                {t("app.phone")}
              </label>
              <Input
                id="edit-phone"
                type="tel"
                placeholder={t("app.enterPhone")}
                value={formData.phone}
                onChange={(e) =>
                  setFormData({ ...formData, phone: e.target.value })
                }
                disabled={saving}
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setIsEditDialogOpen(false);
                setSelectedContact(null);
                setFormData({ email: "", firstname: "", lastname: "", phone: "" });
                setError("");
              }}
              disabled={saving}
            >
              {t("app.cancel")}
            </Button>
            <Button onClick={handleEditContact} disabled={saving || !formData.email.trim()}>
              {saving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                t("app.save")
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 mb-2">
                  <Users className="h-5 w-5" />
                  {t("app.contactsManagement")}
                </CardTitle>
                <CardDescription>
                  {t("app.viewAllContactsInYourOrganization")}
                </CardDescription>
              </div>
              {canAccess && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" asChild className="flex items-center gap-2">
                    <a href="/contacts-import-template.xlsx" download>
                      <FileDown className="h-4 w-4" />
                      {t("app.downloadImportTemplate")}
                    </a>
                  </Button>
                  <label className="flex items-center gap-2 rounded-md border border-input bg-background px-4 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground cursor-pointer transition-colors disabled:pointer-events-none disabled:opacity-50">
                    {importing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {t("app.importingContacts")}
                      </>
                    ) : (
                      <>
                        <Upload className="h-4 w-4" />
                        {t("app.importContacts")}
                      </>
                    )}
                    <input
                      type="file"
                      accept=".csv,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                      className="hidden"
                      disabled={importing}
                      onChange={handleImportFile}
                    />
                  </label>
                  <Button
                    onClick={() => {
                      setIsAddDialogOpen(true);
                      setFormData({ email: "", firstname: "", lastname: "", phone: "" });
                      setError("");
                    }}
                    className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white"
                  >
                    <UserPlus className="h-4 w-4" />
                    {t("app.addContact")}
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {error && (
              <Alert variant="destructive" className="mb-4">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}

            {importSummary && (
              <Alert
                variant={importSummary.failed > 0 ? "destructive" : "default"}
                className="mb-4"
              >
                {importSummary.failed === 0 ? (
                  <CheckCircle className="h-4 w-4" />
                ) : (
                  <AlertCircle className="h-4 w-4" />
                )}
                <AlertDescription>
                  {importSummary.failed === 0
                    ? t("app.contactsImportedSuccessfully", {
                        count: importSummary.processed,
                      })
                    : t("app.contactsImportPartialSuccess", {
                        processed: importSummary.processed,
                        failed: importSummary.failed,
                      })}
                  {importSummary.errors.length > 0 && (
                    <div className="mt-2 text-sm">
                      <p className="font-medium mb-1">
                        {t("app.contactsImportRowErrors")}
                      </p>
                      <ul className="list-disc pl-5 space-y-0.5">
                        {importSummary.errors.slice(0, 20).map((err) => (
                          <li key={err.index}>
                            {t("app.importRowLabel")} {err.index}: {err.message}
                          </li>
                        ))}
                        {importSummary.errors.length > 20 && <li>…</li>}
                      </ul>
                    </div>
                  )}
                </AlertDescription>
              </Alert>
            )}

            {contacts.length === 0 ? (
              <div className="text-center py-12">
                <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-500 text-sm">
                  {t("app.noContactsFoundInThisOrganization")}
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-gray-200 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="bg-gray-50 border-b border-gray-200">
                        <th className="text-left py-4 px-6 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          {t("app.emailAddress")}
                        </th>
                        <th className="text-left py-4 px-6 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          {t("app.fullName")}
                        </th>
                        <th className="text-left py-4 px-6 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          {t("app.phone")}
                        </th>
                        <th className="text-left py-4 px-6 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                          {t("app.dateAdded")}
                        </th>
                        {canAccess && (
                          <th className="text-left py-4 px-6 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                            {t("app.actions")}
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {contacts.map((orgContact, index) => {
                        const contact = orgContact.contact;
                        return (
                          <tr
                            key={orgContact.id}
                            className={`transition-colors ${
                              index % 2 === 0 ? "bg-white" : "bg-gray-50/50"
                            } hover:bg-primary-50/50`}
                          >
                            <td className="py-4 px-6 whitespace-nowrap">
                              <div className="text-sm font-medium text-gray-900">
                                {contact.email}
                              </div>
                            </td>
                            <td className="py-4 px-6 whitespace-nowrap">
                              <div className="text-sm text-gray-900">
                                {formatName(contact.firstname, contact.lastname)}
                              </div>
                            </td>
                            <td className="py-4 px-6 whitespace-nowrap">
                              <div className="text-sm text-gray-600">
                                {contact.phone || "-"}
                              </div>
                            </td>
                            <td className="py-4 px-6 whitespace-nowrap">
                              <div className="text-sm text-gray-600">
                                {formatDate(orgContact.created_at)}
                              </div>
                            </td>
                            {canAccess && (
                              <td className="py-4 px-6 whitespace-nowrap">
                                <div className="flex items-center gap-3">
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => openEditDialog(contact)}
                                    className="h-8 w-8 p-0"
                                    title={t("app.editContact")}
                                  >
                                    <Edit className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => openDeleteDialog(contact)}
                                    disabled={deleting}
                                    className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                                    title={t("app.deleteContact")}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}

