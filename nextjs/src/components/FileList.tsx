"use client";

import React from "react";
import { FileIcon, Lock } from "lucide-react";
import type { ApplicationFile } from "@/lib/types";

type FileListProps = {
  files: ApplicationFile[];
  renderFileActions: (file: ApplicationFile) => React.ReactNode;
  formatDate: (value: string | null | undefined) => string;
  formatFileSize: (size: number | undefined) => string;
  t: (key: string) => string;
  onFileRowClick?: (file: ApplicationFile) => void;
  selectedFileIds?: string[];
  onToggleFileSelected?: (fileId: string) => void;
};

export default function FileList({
  files,
  renderFileActions,
  formatDate,
  formatFileSize,
  t,
  onFileRowClick,
  selectedFileIds = [],
  onToggleFileSelected,
}: FileListProps) {
  if (files.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      <div className="text-sm font-medium text-muted-foreground px-2">
        {t("app.root")}
      </div>
      {files.map((file) => {
        const metadata = file.metadata;
        const isSelected = selectedFileIds.includes(file.id);
        return (
          <div
            key={file.id}
            className="flex flex-col gap-3 rounded-lg border p-4 transition hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex flex-1 items-center gap-3 min-w-0">
              {onToggleFileSelected && (
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => onToggleFileSelected(file.id)}
                  onClick={(e) => e.stopPropagation()}
                  className="h-4 w-4 shrink-0 rounded border-input"
                  aria-label={file.file_name}
                />
              )}
              <div
                role={onFileRowClick ? "button" : undefined}
                tabIndex={onFileRowClick ? 0 : undefined}
                onClick={() => onFileRowClick?.(file)}
                onKeyDown={(e) => {
                  if (
                    onFileRowClick &&
                    (e.key === "Enter" || e.key === " ")
                  ) {
                    e.preventDefault();
                    onFileRowClick(file);
                  }
                }}
                className={`flex flex-1 items-center gap-3 min-w-0 ${
                  onFileRowClick
                    ? "cursor-pointer rounded-md -m-1 p-1 hover:bg-muted/80"
                    : ""
                }`}
              >
                <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-md bg-muted">
                  <FileIcon className="h-5 w-5 text-muted-foreground" />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-medium">{file.file_name}</p>
                  <p className="text-xs text-muted-foreground flex items-center gap-2 flex-wrap">
                    {t("app.uploaded")} {formatDate(file.created_at)} •{" "}
                    {formatFileSize(metadata?.size)}
                    <Lock className="h-4 w-4 text-green-600 -mt-1" />
                  </p>
                </div>
              </div>
            </div>
            <div onClick={(e) => e.stopPropagation()}>
              {renderFileActions(file)}
            </div>
          </div>
        );
      })}
    </div>
  );
}
