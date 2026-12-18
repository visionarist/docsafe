"use client";

import React, { useState, useEffect } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Upload, CheckCircle, XCircle, Clock, AlertCircle, Loader2, FileIcon, Lock } from "lucide-react";
import { createSPASassClientAuthenticated as createSPASassClient } from "@/lib/supabase/client";
import type { RequiredDocumentSlot, RequiredDocument, ApplicationFile } from "@/lib/types";
import { fetchAndDecryptFile } from "@/lib/encryption";
import { useTranslation } from "react-i18next";
import { useGlobal, ROLES } from "@/lib/context/GlobalContext";
import FileActions from "@/components/FileActions";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type RequiredDocumentsProps = {
  applicationId: string;
  userId: string;
  onError: (error: string) => void;
  onSuccess: (message: string) => void;
  formatDate: (value: string | null | undefined) => string;
  formatFileSize?: (size: number | undefined) => string;
};

export default function RequiredDocuments({
  applicationId,
  userId,
  onError,
  onSuccess,
  formatDate,
  formatFileSize,
}: RequiredDocumentsProps) {
  const { t } = useTranslation();
  const { user } = useGlobal();
  const [slots, setSlots] = useState<RequiredDocumentSlot[]>([]);
  const [documents, setDocuments] = useState<RequiredDocument[]>([]);
  const [files, setFiles] = useState<ApplicationFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState<string | null>(null);
  const [participantId, setParticipantId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewState, setPreviewState] = useState<{
    file: ApplicationFile | null;
    url: string;
    loading: boolean;
  }>({
    file: null,
    url: "",
    loading: false,
  });
  const isAdmin = user?.role === ROLES.ADMIN;

  const getParticipantTypeLabel = (value: string | null): string => {
    if (!value) return "";
    switch (value) {
      case "notary":
        return t("app.notary");
      case "real_estate_agent":
        return t("app.realEstateAgent");
      case "architect":
        return t("app.architect");
      case "customer":
        return t("app.customer");
      case "other":
        return t("app.other");
      default:
        return value;
    }
  };

  const PREVIEWABLE_MIME_TYPES = new Set([
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/gif",
    "image/webp",
    "text/plain",
  ]);

  const canPreviewFile = (file: ApplicationFile) => {
    const metaType = file.metadata?.type;
    if (typeof metaType === "string" && PREVIEWABLE_MIME_TYPES.has(metaType)) {
      return true;
    }
    const extension = file.file_name.split(".").pop()?.toLowerCase();
    if (!extension) return false;
    return ["pdf", "png", "jpg", "jpeg", "gif", "webp", "txt"].includes(
      extension
    );
  };

  useEffect(() => {
    void loadData();
  }, [applicationId, userId, isAdmin]);

  const loadData = async () => {
    try {
      setLoading(true);
      const supabase = await createSPASassClient();

      const slotsResult = await supabase.getRequiredDocumentSlots(applicationId);
      
      if (!isAdmin) {
        const { data: participants } = await supabase.getApplicationParticipants(applicationId);
        const currentParticipant = participants?.find(
          (p: any) => p.profile_id === userId
        );
        if (!currentParticipant) {
          setLoading(false);
          return;
        }
        setParticipantId(currentParticipant.id);
      }

      const documentsResult = await supabase.getRequiredDocuments(applicationId);

      if (slotsResult.error) throw slotsResult.error;
      if (documentsResult.error) throw documentsResult.error;

      const slotsData = slotsResult.data || [];
      setSlots(slotsData);
      setDocuments(documentsResult.data || []);
      
      if (slotsData.length === 0) {
        setLoading(false);
        return;
      }

      const fileIds = (documentsResult.data || [])
        .map((d) => d.file_id)
        .filter((id): id is string => Boolean(id));

      if (fileIds.length > 0) {
        const { data: fileData } = await supabase.getApplicationFiles(applicationId);
        if (fileData) {
          setFiles(fileData.filter((f) => fileIds.includes(f.id)));
        }
      }
    } catch (err) {
      console.error("Failed to load required documents", err);
      onError(
        err instanceof Error ? err.message : t("app.failedToLoadRequiredDocuments")
      );
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (file: File, slotId: string) => {
    try {
      setUploading(slotId);
      onError("");
      onSuccess("");

      const supabase = await createSPASassClient();
      const { data: rooms } = await supabase.getApplicationRooms(applicationId);
      const requiredDocumentsRoom = rooms?.find(
        (r) => r.room_type === "required_documents"
      );

      if (!requiredDocumentsRoom) {
        throw new Error("Required documents room not found");
      }

      const { data: uploadedFile, error: uploadError } =
        await supabase.uploadApplicationFile(
          applicationId,
          userId,
          file,
          null,
          requiredDocumentsRoom.id
        );

      if (uploadError || !uploadedFile) {
        throw uploadError || new Error("Failed to upload file");
      }

      const existingDoc = documents.find(
        (d) => d.slot_id === slotId && d.participant_id === participantId
      );

      if (existingDoc) {
        const { error: updateError } = await supabase.updateRequiredDocument(
          existingDoc.id,
          {
            file_id: uploadedFile.id,
            status: "pending",
          }
        );
        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase.createRequiredDocument({
          application_id: applicationId,
          slot_id: slotId,
          file_id: uploadedFile.id,
          participant_id: participantId,
          status: "pending",
        });
        if (insertError) throw insertError;
      }

      setFiles([...files, uploadedFile]);
      onSuccess(t("app.documentUploadedSuccessfully"));
      await loadData();
      try {
        const supabaseCheck = await createSPASassClient();
        const { data: latest } = await supabaseCheck.getLatestActivityLog(applicationId);
        if (
          latest?.action === "required_docs_completed" &&
          Date.now() - new Date(latest.created_at).getTime() < 25000
        ) {
          const meta =
            latest.metadata &&
            typeof latest.metadata === "object" &&
            !Array.isArray(latest.metadata)
              ? (latest.metadata as Record<string, unknown>)
              : {};
          await fetch(`/api/applications/${applicationId}/notify-customers`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "required_docs_completed",
              metadata: {
                slot_count: meta.slot_count,
              },
            }),
          });
        }
      } catch (e) {
        console.error(e);
      }
    } catch (err) {
      console.error("Document upload failed", err);
      onError(
        err instanceof Error ? err.message : t("app.failedToUploadDocument")
      );
    } finally {
      setUploading(null);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "approved":
        return (
          <Badge className="bg-green-100 text-green-800">
            <CheckCircle className="h-3 w-3 mr-1" />
            {t("app.approved")}
          </Badge>
        );
      case "rejected":
        return (
          <Badge className="bg-red-100 text-red-800">
            <XCircle className="h-3 w-3 mr-1" />
            {t("app.rejected")}
          </Badge>
        );
      case "pending":
        return (
          <Badge className="bg-yellow-100 text-yellow-800">
            <Clock className="h-3 w-3 mr-1" />
            {t("app.pending")}
          </Badge>
        );
      default:
        return (
          <Badge variant="outline">
            <AlertCircle className="h-3 w-3 mr-1" />
            {t("app.missing")}
          </Badge>
        );
    }
  };

  const getDocumentForSlot = (slotId: string) => {
    if (isAdmin) {
      return documents.find((d) => d.slot_id === slotId) ?? null;
    }

    const participantDocument = documents.find(
      (d) => d.slot_id === slotId && d.participant_id === participantId
    );

    if (participantDocument) {
      return participantDocument;
    }

    return documents.find(
      (d) => d.slot_id === slotId && d.participant_id === null
    ) ?? null;
  };

  const getFileForDocument = (fileId: string | null) => {
    if (!fileId) return null;
    return files.find((f) => f.id === fileId) || null;
  };

  const handleDownload = async (file: ApplicationFile) => {
    try {
      setDownloading(file.id);
      onError("");
      onSuccess("");

      const response = await fetch(
        `/api/applications/${applicationId}/files/${file.id}/signed-url`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expiresIn: 60,
            download: true,
          }),
        }
      );

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body?.message || t("app.unableToGenerateDownloadLink"));
      }

      const payload = (await response.json()) as { url: string };
      const blobUrl = await fetchAndDecryptFile(
        payload.url,
        applicationId,
        file.metadata as { encrypted?: boolean } | null
      );
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = file.file_name;
      link.target = "_blank";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error("Download failed", err);
      onError(
        err instanceof Error ? err.message : t("app.failedToDownloadDocument")
      );
    } finally {
      setDownloading(null);
    }
  };

  const handleApprove = async (documentId: string) => {
    try {
      setUpdatingStatus(documentId);
      onError("");
      onSuccess("");

      const doc = documents.find((d) => d.id === documentId);
      const file = doc ? getFileForDocument(doc.file_id) : null;
      const slot = doc ? slots.find((s) => s.id === doc.slot_id) : null;

      const supabase = await createSPASassClient();
      const { error } = await supabase.updateRequiredDocument(documentId, {
        status: "approved",
      });

      if (error) throw error;

      if (isAdmin) {
        try {
          await fetch(`/api/applications/${applicationId}/notify-customers`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "document_approved",
              metadata: {
                file_name: file?.file_name ?? "",
                document_type: slot?.document_type ?? "",
              },
            }),
          });
        } catch (e) {
          console.error(e);
        }
      }

      onSuccess(t("app.documentApprovedSuccessfully"));
      await loadData();
    } catch (err) {
      console.error("Failed to approve document", err);
      onError(
        err instanceof Error ? err.message : t("app.failedToApproveDocument")
      );
    } finally {
      setUpdatingStatus(null);
    }
  };

  const handleReject = async (documentId: string) => {
    try {
      setUpdatingStatus(documentId);
      onError("");
      onSuccess("");

      const doc = documents.find((d) => d.id === documentId);
      const file = doc ? getFileForDocument(doc.file_id) : null;
      const slot = doc ? slots.find((s) => s.id === doc.slot_id) : null;

      const supabase = await createSPASassClient();
      const { error } = await supabase.updateRequiredDocument(documentId, {
        status: "rejected",
      });

      if (error) throw error;

      if (isAdmin) {
        try {
          await fetch(`/api/applications/${applicationId}/notify-customers`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "document_rejected",
              metadata: {
                file_name: file?.file_name ?? "",
                document_type: slot?.document_type ?? "",
              },
            }),
          });
        } catch (e) {
          console.error(e);
        }
      }

      onSuccess(t("app.documentRejectedSuccessfully"));
      await loadData();
    } catch (err) {
      console.error("Failed to reject document", err);
      onError(
        err instanceof Error ? err.message : t("app.failedToRejectDocument")
      );
    } finally {
      setUpdatingStatus(null);
    }
  };

  const openPreviewDialog = async (file: ApplicationFile) => {
    setPreviewState({ file, url: "", loading: true });
    setPreviewOpen(true);

    try {
      const response = await fetch(
        `/api/applications/${applicationId}/files/${file.id}/signed-url`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            expiresIn: 5 * 60,
            download: false,
          }),
        }
      );

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body?.message || t("app.unableToGeneratePreviewLink"));
      }

      const payload = (await response.json()) as { url: string };
      const url = await fetchAndDecryptFile(
        payload.url,
        applicationId,
        file.metadata as { encrypted?: boolean } | null
      );
      setPreviewState({ file, url, loading: false });
    } catch (err) {
      console.error("Preview generation failed", err);
      setPreviewOpen(false);
      setPreviewState({ file: null, url: "", loading: false });
      onError(
        err instanceof Error ? err.message : t("app.failedToGeneratePreview")
      );
    }
  };

  if (!loading && slots.length === 0) {
    return null;
  }

  if (!loading && !participantId && !isAdmin) {
    return null;
  }

  const missingDocuments = slots.filter((slot) => {
    const document = getDocumentForSlot(slot.id);
    return !document?.file_id;
  });
  const pendingDocuments = slots.filter((slot) => {
    const document = getDocumentForSlot(slot.id);
    return document?.file_id && document?.status === "pending";
  });
  const rejectedDocuments = slots.filter((slot) => {
    const document = getDocumentForSlot(slot.id);
    return document?.file_id && document?.status === "rejected";
  });
  const completedDocuments = slots.filter((slot) => {
    const document = getDocumentForSlot(slot.id);
    return document?.file_id && document?.status === "approved";
  });

  return (
    <Card className="relative">
      {loading && (
        <div className="absolute inset-0 bg-background/50 flex items-center justify-center z-10 rounded-lg">
          <Loader2 className="h-8 w-8 animate-spin text-primary-600" />
        </div>
      )}
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <CardTitle className="text-base flex items-center gap-2">
              <Lock className="h-4 w-4 text-green-600" />
              {t("app.requiredDocuments")}
            </CardTitle>
            <p className="text-xs text-muted-foreground mb-1">
              {t("app.filesEncryptedForSecurity")}
            </p>
          </div>
          {!isAdmin && missingDocuments.length > 0 && (
            <Badge variant="outline" className="text-xs">
              {missingDocuments.length} {t("app.missing")}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {missingDocuments.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
              <AlertCircle className="h-4 w-4 text-orange-600" />
              {t("app.required")} ({missingDocuments.length})
            </div>
            {missingDocuments.map((slot) => {
              const document = getDocumentForSlot(slot.id);
              const file = getFileForDocument(document?.file_id || null);

              return (
                <div
                  key={slot.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 border-2 border-dashed border-orange-200 bg-orange-50/30 rounded-lg"
                >
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-gray-900">{slot.document_type}</span>
                      {getStatusBadge(document?.status || "missing")}
                      {slot.is_global ? (
                        <Badge variant="outline" className="text-xs">
                          {t("app.global")}
                        </Badge>
                      ) : slot.participant_type ? (
                        <Badge variant="outline" className="text-xs">
                          {getParticipantTypeLabel(slot.participant_type)}
                        </Badge>
                      ) : null}
                    </div>
                    {file && (
                      <div
                        role={canPreviewFile(file) ? "button" : undefined}
                        tabIndex={canPreviewFile(file) ? 0 : undefined}
                        className={`flex items-center gap-3 ${
                          canPreviewFile(file)
                            ? "cursor-pointer rounded-md hover:bg-muted/60 -m-1 p-1"
                            : ""
                        }`}
                        onClick={() => {
                          if (canPreviewFile(file)) void openPreviewDialog(file);
                        }}
                        onKeyDown={(e) => {
                          if (
                            canPreviewFile(file) &&
                            (e.key === "Enter" || e.key === " ")
                          ) {
                            e.preventDefault();
                            void openPreviewDialog(file);
                          }
                        }}
                      >
                        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-white border">
                          <FileIcon className="h-4 w-4 text-gray-600" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-gray-900">{file.file_name}</p>
                          <p className="text-xs text-gray-500 flex items-center gap-2 flex-wrap">
                            {t("app.uploaded")} {formatDate(file.created_at)}
                            {formatFileSize && ` • ${formatFileSize(file.metadata?.size)}`}
                            <Lock className="h-4 w-4 text-green-600 -mt-1" />
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {file ? (
                      <>
                        <FileActions
                          file={file}
                          onDownload={handleDownload}
                          onPreview={openPreviewDialog}
                          canPreview={canPreviewFile}
                          downloading={downloading === file.id}
                          showUpload={true}
                          onUpload={(selectedFile) => {
                            void handleFileUpload(selectedFile, slot.id);
                          }}
                          uploading={uploading === slot.id}
                          uploadLabel={t("app.replace")}
                          t={t}
                        />
                      </>
                    ) : (
                      <Button
                        onClick={() => {
                          const input = window.document.createElement("input");
                          input.type = "file";
                          input.onchange = (e: Event) => {
                            const target = e.target as HTMLInputElement;
                            const selectedFile = target.files?.[0];
                            if (selectedFile) {
                              void handleFileUpload(selectedFile, slot.id);
                            }
                          };
                          input.click();
                        }}
                        disabled={uploading === slot.id}
                        className="bg-primary-600 hover:bg-primary-700 text-white"
                      >
                        {uploading === slot.id ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            {t("app.uploadingAndEncrypting")}
                          </>
                        ) : (
                          <>
                            <Upload className="h-4 w-4 mr-2" />
                            {t("app.upload")}
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {rejectedDocuments.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
              <XCircle className="h-4 w-4 text-red-600" />
              {t("app.rejected")} ({rejectedDocuments.length})
            </div>
            {rejectedDocuments.map((slot) => {
              const document = getDocumentForSlot(slot.id);
              const file = getFileForDocument(document?.file_id || null);
              if (!file || !document) return null;

              return (
                <div
                  key={slot.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 border border-red-200 bg-red-50/30 rounded-lg"
                >
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-gray-900">{slot.document_type}</span>
                      {getStatusBadge(document.status)}
                      {slot.is_global ? (
                        <Badge variant="outline" className="text-xs">
                          {t("app.global")}
                        </Badge>
                      ) : slot.participant_type ? (
                        <Badge variant="outline" className="text-xs">
                          {getParticipantTypeLabel(slot.participant_type)}
                        </Badge>
                      ) : null}
                    </div>
                    <div
                      role={canPreviewFile(file) ? "button" : undefined}
                      tabIndex={canPreviewFile(file) ? 0 : undefined}
                      className={`flex items-center gap-3 ${
                        canPreviewFile(file)
                          ? "cursor-pointer rounded-md hover:bg-muted/60 -m-1 p-1"
                          : ""
                      }`}
                      onClick={() => {
                        if (canPreviewFile(file)) void openPreviewDialog(file);
                      }}
                      onKeyDown={(e) => {
                        if (
                          canPreviewFile(file) &&
                          (e.key === "Enter" || e.key === " ")
                        ) {
                          e.preventDefault();
                          void openPreviewDialog(file);
                        }
                      }}
                    >
                      <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-white border">
                        <FileIcon className="h-4 w-4 text-gray-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-900">{file.file_name}</p>
                        <p className="text-xs text-gray-500 flex items-center gap-2 flex-wrap">
                          {t("app.uploaded")} {formatDate(file.created_at)}
                          {formatFileSize && ` • ${formatFileSize(file.metadata?.size)}`}
                          <Lock className="h-4 w-4 text-green-600 -mt-1" />
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <FileActions
                      file={file}
                      onDownload={handleDownload}
                      onPreview={openPreviewDialog}
                      canPreview={canPreviewFile}
                      downloading={downloading === file.id}
                      showUpload={true}
                      onUpload={(selectedFile) => {
                        void handleFileUpload(selectedFile, slot.id);
                      }}
                      uploading={uploading === slot.id}
                      uploadLabel={t("app.replace")}
                      t={t}
                    />
                    {isAdmin && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleApprove(document.id)}
                        disabled={updatingStatus === document.id}
                        className="text-green-700 border-green-300 hover:bg-green-50"
                      >
                        {updatingStatus === document.id ? (
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        ) : (
                          <CheckCircle className="h-4 w-4 mr-2" />
                        )}
                        {t("app.approve")}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {pendingDocuments.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
              <Clock className="h-4 w-4 text-yellow-600" />
              {t("app.pending")} ({pendingDocuments.length})
            </div>
            {pendingDocuments.map((slot) => {
              const document = getDocumentForSlot(slot.id);
              const file = getFileForDocument(document?.file_id || null);
              if (!file || !document) return null;

              return (
                <div
                  key={slot.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 border border-yellow-200 bg-yellow-50/30 rounded-lg"
                >
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-gray-900">{slot.document_type}</span>
                      {getStatusBadge(document.status)}
                      {slot.is_global ? (
                        <Badge variant="outline" className="text-xs">
                          {t("app.global")}
                        </Badge>
                      ) : slot.participant_type ? (
                        <Badge variant="outline" className="text-xs">
                          {getParticipantTypeLabel(slot.participant_type)}
                        </Badge>
                      ) : null}
                    </div>
                    <div
                      role={canPreviewFile(file) ? "button" : undefined}
                      tabIndex={canPreviewFile(file) ? 0 : undefined}
                      className={`flex items-center gap-3 ${
                        canPreviewFile(file)
                          ? "cursor-pointer rounded-md hover:bg-muted/60 -m-1 p-1"
                          : ""
                      }`}
                      onClick={() => {
                        if (canPreviewFile(file)) void openPreviewDialog(file);
                      }}
                      onKeyDown={(e) => {
                        if (
                          canPreviewFile(file) &&
                          (e.key === "Enter" || e.key === " ")
                        ) {
                          e.preventDefault();
                          void openPreviewDialog(file);
                        }
                      }}
                    >
                      <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-white border">
                        <FileIcon className="h-4 w-4 text-gray-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-900">{file.file_name}</p>
                        <p className="text-xs text-gray-500 flex items-center gap-2 flex-wrap">
                          {t("app.uploaded")} {formatDate(file.created_at)}
                          {formatFileSize && ` • ${formatFileSize(file.metadata?.size)}`}
                          <Lock className="h-4 w-4 text-green-600 -mt-1" />
                        </p>
                      </div>
                    </div>
                    {!isAdmin && (
                      <p className="text-xs text-yellow-700">
                        {t("app.pending")}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <FileActions
                      file={file}
                      onDownload={handleDownload}
                      onPreview={openPreviewDialog}
                      canPreview={canPreviewFile}
                      downloading={downloading === file.id}
                      showUpload={true}
                      onUpload={(selectedFile) => {
                        void handleFileUpload(selectedFile, slot.id);
                      }}
                      uploading={uploading === slot.id}
                      uploadLabel={t("app.replace")}
                      t={t}
                    />
                    {isAdmin && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void handleApprove(document.id)}
                          disabled={updatingStatus === document.id}
                          className="text-green-700 border-green-300 hover:bg-green-50"
                        >
                          {updatingStatus === document.id ? (
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          ) : (
                            <CheckCircle className="h-4 w-4 mr-2" />
                          )}
                          {t("app.approve")}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void handleReject(document.id)}
                          disabled={updatingStatus === document.id}
                          className="text-red-700 border-red-300 hover:bg-red-50"
                        >
                          {updatingStatus === document.id ? (
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          ) : (
                            <XCircle className="h-4 w-4 mr-2" />
                          )}
                          {t("app.reject")}
                        </Button>
                              </>
                            )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {completedDocuments.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
              <CheckCircle className="h-4 w-4 text-green-600" />
              {t("app.approved")} ({completedDocuments.length})
            </div>
            {completedDocuments.map((slot) => {
              const document = getDocumentForSlot(slot.id);
              const file = getFileForDocument(document?.file_id || null);
              if (!file || !document) return null;

              return (
                <div
                  key={slot.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 border border-green-200 bg-green-50/30 rounded-lg"
                >
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-gray-900">{slot.document_type}</span>
                      {getStatusBadge(document.status)}
                      {slot.is_global ? (
                        <Badge variant="outline" className="text-xs">
                          {t("app.global")}
                        </Badge>
                      ) : slot.participant_type ? (
                        <Badge variant="outline" className="text-xs">
                          {getParticipantTypeLabel(slot.participant_type)}
                        </Badge>
                      ) : null}
                    </div>
                    <div
                      role={canPreviewFile(file) ? "button" : undefined}
                      tabIndex={canPreviewFile(file) ? 0 : undefined}
                      className={`flex items-center gap-3 ${
                        canPreviewFile(file)
                          ? "cursor-pointer rounded-md hover:bg-muted/60 -m-1 p-1"
                          : ""
                      }`}
                      onClick={() => {
                        if (canPreviewFile(file)) void openPreviewDialog(file);
                      }}
                      onKeyDown={(e) => {
                        if (
                          canPreviewFile(file) &&
                          (e.key === "Enter" || e.key === " ")
                        ) {
                          e.preventDefault();
                          void openPreviewDialog(file);
                        }
                      }}
                    >
                      <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-white border">
                        <FileIcon className="h-4 w-4 text-gray-600" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-gray-900">{file.file_name}</p>
                        <p className="text-xs text-gray-500">
                          {t("app.uploaded")} {formatDate(file.created_at)}
                          {formatFileSize && ` • ${formatFileSize(file.metadata?.size)}`}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <FileActions
                      file={file}
                      onDownload={handleDownload}
                      onPreview={openPreviewDialog}
                      canPreview={canPreviewFile}
                      downloading={downloading === file.id}
                      showUpload={isAdmin}
                      onUpload={(selectedFile) => {
                        void handleFileUpload(selectedFile, slot.id);
                      }}
                      uploading={uploading === slot.id}
                      uploadLabel={t("app.replace")}
                      t={t}
                    />
                    {isAdmin && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleReject(document.id)}
                        disabled={updatingStatus === document.id}
                        className="text-red-700 border-red-300 hover:bg-red-50"
                      >
                        {updatingStatus === document.id ? (
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        ) : (
                          <XCircle className="h-4 w-4 mr-2" />
                        )}
                        {t("app.reject")}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

      </CardContent>
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>
              {previewState.file?.file_name ?? t("app.documentPreview")}
            </DialogTitle>
          </DialogHeader>
          <div className="relative">
            {previewState.loading && (
              <div className="flex min-h-[400px] flex-col items-center justify-center gap-3">
                <Loader2 className="h-6 w-6 animate-spin text-primary-600" />
                <p className="text-sm text-muted-foreground">
                  {t("app.decryptingForPreview")}
                </p>
              </div>
            )}
            {!previewState.loading &&
              previewState.url &&
              (canPreviewFile(previewState.file as ApplicationFile) ? (
                <iframe
                  src={previewState.url}
                  title={t("app.documentPreview")}
                  className="h-[70vh] w-full rounded-md border"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
                  <AlertCircle className="h-6 w-6" />
                  <p>{t("app.thisFileTypeIsNotSupportedForInlinePreview")}</p>
                  <Button
                    onClick={() =>
                      previewState.file && void handleDownload(previewState.file)
                    }
                  >
                    {t("app.downloadInstead")}
                  </Button>
                </div>
              ))}
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
