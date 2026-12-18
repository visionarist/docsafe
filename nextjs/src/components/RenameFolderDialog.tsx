"use client";

import React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Loader2 } from "lucide-react";

type RenameFolderDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  folderName: string;
  onFolderNameChange: (name: string) => void;
  loading: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  t: (key: string) => string;
};

export default function RenameFolderDialog({
  open,
  onOpenChange,
  folderName,
  onFolderNameChange,
  loading,
  onSubmit,
  onCancel,
  t,
}: RenameFolderDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("app.renameFolder")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="rename-folder-name" className="text-sm font-medium">
              {t("app.folderName")} <span className="text-red-500">*</span>
            </label>
            <Input
              id="rename-folder-name"
              value={folderName}
              onChange={(e) => onFolderNameChange(e.target.value)}
              placeholder={t("app.enterFolderName")}
              disabled={loading}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && folderName.trim()) {
                  e.preventDefault();
                  onSubmit();
                }
              }}
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="outline" onClick={onCancel} disabled={loading}>
              {t("app.cancel")}
            </Button>
            <Button onClick={onSubmit} disabled={loading || !folderName.trim()}>
              {loading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <span>{t("app.save")}</span>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
