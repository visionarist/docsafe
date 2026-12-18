"use client";

import React, { useRef } from "react";
import { Button } from "@/components/ui/button";
import { Download, Eye, Upload, Loader2 } from "lucide-react";
import type { ApplicationFile } from "@/lib/types";

type FileActionsProps = {
  file: ApplicationFile;
  onDownload: (file: ApplicationFile) => void | Promise<void>;
  onPreview: (file: ApplicationFile) => void | Promise<void>;
  canPreview: (file: ApplicationFile) => boolean;
  downloading?: boolean;
  showUpload?: boolean;
  onUpload?: (file: File) => void | Promise<void>;
  uploading?: boolean;
  uploadLabel?: string;
  t: (key: string) => string;
};

export default function FileActions({
  file,
  onDownload,
  onPreview,
  canPreview,
  downloading = false,
  showUpload = false,
  onUpload,
  uploading = false,
  uploadLabel,
  t,
}: FileActionsProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex items-center gap-2">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => void onDownload(file)}
        title={downloading ? t("app.decrypting") : t("app.download")}
        disabled={downloading}
        className="text-primary-600 hover:text-primary-700 hover:bg-primary-50"
      >
        {downloading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Download className="h-4 w-4" />
        )}
      </Button>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => void onPreview(file)}
        title={t("app.preview")}
        disabled={!canPreview(file) || downloading}
        className="text-blue-600 hover:text-blue-700 hover:bg-blue-50 disabled:text-gray-400 disabled:hover:bg-transparent"
      >
        <Eye className="h-4 w-4" />
      </Button>
      {showUpload && onUpload && (
        <>
          <Button
            variant="ghost"
            size="icon"
            disabled={uploading}
            onClick={() => {
              if (!uploading && fileInputRef.current) {
                fileInputRef.current.click();
              }
            }}
            className="text-blue-600 hover:text-blue-700 hover:bg-blue-50 disabled:text-gray-400 disabled:hover:bg-transparent"
            title={uploading ? t("app.fileEncrypting") : (uploadLabel || t("app.upload"))}
          >
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            onChange={(e) => {
              const selectedFile = e.target.files?.[0];
              if (selectedFile && onUpload) {
                void onUpload(selectedFile);
              }
              e.target.value = "";
            }}
            className="hidden"
            disabled={uploading}
          />
        </>
      )}
    </div>
  );
}
