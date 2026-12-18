"use client";

import React, { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { Badge } from "@/components/ui/badge";
import { Plus, Edit, Trash2, Loader2, Globe, User } from "lucide-react";
import { createSPASassClientAuthenticated as createSPASassClient } from "@/lib/supabase/client";
import type { RequiredDocumentSlot } from "@/lib/types";
import { useTranslation } from "react-i18next";

type RequiredDocumentSlotsManagerProps = {
  applicationTypeId: string;
  onError: (error: string) => void;
  onSuccess: (message: string) => void;
};

export default function RequiredDocumentSlotsManager({
  applicationTypeId,
  onError,
  onSuccess,
}: RequiredDocumentSlotsManagerProps) {
  const { t } = useTranslation();
  const [slots, setSlots] = useState<RequiredDocumentSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<RequiredDocumentSlot | null>(null);
  const [documentType, setDocumentType] = useState("");
  const [isGlobal, setIsGlobal] = useState(true);
  const [participantType, setParticipantType] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [slotToDelete, setSlotToDelete] = useState<RequiredDocumentSlot | null>(null);

  const participantTypeOptions = [
    { value: "notary", label: t("app.notary") },
    { value: "real_estate_agent", label: t("app.realEstateAgent") },
    { value: "architect", label: t("app.architect") },
    { value: "customer", label: t("app.customer") },
    { value: "other", label: t("app.other") },
  ];

  const getParticipantTypeLabel = (value: string | null): string => {
    if (!value) return "";
    const option = participantTypeOptions.find((opt) => opt.value === value);
    return option ? option.label : value;
  };

  useEffect(() => {
    void loadSlots();
  }, [applicationTypeId]);

  const loadSlots = async () => {
    try {
      setLoading(true);
      const supabase = await createSPASassClient();
      const { data, error } = await supabase.getRequiredDocumentSlotsByApplicationType(applicationTypeId);
      if (error) throw error;
      setSlots(data || []);
    } catch (err) {
      console.error("Failed to load required document slots", err);
      onError(
        err instanceof Error ? err.message : t("app.failedToLoadRequiredDocumentSlots")
      );
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDialog = (slot?: RequiredDocumentSlot) => {
    if (slot) {
      setEditingSlot(slot);
      setDocumentType(slot.document_type);
      setIsGlobal(slot.is_global);
      setParticipantType(slot.participant_type || "");
    } else {
      setEditingSlot(null);
      setDocumentType("");
      setIsGlobal(true);
      setParticipantType("");
    }
    setDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setDialogOpen(false);
    setEditingSlot(null);
    setDocumentType("");
    setIsGlobal(true);
    setParticipantType("");
  };

  const handleSave = async () => {
    if (!documentType.trim()) {
      onError(t("app.documentTypeIsRequired"));
      return;
    }

    if (!isGlobal && !participantType.trim()) {
      onError(t("app.participantTypeIsRequired"));
      return;
    }

    try {
      setSaving(true);
      onError("");
      onSuccess("");

      const supabase = await createSPASassClient();

      if (editingSlot) {
        const { error } = await supabase.updateRequiredDocumentSlot(editingSlot.id, {
          document_type: documentType.trim(),
          is_global: isGlobal,
          participant_type: isGlobal ? null : participantType.trim(),
        });
        if (error) throw error;
        onSuccess(t("app.requiredDocumentSlotUpdated"));
      } else {
        const { error } = await supabase.createRequiredDocumentSlot({
          application_type_id: applicationTypeId,
          document_type: documentType.trim(),
          is_global: isGlobal,
          participant_type: isGlobal ? null : participantType.trim(),
        });
        if (error) throw error;
        onSuccess(t("app.requiredDocumentSlotCreated"));
      }

      handleCloseDialog();
      await loadSlots();
    } catch (err) {
      console.error("Failed to save required document slot", err);
      onError(
        err instanceof Error ? err.message : t("app.failedToSaveRequiredDocumentSlot")
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!slotToDelete) return;

    try {
      setDeleting(true);
      onError("");
      onSuccess("");

      const supabase = await createSPASassClient();
      const { error } = await supabase.deleteRequiredDocumentSlot(slotToDelete.id);
      if (error) throw error;

      onSuccess(t("app.requiredDocumentSlotDeleted"));
      setDeleteDialogOpen(false);
      setSlotToDelete(null);
      await loadSlots();
    } catch (err) {
      console.error("Failed to delete required document slot", err);
      onError(
        err instanceof Error ? err.message : t("app.failedToDeleteRequiredDocumentSlot")
      );
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-10">
        <Loader2 className="h-6 w-6 animate-spin text-primary-600" />
      </div>
    );
  }

  return (
    <>
      <Card>
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-1">
            <CardTitle>{t("app.requiredDocumentSlots")}</CardTitle>
            <CardDescription>
              {t("app.configureRequiredDocumentSlotsDescription")}
            </CardDescription>
          </div>
          <Button onClick={() => handleOpenDialog()}>
            <Plus className="h-4 w-4 mr-2" />
            {t("app.addSlot")}
          </Button>
        </CardHeader>
        <CardContent>
          {slots.length === 0 ? (
            <div className="text-sm text-muted-foreground text-center py-8">
              {t("app.noRequiredDocumentSlotsConfigured")}
            </div>
          ) : (
            <div className="space-y-2">
              {slots.map((slot) => (
                <div
                  key={slot.id}
                  className="flex items-center justify-between p-4 border rounded-lg"
                >
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-medium">{slot.document_type}</span>
                      {slot.is_global ? (
                        <Badge variant="outline" className="text-xs">
                          <Globe className="h-3 w-3 mr-1" />
                          {t("app.global")}
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="text-xs">
                          <User className="h-3 w-3 mr-1" />
                          {getParticipantTypeLabel(slot.participant_type)}
                        </Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleOpenDialog(slot)}
                      title={t("app.edit")}
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        setSlotToDelete(slot);
                        setDeleteDialogOpen(true);
                      }}
                      title={t("app.delete")}
                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingSlot ? t("app.editSlot") : t("app.addSlot")}
            </DialogTitle>
            <DialogDescription>
              {t("app.configureRequiredDocumentSlotDescription")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label htmlFor="document-type" className="text-sm font-medium">
                {t("app.documentType")} <span className="text-red-500">*</span>
              </label>
              <Input
                id="document-type"
                value={documentType}
                onChange={(e) => setDocumentType(e.target.value)}
                placeholder={t("app.enterDocumentType")}
                disabled={saving}
              />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={isGlobal}
                  onChange={(e) => {
                    setIsGlobal(e.target.checked);
                    if (e.target.checked) {
                      setParticipantType("");
                    }
                  }}
                  disabled={saving}
                  className="rounded"
                />
                {t("app.globalDocument")}
              </label>
              <p className="text-xs text-muted-foreground">
                {t("app.globalDocumentDescription")}
              </p>
            </div>
            {!isGlobal && (
              <div className="space-y-2">
                <label htmlFor="participant-type" className="text-sm font-medium">
                  {t("app.participantType")} <span className="text-red-500">*</span>
                </label>
                <select
                  id="participant-type"
                  value={participantType}
                  onChange={(e) => setParticipantType(e.target.value)}
                  disabled={saving}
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
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={handleCloseDialog} disabled={saving}>
              {t("app.cancel")}
            </Button>
            <Button onClick={() => void handleSave()} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {t("app.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent
          onKeyDown={(e) => {
            if (e.key === "Enter" && !deleting && slotToDelete) {
              e.preventDefault();
              void handleDelete();
            }
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t("app.deleteSlot")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("app.deleteSlotConfirm", {
                type: slotToDelete?.document_type || "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>{t("app.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDelete()}
              className="bg-red-600 hover:bg-red-700"
              disabled={deleting}
            >
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("app.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
