"use client";

import React, { useMemo, useState, useEffect, useRef } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  FileIcon,
  Upload,
  FolderPlus,
  Loader2,
  Download,
  Lock,
  Trash2,
  FolderInput,
} from "lucide-react";
import type { ApplicationFile, ApplicationFolder, Database, Room } from "@/lib/types";
import { fetchAndDecryptFile } from "@/lib/encryption";
import { createSPASassClientAuthenticated as createSPASassClient } from "@/lib/supabase/client";
import FolderItem from "@/components/FolderItem";
import CreateFolderDialog from "@/components/CreateFolderDialog";
import RenameFolderDialog from "@/components/RenameFolderDialog";
import FileList from "@/components/FileList";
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
import { useTranslation } from "react-i18next";
import { useGlobal, ROLES } from "@/lib/context/GlobalContext";
import JSZip from "jszip";

type Application = Database["public"]["Tables"]["applications"]["Row"];
type RoomType = "my_space" | "public_space" | "admin_space";

type ApplicationDocumentsProps = {
  application: Application;
  userId: string;
  files: ApplicationFile[];
  folders: ApplicationFolder[];
  canUpload: boolean;
  canEdit: boolean;
  roomType: RoomType;
  participantId?: string | null;
  roomTitle?: string;
  onFilesChange: (files: ApplicationFile[]) => void;
  onFoldersChange: (folders: ApplicationFolder[]) => void;
  onError: (error: string) => void;
  onSuccess: (message: string) => void;
  renderFileActions: (file: ApplicationFile) => React.ReactNode;
  formatDate: (value: string | null | undefined) => string;
  formatFileSize: (size: number | undefined) => string;
  onReload: () => Promise<void>;
  onFileRowClick?: (file: ApplicationFile) => void;
  canDeleteFile?: (file: ApplicationFile) => boolean;
};

export default function ApplicationDocuments({
  application,
  userId,
  files,
  folders,
  canUpload,
  canEdit,
  roomType,
  participantId: participantIdProp,
  roomTitle,
  onFilesChange,
  onFoldersChange,
  onError,
  onSuccess,
  renderFileActions,
  formatDate,
  formatFileSize,
  onReload,
  onFileRowClick,
  canDeleteFile,
}: ApplicationDocumentsProps) {
  const { t } = useTranslation();
  const { user } = useGlobal();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null);
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    new Set()
  );
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploadTotal, setUploadTotal] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [dropTargetFolderId, setDropTargetFolderId] = useState<string | null>(null);
  const dropZoneRef = useRef<HTMLDivElement>(null);
  const [createFolderDialogOpen, setCreateFolderDialogOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [createFolderLoading, setCreateFolderLoading] = useState(false);
  const [folderParentId, setFolderParentId] = useState<string | null>(null);
  const [deleteFolderDialogOpen, setDeleteFolderDialogOpen] = useState(false);
  const [folderPendingDeletion, setFolderPendingDeletion] =
    useState<ApplicationFolder | null>(null);
  const [deleteFolderLoading, setDeleteFolderLoading] = useState(false);
  const [renameFolderDialogOpen, setRenameFolderDialogOpen] = useState(false);
  const [folderToRename, setFolderToRename] =
    useState<ApplicationFolder | null>(null);
  const [renameFolderName, setRenameFolderName] = useState("");
  const [renameFolderLoading, setRenameFolderLoading] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [currentParticipantId, setCurrentParticipantId] = useState<string | null>(null);
  const [selectedFileIds, setSelectedFileIds] = useState<string[]>([]);
  const [bulkMoveOpen, setBulkMoveOpen] = useState(false);
  const [bulkMoveTargetFolderId, setBulkMoveTargetFolderId] = useState<string | null>(null);
  const [bulkMoveLoading, setBulkMoveLoading] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [bulkDeleteLoading, setBulkDeleteLoading] = useState(false);
  const [bulkDownloadLoading, setBulkDownloadLoading] = useState(false);
  const [folderToMove, setFolderToMove] = useState<ApplicationFolder | null>(null);
  const [folderMoveDialogOpen, setFolderMoveDialogOpen] = useState(false);
  const [folderMoveTargetParentId, setFolderMoveTargetParentId] = useState<
    string | null
  >(null);
  const [folderMoveLoading, setFolderMoveLoading] = useState(false);

  useEffect(() => {
    setSelectedFileIds([]);
  }, [roomType, participantIdProp]);

  useEffect(() => {
    void loadRooms();
  }, [application.id, userId]);

  const loadRooms = async () => {
    try {
      setLoadingRooms(true);
      const supabase = await createSPASassClient();
      const { data, error } = await supabase.getApplicationRooms(application.id);

      if (error) throw error;

      let availableRooms = data || [];

      availableRooms = availableRooms.filter(
        (room) => room.room_type !== "required_documents"
      );

      if (user?.role === ROLES.CUSTOMER) {
        availableRooms = availableRooms.filter(
          (room) => room.room_type !== "admin_space"
        );
      }
      
      const { data: participants } = await supabase.getApplicationParticipants(application.id);
      const currentParticipant = participants?.find(
        (p: any) => p.profile_id === userId
      );
      if (currentParticipant) {
        setCurrentParticipantId(currentParticipant.id);
      }

      setRooms(availableRooms);
    } catch (err) {
      console.error("Failed to load rooms", err);
    } finally {
      setLoadingRooms(false);
    }
  };

  const getTargetRoomIds = (): string[] => {
    const targetParticipantId = participantIdProp ?? currentParticipantId;
    if (roomType === "my_space" && targetParticipantId) {
      return rooms
        .filter((room) => room.room_type === roomType && room.participant_id === targetParticipantId)
        .map((room) => room.id);
    }
    return rooms
      .filter((room) => room.room_type === roomType)
      .map((room) => room.id);
  };

  const doUpload = async (
    file: File,
    folderId?: string | null,
    onProgress?: (percent: number) => void
  ): Promise<ApplicationFile | null> => {
    const supabase = await createSPASassClient();
    let roomIds = getTargetRoomIds();
    if (roomIds.length === 0) {
      await loadRooms();
      roomIds = getTargetRoomIds();
    }
    const targetRoomId = roomIds[0] || null;
    const { data, error } = await supabase.uploadApplicationFile(
      application.id,
      userId,
      file,
      folderId,
      targetRoomId,
      onProgress
    );
    if (error) throw error;
    return data ?? null;
  };

  const handleFilesUpload = async (
    fileList: File[],
    folderId?: string | null
  ) => {
    if (!application.id || !userId) {
      onError(t("app.missingUserOrApplicationContext"));
      return;
    }
    if (loadingRooms) {
      onError(t("app.pleaseWaitForRoomsToLoad"));
      return;
    }
    if (fileList.length === 0) return;

    try {
      setUploading(true);
      setUploadProgress(0);
      setUploadTotal(fileList.length);
      onError("");
      onSuccess("");

      let completed = 0;
      const uploaded: ApplicationFile[] = [];
      for (const file of fileList) {
        const onProgress =
          fileList.length === 1
            ? (p: number) => setUploadProgress(p)
            : undefined;
        const data = await doUpload(file, folderId, onProgress);
        if (data) uploaded.push(data);
        completed++;
        setUploadProgress((completed / fileList.length) * 100);
      }

      if (uploaded.length > 0) {
        onFilesChange([...uploaded, ...files]);
        onSuccess(t("app.documentUploadedSuccessfully"));
        await onReload();
      }
    } catch (err) {
      console.error("Document upload failed", err);
      const message =
        err instanceof Error ? err.message : t("app.failedToUploadDocument");
      onError(message);
    } finally {
      setUploading(false);
      setUploadProgress(null);
      setUploadTotal(0);
    }
  };

  const handleFileInputChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const selectedFiles = event.target.files;
    if (selectedFiles?.length) {
      void handleFilesUpload(Array.from(selectedFiles), selectedFolderId);
    }
    event.target.value = "";
  };

  const handleDrop = (e: React.DragEvent, folderId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    setDropTargetFolderId(null);
    const droppedFiles = Array.from(e.dataTransfer.files);
    if (droppedFiles.length > 0) {
      void handleFilesUpload(droppedFiles, folderId);
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!dropZoneRef.current?.contains(e.relatedTarget as Node)) {
      setIsDragging(false);
      setDropTargetFolderId(null);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleCreateFolder = async () => {
    if (!application.id || !userId || !newFolderName.trim()) {
      return;
    }

    if (loadingRooms) {
      onError("Please wait for rooms to load");
      return;
    }

    try {
      setCreateFolderLoading(true);
      onError("");
      onSuccess("");

      const supabase = await createSPASassClient();
      
      let roomIds = getTargetRoomIds();
      if (roomIds.length === 0) {
        await loadRooms();
        roomIds = getTargetRoomIds();
      }
      
      const targetRoomId = roomIds[0] || null;
      
      const { data, error: createError } = await supabase.createFolder(
        application.id,
        newFolderName.trim(),
        userId,
        folderParentId,
        targetRoomId
      );

      if (createError) {
        throw createError;
      }

      if (data) {
        onFoldersChange([...folders, data]);
        onSuccess(t("app.folderCreatedSuccessfully"));
        setCreateFolderDialogOpen(false);
        setNewFolderName("");
        setFolderParentId(null);
        if (folderParentId) {
          setExpandedFolders((prev) => new Set(prev).add(folderParentId));
        }
      }
    } catch (err) {
      console.error("Folder creation failed", err);
      const message =
        err instanceof Error ? err.message : t("app.failedToCreateFolder");
      onError(message);
    } finally {
      setCreateFolderLoading(false);
    }
  };

  const getAllSubfolderIds = (folderId: string): string[] => {
    const subfolderIds: string[] = [folderId];
    const findSubfolders = (parentId: string) => {
      const children = folders.filter((f) => f.parent_id === parentId);
      children.forEach((child) => {
        subfolderIds.push(child.id);
        findSubfolders(child.id);
      });
    };
    findSubfolders(folderId);
    return subfolderIds;
  };

  const requestDeleteFolder = (folder: ApplicationFolder) => {
    setFolderPendingDeletion(folder);
    setDeleteFolderDialogOpen(true);
  };

  const requestRenameFolder = (folder: ApplicationFolder) => {
    setFolderToRename(folder);
    setRenameFolderName(folder.name);
    setRenameFolderDialogOpen(true);
  };

  const handleRenameFolder = async () => {
    if (!application?.id || !folderToRename || !renameFolderName.trim()) return;

    try {
      setRenameFolderLoading(true);
      onError("");
      onSuccess("");

      const response = await fetch(
        `/api/applications/${application.id}/folders/${folderToRename.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: renameFolderName.trim() }),
        }
      );

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body?.message || t("app.failedToRenameFolder"));
      }

      onFoldersChange(
        folders.map((f) =>
          f.id === folderToRename.id
            ? { ...f, name: renameFolderName.trim() }
            : f
        )
      );
      onSuccess(t("app.folderRenamedSuccessfully"));
      setRenameFolderDialogOpen(false);
      setFolderToRename(null);
      setRenameFolderName("");
      await onReload();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t("app.failedToRenameFolder");
      onError(message);
    } finally {
      setRenameFolderLoading(false);
    }
  };

  const handleDeleteFolder = async () => {
    if (!application.id || !folderPendingDeletion) return;

    try {
      setDeleteFolderLoading(true);
      onError("");
      onSuccess("");

      const response = await fetch(
        `/api/applications/${application.id}/folders/${folderPendingDeletion.id}`,
        {
          method: "DELETE",
        }
      );

      if (!response.ok) {
        const body = await response.json();
        throw new Error(body?.message || t("app.failedToDeleteFolder"));
      }

      const allFolderIds = getAllSubfolderIds(folderPendingDeletion.id);
      const allFileIds = files
        .filter((f) => f.folder_id && allFolderIds.includes(f.folder_id))
        .map((f) => f.id);

      onFoldersChange(folders.filter((f) => !allFolderIds.includes(f.id)));
      onFilesChange(files.filter((f) => !allFileIds.includes(f.id)));
      onSuccess(t("app.folderDeletedSuccessfully"));
      setDeleteFolderDialogOpen(false);
      setFolderPendingDeletion(null);
      await onReload();
    } catch (err) {
      console.error("Folder deletion failed", err);
      const message =
        err instanceof Error ? err.message : t("app.failedToDeleteFolder");
      onError(message);
    } finally {
      setDeleteFolderLoading(false);
    }
  };

  const toggleFolder = (folderId: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) {
        next.delete(folderId);
      } else {
        next.add(folderId);
      }
      return next;
    });
  };

  const getFolderTree = () => {
    const filteredFolders = getFilteredFolders();
    const folderMap = new Map<
      string,
      ApplicationFolder & { children: ApplicationFolder[] }
    >();
    const rootFolders: (ApplicationFolder & {
      children: ApplicationFolder[];
    })[] = [];

    filteredFolders.forEach((folder) => {
      folderMap.set(folder.id, { ...folder, children: [] });
    });

    filteredFolders.forEach((folder) => {
      const folderWithChildren = folderMap.get(folder.id)!;
      if (folder.parent_id) {
        const parent = folderMap.get(folder.parent_id);
        if (parent) {
          parent.children.push(folderWithChildren);
        }
      } else {
        rootFolders.push(folderWithChildren);
      }
    });

    return rootFolders;
  };

  const getFilesInFolder = (folderId: string | null) => {
    const filteredFiles = getFilteredFiles();
    return filteredFiles.filter((file) => file.folder_id === folderId);
  };

  const getFilteredFolders = () => {
    const roomIds = getTargetRoomIds();

    if (roomType === "public_space") {
      if (roomIds.length === 0) {
        return folders.filter((folder) => folder.room_id === null);
      }
      return folders.filter(
        (folder) =>
          folder.room_id === null ||
          (folder.room_id && roomIds.includes(folder.room_id))
      );
    }

    if (roomIds.length === 0) {
      return [];
    }

    return folders.filter(
      (folder) => folder.room_id && roomIds.includes(folder.room_id)
    );
  };

  const getFilteredFiles = () => {
    const roomIds = getTargetRoomIds();

    if (roomType === "public_space") {
      if (roomIds.length === 0) {
        return files.filter((file) => file.room_id === null);
      }
      return files.filter(
        (file) =>
          file.room_id === null ||
          (file.room_id && roomIds.includes(file.room_id))
      );
    }

    if (roomIds.length === 0) {
      return [];
    }

    return files.filter(
      (file) => file.room_id && roomIds.includes(file.room_id)
    );
  };

  const folderPathMap = useMemo(() => {
    const map = new Map<string, string>();
    const byId = new Map<string, ApplicationFolder>();
    folders.forEach((f) => {
      byId.set(f.id, f);
    });
    const buildPath = (folderId: string): string => {
      const existing = map.get(folderId);
      if (existing) return existing;
      const folder = byId.get(folderId);
      if (!folder) return "";
      if (!folder.parent_id) {
        map.set(folderId, folder.name);
        return folder.name;
      }
      const parentPath = buildPath(folder.parent_id);
      const fullPath = parentPath ? `${parentPath}/${folder.name}` : folder.name;
      map.set(folderId, fullPath);
      return fullPath;
    };
    folders.forEach((f) => {
      buildPath(f.id);
    });
    return map;
  }, [folders]);

  const handleDownloadAll = async () => {
    const filteredFiles = getFilteredFiles();
    if (!application.id || filteredFiles.length === 0) return;

    try {
      setDownloadingAll(true);
      onError("");
      onSuccess("");

      const zip = new JSZip();

      for (const file of filteredFiles) {
        const signedUrlResponse = await fetch(
          `/api/applications/${application.id}/files/${file.id}/signed-url`,
          {
            method: "POST",
          }
        );

        if (!signedUrlResponse.ok) {
          const body = await signedUrlResponse.json().catch(() => null);
          throw new Error(
            body?.message || t("app.unableToGenerateDownloadLink")
          );
        }

        const { url } = (await signedUrlResponse.json()) as { url: string };
        const blobUrl = await fetchAndDecryptFile(
          url,
          application.id,
          file.metadata as { encrypted?: boolean } | null
        );
        const fileResponse = await fetch(blobUrl);

        if (!fileResponse.ok) {
          throw new Error(t("app.failedToDownloadDocument"));
        }

        const arrayBuffer = await fileResponse.arrayBuffer();
        URL.revokeObjectURL(blobUrl);
        const folderPath = file.folder_id
          ? folderPathMap.get(file.folder_id) || ""
          : "";
        const path = folderPath ? `${folderPath}/${file.file_name}` : file.file_name;
        zip.file(path, arrayBuffer);
      }

      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${application.title}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      onSuccess(t("app.downloadAllDocumentsSuccess"));
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t("app.failedToDownloadDocument");
      onError(message);
    } finally {
      setDownloadingAll(false);
    }
  };

  const toggleFileSelected = (fileId: string) => {
    setSelectedFileIds((prev) =>
      prev.includes(fileId) ? prev.filter((id) => id !== fileId) : [...prev, fileId]
    );
  };

  const filteredFiles = getFilteredFiles();
  const filteredFolders = getFilteredFolders();
  const selectedInView = filteredFiles.filter((f) =>
    selectedFileIds.includes(f.id)
  );

  const folderMovePathOptions = useMemo(() => {
    if (!folderToMove) return [];
    const ex = new Set(getAllSubfolderIds(folderToMove.id));
    const roomKey = folderToMove.room_id ?? null;
    const sameRoom = folders.filter(
      (f) =>
        (f.room_id ?? null) === (roomKey ?? null) && !ex.has(f.id)
    );
    const byId = new Map(sameRoom.map((f) => [f.id, f]));
    const getPath = (f: ApplicationFolder): string => {
      if (!f.parent_id) return f.name;
      const parent = byId.get(f.parent_id);
      return parent ? `${getPath(parent)} / ${f.name}` : f.name;
    };
    return sameRoom
      .sort((a, b) => getPath(a).localeCompare(getPath(b)))
      .map((f) => ({ ...f, path: getPath(f) }));
  }, [folders, folderToMove]);

  const bulkMovePathOptions = useMemo(() => {
    const sel = filteredFiles.filter((f) => selectedFileIds.includes(f.id));
    if (sel.length === 0) return [];
    const roomKey = sel[0].room_id ?? null;
    const sameRoom = folders.filter(
      (f) => (f.room_id ?? null) === (roomKey ?? null)
    );
    const byId = new Map(sameRoom.map((f) => [f.id, f]));
    const getPath = (f: ApplicationFolder): string => {
      if (!f.parent_id) return f.name;
      const parent = byId.get(f.parent_id);
      return parent ? `${getPath(parent)} / ${f.name}` : f.name;
    };
    return sameRoom
      .sort((a, b) => getPath(a).localeCompare(getPath(b)))
      .map((f) => ({ ...f, path: getPath(f) }));
  }, [folders, filteredFiles, selectedFileIds]);

  const handleBulkDownloadSelected = async () => {
    const sel = filteredFiles.filter((f) => selectedFileIds.includes(f.id));
    if (!application.id || sel.length === 0) return;

    try {
      setBulkDownloadLoading(true);
      onError("");
      onSuccess("");

      const zip = new JSZip();

      for (const file of sel) {
        const signedUrlResponse = await fetch(
          `/api/applications/${application.id}/files/${file.id}/signed-url`,
          {
            method: "POST",
          }
        );

        if (!signedUrlResponse.ok) {
          const body = await signedUrlResponse.json().catch(() => null);
          throw new Error(
            body?.message || t("app.unableToGenerateDownloadLink")
          );
        }

        const { url } = (await signedUrlResponse.json()) as { url: string };
        const blobUrl = await fetchAndDecryptFile(
          url,
          application.id,
          file.metadata as { encrypted?: boolean } | null
        );
        const fileResponse = await fetch(blobUrl);

        if (!fileResponse.ok) {
          throw new Error(t("app.failedToDownloadDocument"));
        }

        const arrayBuffer = await fileResponse.arrayBuffer();
        URL.revokeObjectURL(blobUrl);
        const folderPath = file.folder_id
          ? folderPathMap.get(file.folder_id) || ""
          : "";
        const path = folderPath ? `${folderPath}/${file.file_name}` : file.file_name;
        zip.file(path, arrayBuffer);
      }

      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${application.title}.zip`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setSelectedFileIds([]);
      onSuccess(t("app.downloadAllDocumentsSuccess"));
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t("app.failedToDownloadDocument");
      onError(message);
    } finally {
      setBulkDownloadLoading(false);
    }
  };

  const handleBulkMoveApply = async () => {
    const sel = filteredFiles.filter((f) => selectedFileIds.includes(f.id));
    if (!application.id || sel.length === 0) return;

    try {
      setBulkMoveLoading(true);
      onError("");
      onSuccess("");

      for (const file of sel) {
        const response = await fetch(
          `/api/applications/${application.id}/files/${file.id}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ folderId: bulkMoveTargetFolderId }),
          }
        );

        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body?.message || t("app.failedToMoveDocument"));
        }
      }

      onFilesChange(
        files.map((f) =>
          sel.some((s) => s.id === f.id)
            ? { ...f, folder_id: bulkMoveTargetFolderId }
            : f
        )
      );
      setSelectedFileIds([]);
      setBulkMoveOpen(false);
      onSuccess(t("app.documentMovedSuccessfully"));
      await onReload();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t("app.failedToMoveDocument");
      onError(message);
    } finally {
      setBulkMoveLoading(false);
    }
  };

  const handleBulkDeleteApply = async () => {
    const sel = filteredFiles.filter((f) => selectedFileIds.includes(f.id));
    const deletable = canDeleteFile ? sel.filter(canDeleteFile) : [];
    if (!application.id || deletable.length === 0) return;

    try {
      setBulkDeleteLoading(true);
      onError("");
      onSuccess("");

      for (const file of deletable) {
        const response = await fetch(
          `/api/applications/${application.id}/files/${file.id}`,
          {
            method: "DELETE",
          }
        );

        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          throw new Error(body?.message || t("app.failedToDeleteDocument"));
        }
      }

      onFilesChange(files.filter((f) => !deletable.some((d) => d.id === f.id)));
      setSelectedFileIds([]);
      setBulkDeleteOpen(false);
      onSuccess(t("app.documentDeletedSuccessfully"));
      await onReload();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t("app.failedToDeleteDocument");
      onError(message);
    } finally {
      setBulkDeleteLoading(false);
    }
  };

  const requestMoveFolder = (folder: ApplicationFolder) => {
    setFolderToMove(folder);
    setFolderMoveTargetParentId(folder.parent_id);
    setFolderMoveDialogOpen(true);
  };

  const handleFolderMoveApply = async () => {
    if (!application.id || !folderToMove) return;

    try {
      setFolderMoveLoading(true);
      onError("");
      onSuccess("");

      const response = await fetch(
        `/api/applications/${application.id}/folders/${folderToMove.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ parentId: folderMoveTargetParentId }),
        }
      );

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body?.message || t("app.failedToMoveFolder"));
      }

      onFoldersChange(
        folders.map((f) =>
          f.id === folderToMove.id
            ? { ...f, parent_id: folderMoveTargetParentId }
            : f
        )
      );
      setFolderMoveDialogOpen(false);
      setFolderToMove(null);
      onSuccess(t("app.folderMovedSuccessfully"));
      await onReload();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t("app.failedToMoveFolder");
      onError(message);
    } finally {
      setFolderMoveLoading(false);
    }
  };

  return (
    <>
      <Card>
        <CardHeader className="flex flex-col gap-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between w-full">
          <div className="flex flex-col gap-1">
            <CardTitle className="text-base flex items-center gap-2">
              <Lock className="h-4 w-4 text-green-600" />
              {roomTitle ??
                (roomType === "my_space"
                  ? t("app.myDocuments")
                  : roomType === "public_space"
                  ? t("app.sharedDocuments")
                  : t("app.adminDocuments"))}
            </CardTitle>
            <p className="text-xs text-muted-foreground font-normal">
              {t("app.filesEncryptedForSecurity")}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {filteredFiles.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleDownloadAll()}
                disabled={downloadingAll}
              >
                {downloadingAll && (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                )}
                {!downloadingAll && <Download className="h-4 w-4 mr-2" />}
                {downloadingAll
                  ? t("app.decrypting")
                  : t("app.downloadAllDocuments")}
              </Button>
            )}
            {(canEdit || canUpload) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setFolderParentId(null);
                  setCreateFolderDialogOpen(true);
                }}
              >
                <FolderPlus className="h-4 w-4 mr-2" />
                {t("app.newFolder")}
              </Button>
            )}
            {canUpload && (
              <label className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted cursor-pointer transition-colors">
                <Upload className="h-4 w-4" />
                {uploading ? t("app.uploadingAndEncrypting") : t("app.upload")}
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
          </div>
          {selectedFileIds.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 w-full justify-end border-t border-border pt-3 mt-1">
              <span className="text-sm text-muted-foreground mr-auto">
                {t("app.nFilesSelected", { count: selectedFileIds.length })}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedFileIds([])}
              >
                {t("app.clearSelection")}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleBulkDownloadSelected()}
                disabled={bulkDownloadLoading}
              >
                {bulkDownloadLoading ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Download className="h-4 w-4 mr-2" />
                )}
                {t("app.download")}
              </Button>
              {canEdit && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const sel = filteredFiles.filter((f) =>
                      selectedFileIds.includes(f.id)
                    );
                    setBulkMoveTargetFolderId(sel[0]?.folder_id ?? null);
                    setBulkMoveOpen(true);
                  }}
                >
                  <FolderInput className="h-4 w-4 mr-2" />
                  {t("app.move")}
                </Button>
              )}
              {canDeleteFile &&
                selectedInView.some((f) => canDeleteFile(f)) && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-red-600 border-red-200 hover:bg-red-50"
                    onClick={() => setBulkDeleteOpen(true)}
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    {t("app.delete")}
                  </Button>
                )}
            </div>
          )}
        </CardHeader>
        <CardContent
          ref={dropZoneRef}
          className={`relative space-y-4 transition-colors ${canUpload && isDragging ? "rounded-lg border-2 border-dashed border-primary bg-primary/5" : ""}`}
          onDragEnter={canUpload ? handleDragEnter : undefined}
          onDragOver={canUpload ? handleDragOver : undefined}
          onDragLeave={canUpload ? handleDragLeave : undefined}
          onDrop={canUpload ? (e) => handleDrop(e, null) : undefined}
        >
          {canUpload && isDragging && (filteredFiles.length > 0 || filteredFolders.length > 0) && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-primary bg-primary/10 pointer-events-none">
              <Upload className="h-12 w-12 text-primary" />
              <p className="text-sm font-medium text-primary">
                {dropTargetFolderId
                  ? t("app.dropToFolder", {
                      name:
                        folders.find((f) => f.id === dropTargetFolderId)
                          ?.name ?? "",
                    })
                  : t("app.dropFilesHere")}
              </p>
              <p className="text-xs text-muted-foreground">
                {t("app.filesWillBeEncrypted")}
              </p>
            </div>
          )}
          {uploading && uploadProgress !== null && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>{t("app.uploadingAndEncrypting")}</span>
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
          {filteredFiles.length === 0 && filteredFolders.length === 0 ? (
            <div
              className={`flex flex-col items-center justify-center gap-4 rounded-md border border-dashed p-12 text-center transition-colors ${
                canUpload && isDragging
                  ? "border-primary bg-primary/5"
                  : "border-muted-foreground/25"
              }`}
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
                <FileIcon className="h-8 w-8 text-muted-foreground/60" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-gray-900">
                  {t("app.noDocumentsUploadedYet")}
                </p>
                {canUpload && (
                  <p className="text-xs text-muted-foreground">
                    {isDragging
                      ? t("app.dropFilesHere")
                      : t("app.uploadAndManageDocuments")}
                  </p>
                )}
              </div>
              {canUpload && (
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
              <FileList
                files={getFilesInFolder(null)}
                renderFileActions={renderFileActions}
                formatDate={formatDate}
                formatFileSize={formatFileSize}
                t={t}
                onFileRowClick={onFileRowClick}
                selectedFileIds={selectedFileIds}
                onToggleFileSelected={toggleFileSelected}
              />
              {getFolderTree().map((folder) => (
                <FolderItem
                  key={folder.id}
                  folder={folder}
                  files={filteredFiles}
                  folders={filteredFolders}
                  expandedFolders={expandedFolders}
                  selectedFolderId={selectedFolderId}
                  onToggleFolder={toggleFolder}
                  onSelectFolder={setSelectedFolderId}
                  onUploadToFolder={(folderId) => {
                    setSelectedFolderId(folderId);
                    const input = document.createElement("input");
                    input.type = "file";
                    input.multiple = true;
                    input.onchange = (e) => {
                      const fileList = (e.target as HTMLInputElement).files;
                      if (fileList?.length) {
                        void handleFilesUpload(Array.from(fileList), folderId);
                      }
                    };
                    input.click();
                  }}
                  onCreateSubFolder={(parentId) => {
                    setFolderParentId(parentId);
                    setCreateFolderDialogOpen(true);
                  }}
                  onDeleteFolder={requestDeleteFolder}
                  onRenameFolder={canEdit ? requestRenameFolder : undefined}
                  onMoveFolder={canEdit ? requestMoveFolder : undefined}
                  renderFileActions={renderFileActions}
                  formatDate={formatDate}
                  formatFileSize={formatFileSize}
                  canEdit={canEdit}
                  canUpload={canUpload}
                  dropTargetFolderId={dropTargetFolderId}
                  onFolderDragEnter={(id) => setDropTargetFolderId(id)}
                  onFolderDragLeave={() => setDropTargetFolderId(null)}
                  onFolderDrop={(e, folderId) => {
                    e.stopPropagation();
                    handleDrop(e, folderId);
                  }}
                  t={t}
                  onFileRowClick={onFileRowClick}
                  selectedFileIds={selectedFileIds}
                  onToggleFileSelected={toggleFileSelected}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={bulkMoveOpen} onOpenChange={setBulkMoveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("app.moveDocument")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t("app.moveDocumentsBulkCount", {
                count: selectedInView.length,
              })}
            </p>
            <div className="space-y-2">
              <label className="text-sm font-medium">
                {t("app.destinationFolder")}
              </label>
              <select
                value={bulkMoveTargetFolderId ?? ""}
                onChange={(e) =>
                  setBulkMoveTargetFolderId(e.target.value || null)
                }
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="">{t("app.root")}</option>
                {bulkMovePathOptions.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.path}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <Button
              variant="outline"
              onClick={() => setBulkMoveOpen(false)}
              disabled={bulkMoveLoading}
            >
              {t("app.cancel")}
            </Button>
            <Button
              onClick={() => void handleBulkMoveApply()}
              disabled={bulkMoveLoading}
              className="bg-primary-600 text-white hover:bg-primary-700"
            >
              {bulkMoveLoading && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {t("app.move")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={folderMoveDialogOpen}
        onOpenChange={(open) => {
          setFolderMoveDialogOpen(open);
          if (!open) setFolderToMove(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("app.moveFolder")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {folderToMove && (
              <>
                <p className="text-sm text-muted-foreground">
                  {t("app.selectDestinationForFolder")}: {folderToMove.name}
                </p>
                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    {t("app.parentFolder")}
                  </label>
                  <select
                    value={folderMoveTargetParentId ?? ""}
                    onChange={(e) =>
                      setFolderMoveTargetParentId(e.target.value || null)
                    }
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="">{t("app.root")}</option>
                    {folderMovePathOptions.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.path}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <Button
              variant="outline"
              onClick={() => setFolderMoveDialogOpen(false)}
              disabled={folderMoveLoading}
            >
              {t("app.cancel")}
            </Button>
            <Button
              onClick={() => void handleFolderMoveApply()}
              disabled={folderMoveLoading}
              className="bg-primary-600 text-white hover:bg-primary-700"
            >
              {folderMoveLoading && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {t("app.move")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("app.deleteDocumentsBulkTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("app.deleteDocumentsBulkDescription", {
                count: canDeleteFile
                  ? selectedInView.filter(canDeleteFile).length
                  : 0,
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={bulkDeleteLoading}>
              {t("app.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleBulkDeleteApply()}
              className="bg-red-600 hover:bg-red-700"
              disabled={bulkDeleteLoading}
            >
              {bulkDeleteLoading && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {t("app.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CreateFolderDialog
        open={createFolderDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            setCreateFolderDialogOpen(false);
            setNewFolderName("");
            setFolderParentId(null);
            onError("");
          } else {
            setCreateFolderDialogOpen(true);
          }
        }}
        folderName={newFolderName}
        onFolderNameChange={setNewFolderName}
        loading={createFolderLoading}
        onSubmit={() => void handleCreateFolder()}
        onCancel={() => {
          setCreateFolderDialogOpen(false);
          setNewFolderName("");
          setFolderParentId(null);
        }}
        t={t}
      />

      <RenameFolderDialog
        open={renameFolderDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            setRenameFolderDialogOpen(false);
            setFolderToRename(null);
            setRenameFolderName("");
            onError("");
          } else {
            setRenameFolderDialogOpen(true);
          }
        }}
        folderName={renameFolderName}
        onFolderNameChange={setRenameFolderName}
        loading={renameFolderLoading}
        onSubmit={() => void handleRenameFolder()}
        onCancel={() => {
          setRenameFolderDialogOpen(false);
          setFolderToRename(null);
          setRenameFolderName("");
        }}
        t={t}
      />

      <AlertDialog
        open={deleteFolderDialogOpen}
        onOpenChange={setDeleteFolderDialogOpen}
      >
        <AlertDialogContent
          onKeyDown={(e) => {
            if (e.key === "Enter" && !deleteFolderLoading && folderPendingDeletion) {
              e.preventDefault();
              void handleDeleteFolder();
            }
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t("app.deleteFolder")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("app.deleteFolderConfirm", {
                name: folderPendingDeletion?.name || "",
              })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteFolderLoading}>
              {t("app.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDeleteFolder()}
              className="bg-red-600 hover:bg-red-700"
              disabled={deleteFolderLoading}
            >
              {deleteFolderLoading && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {t("app.delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
