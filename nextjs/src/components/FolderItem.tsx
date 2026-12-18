"use client";

import React, { useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  FileIcon,
  Upload,
  Folder,
  FolderPlus,
  ChevronRight,
  ChevronDown,
  Trash2,
  Lock,
  Pencil,
  FolderInput,
} from "lucide-react";
import type { ApplicationFile, ApplicationFolder } from "@/lib/types";

type FolderItemProps = {
  folder: ApplicationFolder;
  files: ApplicationFile[];
  folders: ApplicationFolder[];
  expandedFolders: Set<string>;
  selectedFolderId: string | null;
  onToggleFolder: (folderId: string) => void;
  onSelectFolder: (folderId: string | null) => void;
  onUploadToFolder: (folderId: string) => void;
  onCreateSubFolder: (parentId: string) => void;
  onDeleteFolder: (folder: ApplicationFolder) => void;
  onRenameFolder?: (folder: ApplicationFolder) => void;
  onMoveFolder?: (folder: ApplicationFolder) => void;
  renderFileActions: (file: ApplicationFile) => React.ReactNode;
  formatDate: (value: string | null | undefined) => string;
  formatFileSize: (size: number | undefined) => string;
  canEdit: boolean;
  canUpload?: boolean;
  dropTargetFolderId?: string | null;
  onFolderDragEnter?: (folderId: string) => void;
  onFolderDragLeave?: () => void;
  onFolderDrop?: (e: React.DragEvent, folderId: string) => void;
  t: (key: string) => string;
  onFileRowClick?: (file: ApplicationFile) => void;
  selectedFileIds?: string[];
  onToggleFileSelected?: (fileId: string) => void;
};

export default function FolderItem({
  folder,
  files,
  folders,
  expandedFolders,
  selectedFolderId,
  onToggleFolder,
  onSelectFolder,
  onUploadToFolder,
  onCreateSubFolder,
  onDeleteFolder,
  onRenameFolder,
  onMoveFolder,
  renderFileActions,
  formatDate,
  formatFileSize,
  canEdit,
  canUpload = false,
  dropTargetFolderId,
  onFolderDragEnter,
  onFolderDragLeave,
  onFolderDrop,
  t,
  onFileRowClick,
  selectedFileIds = [],
  onToggleFileSelected,
}: FolderItemProps) {
  const folderRef = useRef<HTMLDivElement>(null);
  const isExpanded = expandedFolders.has(folder.id);
  const folderFiles = files.filter((f) => f.folder_id === folder.id);
  const isDropTarget = canUpload && dropTargetFolderId === folder.id;

  const handleFolderDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onFolderDragEnter?.(folder.id);
  };

  const handleFolderDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!folderRef.current?.contains(e.relatedTarget as Node)) {
      onFolderDragLeave?.();
    }
  };

  const handleFolderDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleFolderDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onFolderDrop?.(e, folder.id);
  };

  return (
    <div
      ref={folderRef}
      className={`space-y-2 transition-colors ${isDropTarget ? "rounded-lg ring-2 ring-primary ring-offset-2 ring-offset-background" : ""}`}
      onDragEnter={canUpload ? handleFolderDragEnter : undefined}
      onDragOver={canUpload ? handleFolderDragOver : undefined}
      onDragLeave={canUpload ? handleFolderDragLeave : undefined}
      onDrop={canUpload ? handleFolderDrop : undefined}
    >
      <div className="flex items-center gap-2 rounded-lg border p-3 hover:bg-muted/50">
        <button
          onClick={() => onToggleFolder(folder.id)}
          className="flex items-center gap-2 flex-1 text-left"
        >
          {isExpanded ? (
            <ChevronDown className="h-4 w-4 text-muted-foreground" />
          ) : (
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          )}
          <Folder className="h-4 w-4 text-muted-foreground" />
          <span className="font-medium">{folder.name}</span>
        </button>
        <div className="flex items-center gap-2">
          {canUpload && (
            <>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onUploadToFolder(folder.id)}
                title={t("app.uploadFile")}
                className="h-8 w-8"
              >
                <Upload className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onCreateSubFolder(folder.id)}
                title={t("app.createSubfolder")}
                className="h-8 w-8"
              >
                <FolderPlus className="h-4 w-4" />
              </Button>
              {onRenameFolder && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onRenameFolder(folder)}
                  title={t("app.renameFolder")}
                  className="h-8 w-8"
                >
                  <Pencil className="h-4 w-4" />
                </Button>
              )}
              {onMoveFolder && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => onMoveFolder(folder)}
                  title={t("app.moveFolder")}
                  className="h-8 w-8"
                >
                  <FolderInput className="h-4 w-4" />
                </Button>
              )}
            </>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onDeleteFolder(folder)}
            title={t("app.deleteFolder")}
            className="h-8 w-8 text-red-600 hover:text-red-700 hover:bg-red-50"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
      {isExpanded && (
        <div className="ml-6 space-y-2">
          {folderFiles.map((file) => {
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
          {folder.children?.map((childFolder) => (
            <FolderItem
              key={childFolder.id}
              folder={childFolder}
              files={files}
              folders={folders}
              expandedFolders={expandedFolders}
              selectedFolderId={selectedFolderId}
              onToggleFolder={onToggleFolder}
              onSelectFolder={onSelectFolder}
              onUploadToFolder={onUploadToFolder}
              onCreateSubFolder={onCreateSubFolder}
              onDeleteFolder={onDeleteFolder}
              onRenameFolder={onRenameFolder}
              onMoveFolder={onMoveFolder}
              renderFileActions={renderFileActions}
              formatDate={formatDate}
              formatFileSize={formatFileSize}
              canEdit={canEdit}
              canUpload={canUpload}
              dropTargetFolderId={dropTargetFolderId}
              onFolderDragEnter={onFolderDragEnter}
              onFolderDragLeave={onFolderDragLeave}
              onFolderDrop={onFolderDrop}
              t={t}
              onFileRowClick={onFileRowClick}
              selectedFileIds={selectedFileIds}
              onToggleFileSelected={onToggleFileSelected}
            />
          ))}
        </div>
      )}
    </div>
  );
}
