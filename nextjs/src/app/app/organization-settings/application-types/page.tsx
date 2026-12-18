"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { useGlobal } from "@/lib/context/GlobalContext";
import { createSPASassClientAuthenticated as createSPASassClient } from "@/lib/supabase/client";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Loader2, Plus, FileText, Trash2, Settings, Edit } from "lucide-react";
import { Database } from "@/lib/types";
import RequiredDocumentSlotsManager from "@/components/RequiredDocumentSlotsManager";

type ApplicationType = Database["public"]["Tables"]["application_types"]["Row"];

export default function OrganizationApplicationTypesPage() {
  const { user, loading: globalLoading } = useGlobal();
  const { t } = useTranslation();
  const [applicationTypes, setApplicationTypes] = useState<ApplicationType[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [typePendingDeletion, setTypePendingDeletion] =
    useState<ApplicationType | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [selectedTypeForSlots, setSelectedTypeForSlots] =
    useState<ApplicationType | null>(null);
  const [editingType, setEditingType] = useState<ApplicationType | null>(null);

  const [category, setCategory] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (user?.organization_id) {
      loadApplicationTypes();
    } else if (!globalLoading && user && !user.organization_id) {
      toast.error(t("app.youAreNotAssociatedWithAnOrganization"));
      setLoading(false);
    }
  }, [user?.organization_id, globalLoading]);

  const loadApplicationTypes = async () => {
    if (!user?.organization_id) return;

    try {
      setLoading(true);

      const supabase = await createSPASassClient();
      const { data, error: typesError } = await supabase.getApplicationTypes(
        user.organization_id,
      );

      if (typesError) {
        throw new Error(
          typesError.message || t("app.failedToLoadApplicationTypes"),
        );
      }

      setApplicationTypes(data || []);
    } catch (err: Error | unknown) {
      toast.error(
        err instanceof Error ? err.message : t("app.failedToLoadApplicationTypes")
      );
      console.error("Error loading application types:", err);
    } finally {
      setLoading(false);
    }
  };

  const groupedTypes = useMemo(() => {
    const groups: Record<string, ApplicationType[]> = {};
    applicationTypes.forEach((type) => {
      if (!groups[type.category]) {
        groups[type.category] = [];
      }
      groups[type.category].push(type);
    });
    Object.keys(groups).forEach((key) => {
      groups[key].sort((a, b) => a.name.localeCompare(b.name));
    });
    return groups;
  }, [applicationTypes]);

  const resetForm = () => {
    setCategory("");
    setName("");
    setDescription("");
  };

  const openAddDialog = () => {
    setEditingType(null);
    resetForm();
    setDialogOpen(true);
  };

  const openEditDialog = (type: ApplicationType) => {
    setEditingType(type);
    setCategory(type.category);
    setName(type.name);
    setDescription(type.description ?? "");
    setDialogOpen(true);
  };

  const handleCreateType = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user?.organization_id) {
      toast.error(t("app.youAreNotAssociatedWithAnOrganization"));
      return;
    }

    if (!category.trim() || !name.trim()) {
      toast.error(t("app.applicationTypeNameAndCategoryRequired"));
      return;
    }

    try {
      setSaving(true);

      const supabase = await createSPASassClient();
      if (editingType) {
        const { data, error: updateError } = await supabase.updateApplicationType(
          editingType.id,
          {
            category: category.trim(),
            name: name.trim(),
            description: description.trim() || null,
          },
        );
        if (updateError) {
          throw new Error(
            updateError.message || t("app.failedToUpdateApplicationType"),
          );
        }
        if (data) {
          setApplicationTypes((prev) =>
            prev.map((t) => (t.id === editingType.id ? data : t)),
          );
          resetForm();
          setDialogOpen(false);
          setEditingType(null);
          toast.success(t("app.applicationTypeUpdatedSuccessfully"));
        }
      } else {
        const { data, error: createError } = await supabase.createApplicationType(
          {
            organization_id: user.organization_id,
            category: category.trim(),
            name: name.trim(),
            description: description.trim() || null,
          },
        );

        if (createError) {
          throw new Error(
            createError.message || t("app.failedToCreateApplicationType"),
          );
        }

        if (data) {
          setApplicationTypes((prev) => [...prev, data]);
          resetForm();
          setDialogOpen(false);
          toast.success(t("app.applicationTypeCreatedSuccessfully"));
        }
      }
    } catch (err: Error | unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : editingType
            ? t("app.failedToUpdateApplicationType")
            : t("app.failedToCreateApplicationType")
      );
      console.error("Error creating application type:", err);
    } finally {
      setSaving(false);
    }
  };

  const requestDeleteType = (type: ApplicationType) => {
    setTypePendingDeletion(type);
    setDeleteDialogOpen(true);
  };

  const handleDeleteType = async () => {
    if (!typePendingDeletion) {
      setDeleteDialogOpen(false);
      setTypePendingDeletion(null);
      return;
    }

    try {
      setDeleting(true);
      const supabase = await createSPASassClient();
      const { error: deleteError } = await supabase.deleteApplicationType(
        typePendingDeletion.id,
      );

      if (deleteError) {
        throw new Error(
          deleteError.message || t("app.failedToDeleteApplicationType"),
        );
      }

      setApplicationTypes((prev) =>
        prev.filter((t) => t.id !== typePendingDeletion.id),
      );
      setDeleteDialogOpen(false);
      setTypePendingDeletion(null);
      toast.success(t("app.applicationTypeDeletedSuccessfully"));
    } catch (err: Error | unknown) {
      toast.error(
        err instanceof Error
          ? err.message
          : t("app.failedToDeleteApplicationType")
      );
      console.error("Error deleting application type:", err);
    } finally {
      setDeleting(false);
    }
  };

  if (globalLoading) {
    return (
      <div className="flex items-center justify-center min-h-[200px]">
        <Loader2 className="h-6 w-6 animate-spin text-primary-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 mb-2">
              <FileText className="h-5 w-5" />
              {t("app.applicationTypes")}
            </CardTitle>
            <CardDescription>
              {t("app.manageApplicationTypesForYourOrganization")}
            </CardDescription>
          </div>
          <Button onClick={openAddDialog}>
            <Plus className="h-4 w-4 mr-2" />
            {t("app.addApplicationType")}
          </Button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-primary-600" />
            </div>
          ) : applicationTypes.length === 0 ? (
            <div className="text-sm text-muted-foreground">
              {t("app.noApplicationTypesFound")}
            </div>
          ) : (
            <div className="space-y-6">
              {Object.keys(groupedTypes)
                .sort((a, b) => a.localeCompare(b))
                .map((categoryName) => (
                  <div key={categoryName} className="space-y-2">
                    <div className="font-semibold text-sm">{categoryName}</div>
                    <div className="border rounded-md divide-y bg-white">
                      {groupedTypes[categoryName].map((type) => (
                        <div
                          key={type.id}
                          className="flex items-center justify-between px-4 py-3"
                        >
                          <div className="space-y-1">
                            <div className="font-medium text-sm">
                              {type.name}
                            </div>
                            {type.description && (
                              <div className="text-xs text-muted-foreground">
                                {type.description}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              onClick={() => openEditDialog(type)}
                              title={t("app.editApplicationType")}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              onClick={() => setSelectedTypeForSlots(type)}
                              title={t("app.configureRequiredDocuments")}
                            >
                              <Settings className="h-4 w-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              onClick={() => requestDeleteType(type)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) {
            setEditingType(null);
            resetForm();
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingType
                ? t("app.editApplicationType")
                : t("app.addApplicationType")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateType} className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="category" className="text-sm font-medium">
                {t("app.category")} <span className="text-red-500">*</span>
              </label>
              <Input
                id="category"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder={t("app.enterCategory")}
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="name" className="text-sm font-medium">
                {t("app.applicationTypeName")}{" "}
                <span className="text-red-500">*</span>
              </label>
              <Input
                id="name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t("app.enterApplicationTypeName")}
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="description" className="text-sm font-medium">
                {t("app.description")}
              </label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t("app.enterApplicationTypeDescriptionOptional")}
                rows={3}
                disabled={saving}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setDialogOpen(false);
                  resetForm();
                }}
                disabled={saving}
              >
                {t("app.cancel")}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {editingType ? t("app.save") : t("app.create")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleteDialogOpen}
        onOpenChange={(open) => {
          setDeleteDialogOpen(open);
          if (!open) {
            setTypePendingDeletion(null);
          }
        }}
      >
        <AlertDialogContent
          onKeyDown={(e) => {
            if (e.key === "Enter" && !deleting && typePendingDeletion) {
              e.preventDefault();
              void handleDeleteType();
            }
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t("app.deleteApplicationType")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("app.areYouSureYouWantToDeleteApplicationType")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setDeleteDialogOpen(false);
                setTypePendingDeletion(null);
              }}
              disabled={deleting}
            >
              {t("app.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleDeleteType}
              disabled={deleting}
            >
              {deleting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {t("app.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {selectedTypeForSlots && (
        <Dialog open={!!selectedTypeForSlots} onOpenChange={(open) => !open && setSelectedTypeForSlots(null)}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                {t("app.configureRequiredDocumentsFor", { type: selectedTypeForSlots.name })}
              </DialogTitle>
            </DialogHeader>
            <RequiredDocumentSlotsManager
              applicationTypeId={selectedTypeForSlots.id}
              onError={(msg) => {
                if (msg) toast.error(msg);
              }}
              onSuccess={(msg) => {
                if (msg) toast.success(msg);
              }}
            />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
