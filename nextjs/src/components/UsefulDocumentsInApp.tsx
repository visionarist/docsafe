"use client";

import React, { useEffect, useState } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileIcon, Loader2, Download, Eye, AlertCircle } from "lucide-react";
import type { OrganizationFile } from "@/lib/types";
import { createSPASassClientAuthenticated as createSPASassClient } from "@/lib/supabase/client";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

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

type UsefulDocumentsInAppProps = {
  organizationId: string;
};

export default function UsefulDocumentsInApp({
  organizationId,
}: UsefulDocumentsInAppProps) {
  const { t } = useTranslation();
  const [files, setFiles] = useState<OrganizationFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewState, setPreviewState] = useState<{
    file: OrganizationFile | null;
    url: string;
    loading: boolean;
  }>({ file: null, url: "", loading: false });

  useEffect(() => {
    void loadFiles();
  }, [organizationId]);

  const loadFiles = async () => {
    if (!organizationId) return;
    try {
      setLoading(true);
      const supabase = await createSPASassClient();
      const { data, error: fileError } = await supabase.getOrganizationFiles(
        organizationId
      );
      if (fileError) throw fileError;
      setFiles((data as OrganizationFile[]) || []);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : t("app.failedToLoadUsefulDocuments");
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async (file: OrganizationFile) => {
    try {
      const response = await fetch(
        `/api/organizations/${organizationId}/files/${file.id}/signed-url`,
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
      const msg =
        err instanceof Error ? err.message : t("app.failedToDownloadDocument");
      toast.error(msg);
    }
  };

  const openPreviewDialog = async (file: OrganizationFile) => {
    setPreviewState({ file, url: "", loading: true });
    setPreviewOpen(true);
    try {
      const response = await fetch(
        `/api/organizations/${organizationId}/files/${file.id}/signed-url`,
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
      const msg =
        err instanceof Error ? err.message : t("app.failedToGeneratePreview");
      setPreviewOpen(false);
      setPreviewState({ file: null, url: "", loading: false });
      toast.error(msg);
    }
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t("app.usefulDocuments")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary-600" />
            </div>
          ) : files.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-4 rounded-md border border-dashed p-12 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
                <FileIcon className="h-8 w-8 text-muted-foreground/60" />
              </div>
              <p className="text-sm font-medium text-gray-900">
                {t("app.noDocumentsUploadedYet")}
              </p>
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
            {!previewState.loading &&
              previewState.url &&
              previewState.file &&
              (canPreviewFile(previewState.file) ? (
                <iframe
                  src={previewState.url}
                  title={t("app.documentPreview")}
                  className="h-[70vh] w-full rounded-md border"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
                  <AlertCircle className="h-6 w-6" />
                  <p>
                    {t("app.thisFileTypeIsNotSupportedForInlinePreview")}
                  </p>
                  <Button
                    onClick={() => void handleDownload(previewState.file!)}
                  >
                    {t("app.downloadInstead")}
                  </Button>
                </div>
              ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
