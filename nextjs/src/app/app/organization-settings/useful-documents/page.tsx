"use client";

import React, { useEffect, useState } from "react";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  FileIcon,
  Upload,
  Loader2,
  Download,
  Eye,
  Trash2,
  AlertCircle,
} from "lucide-react";
import type { OrganizationFile } from "@/lib/types";
import { useGlobal, ROLES } from "@/lib/context/GlobalContext";
import { createSPASassClientAuthenticated as createSPASassClient } from "@/lib/supabase/client";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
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
import { Progress } from "@/components/ui/progress";

const PREVIEWABLE_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "text/plain",
]);

function formatDate(value: string | null | undefined) {
  if (!value) return "-";
  const date = new Date(value);
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  })}`;
}

function formatFileSize(size: number | undefined) {
  if (!size || Number.isNaN(size)) return "Unknown";
  const units = ["B", "KB", "MB", "GB"];
  let value = size;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(value >= 10 || unitIndex === 0 ? 0 : 1)} ${
    units[unitIndex]
  }`;
}

function canPreviewFile(file: OrganizationFile) {
  const metaType = file.metadata?.type;
  if (typeof metaType === "string" && PREVIEWABLE_MIME_TYPES.has(metaType)) {
    return true;
  }
  const extension = file.file_name.split(".").pop()?.toLowerCase();
  if (!extension) return false;
  return ["pdf", "png", "jpg", "jpeg", "gif", "webp", "txt"].includes(
    extension
  );
}

export default function UsefulDocumentsPage() {
  const { user, loading: globalLoading } = useGlobal();
  const { t } = useTranslation();
  const [files, setFiles] = useState<OrganizationFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadTotal, setUploadTotal] = useState(0);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [filePendingDeletion, setFilePendingDeletion] = useState<OrganizationFile | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewState, setPreviewState] = useState<{
    file: OrganizationFile | null;
    url: string;
    loading: boolean;
  }>({ file: null, url: "", loading: false });

  const canEdit = user?.role === ROLES.ADMIN || user?.role === ROLES.ADVISOR;

  useEffect(() => {
    if (user?.organization_id) {
      loadFiles();
    } else if (!globalLoading && user && !user.organization_id) {
      toast.error(t("app.youAreNotAssociatedWithAnOrganization"));
      setLoading(false);
    }
  }, [user?.organization_id, globalLoading]);

  const loadFiles = async () => {
    if (!user?.organization_id) return;
    try {
      setLoading(true);
      const supabase = await createSPASassClient();
      const { data, error: fileError } = await supabase.getOrganizationFiles(user.organization_id);
      if (fileError) throw fileError;
      setFiles((data as OrganizationFile[]) || []);
    } catch (err) {
      console.error("Failed to load useful documents", err);
      toast.error(
        err instanceof Error ? err.message : t("app.failedToLoadUsefulDocuments")
      );
    } finally {
      setLoading(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = e.target.files;
    if (!selectedFiles?.length || !user?.organization_id || !user?.id) return;
    void handleUpload(Array.from(selectedFiles));
    e.target.value = "";
  };

  const handleUpload = async (fileList: File[]) => {
    if (!user?.organization_id || !user?.id) return;
    try {
      setUploading(true);
      setUploadProgress(0);
      setUploadTotal(fileList.length);
      const supabase = await createSPASassClient();
      let completed = 0;
      const uploaded: OrganizationFile[] = [];
      for (const file of fileList) {
        const onProgress = fileList.length === 1 ? (p: number) => setUploadProgress(p) : undefined;
        const { data, error: uploadError } = await supabase.uploadOrganizationFile(
          user.organization_id,
          user.id,
          file,
          onProgress
        );
        if (uploadError) throw uploadError;
        if (data) uploaded.push(data as OrganizationFile);
        completed++;
        setUploadProgress((completed / fileList.length) * 100);
      }
      if (uploaded.length > 0) {
        setFiles((prev) => [...uploaded, ...prev]);
        toast.success(t("app.documentUploadedSuccessfully"));
      }
    } catch (err) {
      console.error("Upload failed", err);
      toast.error(
        err instanceof Error ? err.message : t("app.failedToUploadDocument")
      );
    } finally {
      setUploading(false);
      setUploadProgress(null);
      setUploadTotal(0);
    }
  };

  const handleDownload = async (file: OrganizationFile) => {
    if (!user?.organization_id) return;
    try {
      const response = await fetch(
        `/api/organizations/${user.organization_id}/files/${file.id}/signed-url`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expiresIn: 60, download: true }),
        }
      );
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body?.message || t("app.unableToGenerateDownloadLink"));
      }
      const payload = (await response.json()) as { url: string };
      window.open(payload.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      console.error("Download failed", err);
      toast.error(
        err instanceof Error ? err.message : t("app.failedToDownloadDocument")
      );
    }
  };

  const openPreviewDialog = async (file: OrganizationFile) => {
    if (!user?.organization_id) return;
    setPreviewState({ file, url: "", loading: true });
    setPreviewOpen(true);
    try {
      const response = await fetch(
        `/api/organizations/${user.organization_id}/files/${file.id}/signed-url`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ expiresIn: 5 * 60, download: false }),
        }
      );
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body?.message || t("app.unableToGeneratePreviewLink"));
      }
      const payload = (await response.json()) as { url: string };
      setPreviewState({ file, url: payload.url, loading: false });
    } catch (err) {
      console.error("Preview failed", err);
      setPreviewOpen(false);
      setPreviewState({ file: null, url: "", loading: false });
      toast.error(
        err instanceof Error ? err.message : t("app.failedToGeneratePreview")
      );
    }
  };

  const requestDelete = (file: OrganizationFile) => {
    setFilePendingDeletion(file);
    setDeleteDialogOpen(true);
  };

  const handleDelete = async () => {
    if (!filePendingDeletion || !user?.organization_id) {
      setDeleteDialogOpen(false);
      setFilePendingDeletion(null);
      return;
    }
    try {
      setDeleteLoading(true);
      const response = await fetch(
        `/api/organizations/${user.organization_id}/files/${filePendingDeletion.id}`,
        { method: "DELETE" }
      );
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body?.message || t("app.failedToDeleteDocument"));
      }
      setFiles((prev) => prev.filter((f) => f.id !== filePendingDeletion.id));
      toast.success(t("app.documentDeletedSuccessfully"));
    } catch (err) {
      console.error("Delete failed", err);
      toast.error(
        err instanceof Error ? err.message : t("app.failedToDeleteDocument")
      );
    } finally {
      setDeleteLoading(false);
      setDeleteDialogOpen(false);
      setFilePendingDeletion(null);
    }
  };

  const canDeleteFile = (file: OrganizationFile) => {
    if (!user) return false;
    if (file.uploaded_by === user.id) return true;
    return canEdit;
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
        <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{t("app.usefulDocuments")}</CardTitle>
            <CardDescription>
              {t("app.usefulDocumentsDescription")}
            </CardDescription>
          </div>
          {canEdit && (
            <label className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted cursor-pointer transition-colors">
              <Upload className="h-4 w-4" />
              {uploading ? t("app.uploading") : t("app.upload")}
              <input
                type="file"
                multiple
                onChange={handleFileInputChange}
                className="hidden"
                disabled={uploading}
              />
            </label>
          )}
        </CardHeader>
        <CardContent>
          {uploading && uploadProgress !== null && (
            <div className="space-y-1 mb-4">
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>{t("app.uploading")}</span>
                {uploadTotal > 1 && (
                  <span>
                    {Math.min(
                      Math.floor((uploadProgress / 100) * uploadTotal) + 1,
                      uploadTotal
                    )}
                    /{uploadTotal}
                  </span>
                )}
              </div>
              <Progress value={uploadProgress} />
            </div>
          )}
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary-600" />
            </div>
          ) : files.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-4 rounded-md border border-dashed p-12 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
                <FileIcon className="h-8 w-8 text-muted-foreground/60" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-gray-900">
                  {t("app.noDocumentsUploadedYet")}
                </p>
                {canEdit && (
                  <p className="text-xs text-muted-foreground">
                    {t("app.uploadAndManageDocuments")}
                  </p>
                )}
              </div>
              {canEdit && (
                <label className="flex items-center gap-2 rounded-md border border-primary bg-primary text-primary-foreground px-4 py-2 text-sm font-medium hover:bg-primary/90 cursor-pointer transition-colors">
                  <Upload className="h-4 w-4" />
                  {t("app.upload")}
                  <input
                    type="file"
                    multiple
                    onChange={handleFileInputChange}
                    className="hidden"
                    disabled={uploading}
                  />
                </label>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="text-sm font-medium text-muted-foreground px-2">
                {t("app.root")}
              </div>
              {files.map((file) => (
                <div
                  key={file.id}
                  className="flex flex-col gap-3 rounded-lg border p-4 transition hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex flex-1 items-center gap-3">
                    <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-md bg-muted">
                      <FileIcon className="h-5 w-5 text-muted-foreground" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{file.file_name}</p>
                      <p className="text-xs text-muted-foreground">
                        {t("app.uploaded")} {formatDate(file.created_at)} •{" "}
                        {formatFileSize(file.metadata?.size)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => void handleDownload(file)}
                      title={t("app.download")}
                      className="text-primary-600 hover:text-primary-700 hover:bg-primary-50"
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => void openPreviewDialog(file)}
                      title={t("app.preview")}
                      disabled={!canPreviewFile(file)}
                      className="text-blue-600 hover:text-blue-700 hover:bg-blue-50 disabled:text-gray-400 disabled:hover:bg-transparent"
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    {canDeleteFile(file) && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => requestDelete(file)}
                        title={t("app.delete")}
                        className="text-red-600 hover:text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>
              {previewState.file?.file_name ?? t("app.documentPreview")}
            </DialogTitle>
          </DialogHeader>
          <div className="min-h-[400px]">
            {previewState.loading && (
              <div className="flex min-h-[400px] items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-primary-600" />
              </div>
            )}
            {!previewState.loading && previewState.url && previewState.file && (
              canPreviewFile(previewState.file) ? (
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
                    onClick={() => void handleDownload(previewState.file!)}
                  >
                    {t("app.downloadInstead")}
                  </Button>
                </div>
              )
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent
          onKeyDown={(e) => {
            if (e.key === "Enter" && !deleteLoading && filePendingDeletion) {
              e.preventDefault();
              void handleDelete();
            }
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t("app.deleteDocument")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("app.deleteDocumentConfirm", {
                name: filePendingDeletion?.file_name || "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteLoading}>
              {t("app.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDelete()}
              className="bg-red-600 hover:bg-red-700"
              disabled={deleteLoading}
            >
              {deleteLoading && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {t("app.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
