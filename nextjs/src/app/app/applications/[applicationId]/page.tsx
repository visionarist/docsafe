"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { createSPASassClientAuthenticated as createSPASassClient } from "@/lib/supabase/client";
import { useGlobal, ROLES } from "@/lib/context/GlobalContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  Download,
  Eye,
  History,
  Loader2,
  Trash2,
  Edit,
  Archive,
  ArchiveRestore,
  UserPlus,
  X,
  MoreVertical,
  FolderInput,
  Mail,
} from "lucide-react";
import { InviteDialog } from "@/components/InviteDialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Database, ApplicationFile, ApplicationFolder, ActivityLogEntry } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { fetchAndDecryptFile } from "@/lib/encryption";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import ApplicationDocuments from "@/components/ApplicationDocuments";
import RequiredDocuments from "@/components/RequiredDocuments";
import ActivityLogList from "@/components/ActivityLogList";
import UsefulDocumentsInApp from "@/components/UsefulDocumentsInApp";

type Application = Database["public"]["Tables"]["applications"]["Row"];
type ApplicationCustomerInvitation = {
  id: string;
  email: string;
  created_at: string | null;
  accepted_at: string | null;
  participant_type?: string | null;
  contact_id?: string | null;
  profile_id?: string;
  contact?: { id: string; email: string; firstname: string | null; lastname: string | null; phone: string | null } | null;
  profile?: { id: string; email: string; fistname: string | null; lastname: string | null } | null;
};

type PreviewState = {
  file: ApplicationFile | null;
  url: string;
  loading: boolean;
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

function canPreviewFile(file: ApplicationFile) {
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

function retentionApproxEnd(
  archivedAt: string | null,
  months: number | null
): Date | null {
  if (!archivedAt || months == null) return null;
  const d = new Date(archivedAt);
  d.setMonth(d.getMonth() + months);
  return d;
}

function isOnOrAfterRetentionApproxEnd(
  archivedAt: string | null,
  months: number | null
): boolean {
  const end = retentionApproxEnd(archivedAt, months);
  if (!end) return false;
  const today = new Date();
  const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  const todayDay = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );
  return todayDay.getTime() >= endDay.getTime();
}

export default function ApplicationDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const applicationId = useMemo(() => {
    const raw = params?.applicationId;
    return Array.isArray(raw) ? raw[0] : raw;
  }, [params]);

  const { user, loading: userLoading } = useGlobal();
  const { t } = useTranslation();

  const [application, setApplication] = useState<Application | null>(null);
  const [files, setFiles] = useState<ApplicationFile[]>([]);
  const [folders, setFolders] = useState<ApplicationFolder[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewState, setPreviewState] = useState<PreviewState>({
    file: null,
    url: "",
    loading: false,
  });
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [filePendingDeletion, setFilePendingDeletion] =
    useState<ApplicationFile | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [updateLoading, setUpdateLoading] = useState(false);
  const [archiveDialogOpen, setArchiveDialogOpen] = useState(false);
  const [archiveRetentionMonths, setArchiveRetentionMonths] = useState("");
  const [statusActionLoading, setStatusActionLoading] = useState(false);
  const [deleteApplicationDialogOpen, setDeleteApplicationDialogOpen] =
    useState(false);
  const [deleteApplicationLoading, setDeleteApplicationLoading] =
    useState(false);
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteParticipantType, setInviteParticipantType] = useState<string>("");
  const [inviteContactId, setInviteContactId] = useState<string | null>(null);
  const [inviteFirstname, setInviteFirstname] = useState("");
  const [inviteLastname, setInviteLastname] = useState("");
  const [invitePhone, setInvitePhone] = useState("");
  const [customerInvitations, setCustomerInvitations] = useState<
    ApplicationCustomerInvitation[]
  >([]);
  const [cancelLoading, setCancelLoading] = useState<string | null>(null);
  const [removeLoading, setRemoveLoading] = useState<string | null>(null);
  const [resendLoading, setResendLoading] = useState<string | null>(null);
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [fileToMove, setFileToMove] = useState<ApplicationFile | null>(null);
  const [moveTargetFolderId, setMoveTargetFolderId] = useState<string | null>(null);
  const [moveLoading, setMoveLoading] = useState(false);
  const [fileMenuOpen, setFileMenuOpen] = useState<string | null>(null);
  const [activeRoomTab, setActiveRoomTab] = useState<string>("public_space");
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const [chatMessages, setChatMessages] = useState<
    Array<{
      id: string;
      sender_id: string;
      content: string;
      created_at: string;
      sender?: { fistname: string | null; lastname: string | null; email: string } | null;
    }>
  >([]);
  const [chatNewMessage, setChatNewMessage] = useState("");
  const [chatSendLoading, setChatSendLoading] = useState(false);
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>([]);

  const canUpload = Boolean(user?.id);
  const canEdit = user?.role === ROLES.ADMIN || user?.role === ROLES.ADVISOR;
  const canDeleteApplication = Boolean(
    application &&
      user?.id &&
      (user.role === ROLES.ADMIN ||
        user.role === ROLES.ADVISOR ||
        application.owner_id === user.id)
  );
  const showDeleteAfterRetentionEnd = useMemo(() => {
    if (
      !application ||
      application.status !== "archived" ||
      !canDeleteApplication
    ) {
      return false;
    }
    const retentionEnd = retentionApproxEnd(
      application.archived_at,
      application.retention_months
    );
    if (!retentionEnd) return false;
    return isOnOrAfterRetentionApproxEnd(
      application.archived_at,
      application.retention_months
    );
  }, [application, canDeleteApplication]);
  const showActivityLog =
    user?.role === ROLES.ADMIN || user?.role === ROLES.ADVISOR;
  const isCurrentUserParticipant = customerInvitations.some(
    (invitation) => invitation.profile_id === user?.id
  );

  const roomTabs = useMemo(() => {
    const tabs: { id: string; roomType: "admin_space" | "public_space" | "my_space" | "useful_documents"; participantId?: string; label: string }[] = [];
    if (user?.role !== ROLES.CUSTOMER) {
      tabs.push({ id: "admin_space", roomType: "admin_space", label: t("app.adminRoom") });
    }
    tabs.push({ id: "public_space", roomType: "public_space", label: t("app.publicRoom") });
    tabs.push({ id: "useful_documents", roomType: "useful_documents", label: t("app.usefulDocuments") });
    if (isCurrentUserParticipant) {
      tabs.push({ id: "my_space", roomType: "my_space", label: t("app.myPersonalRoom") });
    }
    if (user?.role !== ROLES.CUSTOMER) {
      for (const inv of customerInvitations) {
        if (inv.profile_id === user?.id) continue;
        const fullName = inv.profile
          ? `${inv.profile.fistname || ""} ${inv.profile.lastname || ""}`.trim()
          : inv.contact
          ? `${inv.contact.firstname || ""} ${inv.contact.lastname || ""}`.trim()
          : "";
        const name = fullName || inv.email;
        tabs.push({ id: `my_space:${inv.id}`, roomType: "my_space", participantId: inv.id, label: t("app.participantsRoom", { name }) });
      }
    }
    return tabs;
  }, [user?.role, isCurrentUserParticipant, customerInvitations, t]);

  useEffect(() => {
    if (roomTabs.length > 0 && !roomTabs.some((tab) => tab.id === activeRoomTab)) {
      setActiveRoomTab(roomTabs[0].id);
    }
  }, [roomTabs, activeRoomTab]);

  const handleFilesChange = (newFiles: ApplicationFile[]) => {
    setFiles(newFiles);
  };

  const handleFoldersChange = (newFolders: ApplicationFolder[]) => {
    setFolders(newFolders);
  };
  const canDeleteFile = useCallback(
    (file: ApplicationFile) => {
      if (!user) return false;
      if (file.uploaded_by && file.uploaded_by === user.id) return true;
      return user.role === ROLES.ADMIN || user.role === ROLES.ADVISOR;
    },
    [user]
  );

  const loadData = useCallback(
    async (skipLoadingState = false) => {
      if (!applicationId) {
        return;
      }

      if (!skipLoadingState) {
        setLoading(true);
      }
      setLoadError("");
      try {
        const supabase = await createSPASassClient();
        const { data: appData, error: appError } =
          await supabase.getApplication(applicationId);
        if (appError) {
          throw appError;
        }

        if (!appData) {
          setLoadError(t("app.applicationNotFound"));
          setApplication(null);
          setFiles([]);
          return;
        }

        const { data: fileData, error: fileError } =
          await supabase.getApplicationFiles(applicationId);
        if (fileError) {
          throw fileError;
        }

        const { data: folderData, error: folderError } =
          await supabase.getApplicationFolders(applicationId);
        if (folderError) {
          throw folderError;
        }

        setApplication(appData);
        setFiles(fileData || []);
        setFolders(folderData || []);
        setEditTitle(appData.title || "");
        setEditDescription(appData.description || "");

        const { data: participantsData, error: participantsError } =
          await supabase.getApplicationParticipants(applicationId);

        if (participantsError) {
          throw participantsError;
        }

        const typedParticipants = (participantsData || []) as Array<{
          id: string;
          created_at: string | null;
          profile_id: string;
          contact_id: string | null;
          participant_type: string | null;
          profile: { id: string; email: string; fistname: string | null; lastname: string | null } | null;
          contact: { id: string; email: string; firstname: string | null; lastname: string | null; phone: string | null } | null;
        }>;

        const invitations: ApplicationCustomerInvitation[] = [];

        for (const participant of typedParticipants) {
          let email = "Unknown";
          let isActive = false;

          if (participant.profile) {
            email = participant.profile.email;
            const { data: orgProfile } = await supabase.getOrganizationProfileStatus(
              appData.organization_id,
              participant.profile_id
            );
            isActive = orgProfile?.status === "active";
          } else if (participant.contact) {
            email = participant.contact.email;
            isActive = true;
          }

          invitations.push({
            id: participant.id,
            email: email,
            created_at: participant.created_at,
            accepted_at: isActive ? participant.created_at : null,
            participant_type: participant.participant_type,
            contact_id: participant.contact_id,
            profile_id: participant.profile_id,
            contact: participant.contact,
            profile: participant.profile,
          });
        }

        setCustomerInvitations(invitations);
      } catch (err) {
        console.error("Failed to load application details", err);
        setLoadError(
          err instanceof Error
            ? err.message
            : t("app.failedToLoadApplicationDetails")
        );
      } finally {
        if (!skipLoadingState) {
          setLoading(false);
        }
      }
    },
    [applicationId]
  );

  const fetchActivityLogs = useCallback(async () => {
    if (!applicationId) return;
    const res = await fetch(`/api/applications/${applicationId}/activity`);
    if (res.ok) {
      const data = await res.json();
      setActivityLogs(data);
    }
  }, [applicationId]);

  useEffect(() => {
    if (applicationId) {
      loadData();
    }
  }, [applicationId, loadData]);

  useEffect(() => {
    if (!applicationId || !showActivityLog) {
      setActivityLogs([]);
      return;
    }
    fetchActivityLogs();
  }, [applicationId, fetchActivityLogs, showActivityLog]);

  const notifySuccess = useCallback(
    (msg: string) => {
      if (!msg) return;
      toast.success(msg);
      if (showActivityLog) void fetchActivityLogs();
    },
    [showActivityLog, fetchActivityLogs]
  );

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
        applicationId!,
        file.metadata as { encrypted?: boolean } | null
      );
      setPreviewState({ file, url, loading: false });
    } catch (err) {
      console.error("Preview generation failed", err);
      setPreviewOpen(false);
      setPreviewState({ file: null, url: "", loading: false });
      toast.error(
        err instanceof Error ? err.message : t("app.failedToGeneratePreview")
      );
    }
  };

  const handleDownload = async (file: ApplicationFile) => {
    try {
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
        applicationId!,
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
      toast.error(
        err instanceof Error ? err.message : t("app.failedToDownloadDocument")
      );
    }
  };

  const requestDelete = (file: ApplicationFile) => {
    setFileMenuOpen(null);
    setFilePendingDeletion(file);
    setDeleteDialogOpen(true);
  };

  const requestMove = (file: ApplicationFile) => {
    setFileMenuOpen(null);
    setFileToMove(file);
    setMoveTargetFolderId(file.folder_id);
    setMoveDialogOpen(true);
  };

  const handleMoveFile = async () => {
    if (!applicationId || !fileToMove) return;

    try {
      setMoveLoading(true);
      const response = await fetch(
        `/api/applications/${applicationId}/files/${fileToMove.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ folderId: moveTargetFolderId }),
        }
      );

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body?.message || t("app.failedToMoveDocument"));
      }

      setFiles((prev) =>
        prev.map((f) =>
          f.id === fileToMove.id
            ? { ...f, folder_id: moveTargetFolderId }
            : f
        )
      );
      notifySuccess(t("app.documentMovedSuccessfully"));
      setMoveDialogOpen(false);
      setFileToMove(null);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("app.failedToMoveDocument")
      );
    } finally {
      setMoveLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!filePendingDeletion || !applicationId) {
      setDeleteDialogOpen(false);
      setFilePendingDeletion(null);
      return;
    }

    try {
      setDeleteLoading(true);

      const response = await fetch(
        `/api/applications/${applicationId}/files/${filePendingDeletion.id}`,
        {
          method: "DELETE",
        }
      );

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body?.message || t("app.failedToDeleteDocument"));
      }

      setFiles((prev) =>
        prev.filter((file) => file.id !== filePendingDeletion.id)
      );
      notifySuccess(t("app.documentDeletedSuccessfully"));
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

  const handleStartEdit = () => {
    if (application) {
      setEditTitle(application.title || "");
      setEditDescription(application.description || "");
      setIsEditing(true);
    }
  };

  const handleCancelEdit = () => {
    if (application) {
      setEditTitle(application.title || "");
      setEditDescription(application.description || "");
    }
    setIsEditing(false);
  };

  const handleDialogOpenChange = (open: boolean) => {
    if (!open) {
      handleCancelEdit();
    }
  };

  const handleArchiveDialogOpenChange = (open: boolean) => {
    if (!open && statusActionLoading) {
      return;
    }
    setArchiveDialogOpen(open);
  };

  const handleMarkAsOpen = async () => {
    if (!applicationId || !application) {
      return;
    }
    if ((application.status || "open") === "open") {
      return;
    }

    try {
      setStatusActionLoading(true);

      const supabase = await createSPASassClient();
      const { data, error: updateError } = await supabase.updateApplication(
        applicationId,
        {
          status: "open",
          retention_months: null,
          archived_at: null,
          updated_at: new Date().toISOString(),
        }
      );

      if (updateError) {
        throw updateError;
      }

      if (data) {
        setApplication(data);
        notifySuccess(t("app.applicationUpdatedSuccessfully"));
      }
    } catch (err) {
      console.error("Failed to set application open", err);
      toast.error(
        err instanceof Error ? err.message : t("app.failedToUpdateApplication")
      );
    } finally {
      setStatusActionLoading(false);
    }
  };

  const handleConfirmArchive = async () => {
    if (!applicationId || !application) {
      return;
    }

    try {
      setStatusActionLoading(true);

      const raw = archiveRetentionMonths.trim();
      const months = raw === "" ? null : parseInt(raw, 10);
      if (months !== null && (Number.isNaN(months) || months < 1)) {
        toast.error(t("app.retentionMonthsInvalid"));
        setStatusActionLoading(false);
        return;
      }

      const supabase = await createSPASassClient();
      const payload: Database["public"]["Tables"]["applications"]["Update"] = {
        status: "archived",
        retention_months: months,
        updated_at: new Date().toISOString(),
      };
      if ((application.status || "open") !== "archived") {
        payload.archived_at = new Date().toISOString();
      }

      const { data, error: updateError } = await supabase.updateApplication(
        applicationId,
        payload
      );

      if (updateError) {
        throw updateError;
      }

      if (data) {
        setApplication(data);
        notifySuccess(t("app.applicationUpdatedSuccessfully"));
        setArchiveDialogOpen(false);
        setArchiveRetentionMonths("");
      }
    } catch (err) {
      console.error("Failed to archive application", err);
      toast.error(
        err instanceof Error ? err.message : t("app.failedToUpdateApplication")
      );
    } finally {
      setStatusActionLoading(false);
    }
  };

  const handleDeleteApplication = async () => {
    if (!applicationId) {
      return;
    }

    try {
      setDeleteApplicationLoading(true);

      const response = await fetch(`/api/applications/${applicationId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(
          body?.message || t("app.failedToDeleteApplication")
        );
      }

      toast.success(t("app.applicationDeletedSuccessfully"));
      router.push("/app");
    } catch (err) {
      console.error("Failed to delete application", err);
      toast.error(
        err instanceof Error
          ? err.message
          : t("app.failedToDeleteApplication")
      );
    } finally {
      setDeleteApplicationLoading(false);
      setDeleteApplicationDialogOpen(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!applicationId || !editTitle.trim()) {
      toast.error(t("app.titleIsRequired"));
      return;
    }
    if (!application) {
      return;
    }

    try {
      setUpdateLoading(true);

      const supabase = await createSPASassClient();
      const { data, error: updateError } = await supabase.updateApplication(
        applicationId,
        {
          title: editTitle.trim(),
          description: editDescription.trim() || null,
          updated_at: new Date().toISOString(),
        }
      );

      if (updateError) {
        throw updateError;
      }

      if (data) {
        setApplication(data);
        notifySuccess(t("app.applicationUpdatedSuccessfully"));
        setIsEditing(false);
      }
    } catch (err) {
      console.error("Failed to update application", err);
      toast.error(
        err instanceof Error ? err.message : t("app.failedToUpdateApplication")
      );
    } finally {
      setUpdateLoading(false);
    }
  };

  const handleSendInvitation = async () => {
    if (!application || !application.organization_id || !inviteEmail.trim() || !inviteParticipantType) {
      return;
    }

    setInviteDialogOpen(false);
    const emailToSend = inviteEmail.trim();
    const participantTypeToSend = inviteParticipantType;
    const contactIdToSend = inviteContactId;
    const firstnameToSend = inviteFirstname.trim();
    const lastnameToSend = inviteLastname.trim();
    const phoneToSend = invitePhone.trim();
    setInviteEmail("");
    setInviteParticipantType("");
    setInviteContactId(null);
    setInviteFirstname("");
    setInviteLastname("");
    setInvitePhone("");

    try {
      setInviteLoading(true);

      const response = await fetch("/api/invitations/send", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: emailToSend,
          role: "customer",
          organizationId: application.organization_id,
          applicationId: application.id,
          participantType: participantTypeToSend,
          contactId: contactIdToSend,
          firstname: firstnameToSend,
          lastname: lastnameToSend,
          phone: phoneToSend,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || t("app.failedToSendInvitation"));
      }

      notifySuccess(t("app.invitationSentSuccessfully"));

      await loadData(true);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t("app.failedToSendInvitation");
      toast.error(message);
      setInviteEmail(emailToSend);
      setInviteParticipantType(participantTypeToSend);
      setInviteContactId(contactIdToSend);
      setInviteDialogOpen(true);
    } finally {
      setInviteLoading(false);
    }
  };

  const handleResendInvitation = async (invitationId: string) => {
    if (!applicationId) return;

    try {
      setResendLoading(invitationId);

      const response = await fetch("/api/invitations/resend-application", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          invitationId,
          applicationId,
        }),
      });

      if (!response.ok) {
        throw new Error(t("app.failedToResendInvitation"));
      }

      toast.success(t("app.invitationResentSuccessfully"));
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t("app.failedToResendInvitation");
      toast.error(message);
    } finally {
      setResendLoading(null);
    }
  };

  const handleCancelInvitation = async (invitationId: string) => {
    if (!applicationId) return;

    try {
      setCancelLoading(invitationId);

      const response = await fetch("/api/invitations/cancel", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          invitationId,
          applicationId,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || t("app.failedToCancelInvitation"));
      }

      toast.success(t("app.invitationCanceledSuccessfully"));
      await loadData();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t("app.failedToCancelInvitation");
      toast.error(message);
    } finally {
      setCancelLoading(null);
    }
  };

  const fetchChatMessages = useCallback(async () => {
    if (!applicationId) return;
    try {
      const res = await fetch(`/api/applications/${applicationId}/messages`);
      if (res.ok) {
        const data = await res.json();
        setChatMessages(data);
      }
    } catch {
      // ignore poll errors
    }
  }, [applicationId]);

  useEffect(() => {
    fetchChatMessages();
    const interval = setInterval(fetchChatMessages, 5000);
    return () => clearInterval(interval);
  }, [fetchChatMessages]);

  useEffect(() => {
    chatScrollRef.current?.scrollTo(0, chatScrollRef.current.scrollHeight);
  }, [chatMessages]);

  const handleSendChatMessage = async () => {
    if (!applicationId || !chatNewMessage.trim()) return;
    setChatSendLoading(true);
    try {
      const res = await fetch(`/api/applications/${applicationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: chatNewMessage.trim() }),
      });
      if (res.ok) {
        setChatNewMessage("");
        await fetchChatMessages();
      } else {
        const body = await res.json().catch(() => ({}));
        toast.error(body?.message || t("app.publicChatFailedToSend"));
      }
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : t("app.publicChatFailedToSend")
      );
    } finally {
      setChatSendLoading(false);
    }
  };

  const handleRemoveAccess = async (invitationId: string) => {
    if (!applicationId) return;

    try {
      setRemoveLoading(invitationId);

      const response = await fetch("/api/invitations/remove-access", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          invitationId,
          applicationId,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || t("app.failedToRemoveAccess"));
      }

      toast.success(t("app.accessRemovedSuccessfully"));
      await loadData();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : t("app.failedToRemoveAccess");
      toast.error(message);
    } finally {
      setRemoveLoading(null);
    }
  };

  const moveTargetFoldersWithPath = useMemo(() => {
    if (!fileToMove) return [];
    const sameRoom = folders.filter((f) => f.room_id === fileToMove.room_id);
    const byId = new Map(sameRoom.map((f) => [f.id, f]));
    const getPath = (f: ApplicationFolder): string => {
      if (!f.parent_id) return f.name;
      const parent = byId.get(f.parent_id);
      return parent ? `${getPath(parent)} / ${f.name}` : f.name;
    };
    return sameRoom
      .sort((a, b) => getPath(a).localeCompare(getPath(b)))
      .map((f) => ({ ...f, path: getPath(f) }));
  }, [folders, fileToMove]);

  const renderFileActions = (file: ApplicationFile) => {
    const menuOpen = fileMenuOpen === file.id;
    return (
      <div className="flex items-center gap-1 relative">
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setFileMenuOpen(menuOpen ? null : file.id)}
          title={t("app.actions")}
          className="h-8 w-8"
        >
          <MoreVertical className="h-4 w-4" />
        </Button>
        {menuOpen && (
          <>
            <div
              className="fixed inset-0 z-40"
              onClick={() => setFileMenuOpen(null)}
              aria-hidden="true"
            />
            <div className="absolute right-0 top-full mt-1 z-50 w-48 rounded-md border bg-white py-1 shadow-lg">
              <button
                type="button"
                onClick={() => {
                  setFileMenuOpen(null);
                  void handleDownload(file);
                }}
                className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-muted"
              >
                <Download className="h-4 w-4" />
                {t("app.download")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setFileMenuOpen(null);
                  void openPreviewDialog(file);
                }}
                disabled={!canPreviewFile(file)}
                className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Eye className="h-4 w-4" />
                {t("app.preview")}
              </button>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => requestMove(file)}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm hover:bg-muted"
                >
                  <FolderInput className="h-4 w-4" />
                  {t("app.move")}
                </button>
              )}
              {canDeleteFile(file) && (
                <button
                  type="button"
                  onClick={() => requestDelete(file)}
                  className="flex w-full items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                  {t("app.delete")}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  if (userLoading || loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  if (!applicationId) {
    return (
      <div className="space-y-6 p-6">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            {t("app.missingApplicationIdentifier")}
          </AlertDescription>
        </Alert>
        <Link href="/app">
          <Button variant="outline" size="icon">
            <ArrowLeft className="mr-2 h-4 w-4" />
          </Button>
        </Link>
      </div>
    );
  }

  if (loadError && !application) {
    return (
      <div className="space-y-6 p-6">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{loadError}</AlertDescription>
        </Alert>
        <Link href="/app">
          <Button variant="outline" size="icon">
            <ArrowLeft className="mr-2 h-4 w-4" />
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 relative">
      {inviteLoading && (
        <div className="absolute inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="flex flex-col items-center gap-3">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
            <p className="text-sm text-muted-foreground">
              {t("app.sendingInvitation")}
            </p>
          </div>
        </div>
      )}
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <Link href="/app">
            <Button variant="outline" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <h1 className="text-2xl font-semibold truncate">
                {application?.title}
              </h1>
              {application && (
                <span
                  className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    application.status === "archived"
                      ? "bg-amber-50 text-amber-800 border border-amber-200"
                      : "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  }`}
                >
                  {application.status === "archived"
                    ? t("app.applicationStatusArchived")
                    : t("app.applicationStatusOpen")}
                </span>
              )}
            </div>
            {application?.description && (
              <p className="text-sm text-muted-foreground line-clamp-2">
                {application.description}
              </p>
            )}
            {application?.status === "archived" &&
              retentionApproxEnd(
                application.archived_at,
                application.retention_months
              ) && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {t("app.retentionReviewApprox", {
                    date: retentionApproxEnd(
                      application.archived_at,
                      application.retention_months
                    )!.toLocaleDateString(),
                  })}
                </p>
              )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          {application && (
            <span className="inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs text-muted-foreground">
              <CalendarClock className="h-3.5 w-3.5" />
              {t("app.updated")} {formatDate(application.updated_at)}
            </span>
          )}
          {showDeleteAfterRetentionEnd && (
            <Button
              variant="outline"
              className="border-red-300 bg-red-50 text-red-800 hover:bg-red-100 hover:text-red-900 hover:border-red-400"
              onClick={() => setDeleteApplicationDialogOpen(true)}
              title={t("app.deleteApplication")}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              {t("app.deleteApplication")}
            </Button>
          )}
          {canEdit && (
            <>
              {(application?.status || "open") === "archived" ? (
                <Button
                  variant="outline"
                  disabled={statusActionLoading}
                  onClick={() => void handleMarkAsOpen()}
                  title={t("app.reopen")}
                  className="border-emerald-500/70 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 hover:text-emerald-950 hover:border-emerald-600"
                >
                  <ArchiveRestore className="mr-2 h-4 w-4" />
                  {t("app.reopen")}
                </Button>
              ) : (
                <Button
                  variant="outline"
                  disabled={statusActionLoading}
                  onClick={() => {
                    setArchiveRetentionMonths("");
                    setArchiveDialogOpen(true);
                  }}
                  title={t("app.archive")}
                  className="border-amber-500/70 bg-amber-50 text-amber-950 hover:bg-amber-100 hover:text-amber-950 hover:border-amber-600"
                >
                  <Archive className="mr-2 h-4 w-4" />
                  {t("app.archive")}
                </Button>
              )}
              <Button
                variant="outline"
                onClick={() => {
                  setInviteDialogOpen(true);
                }}
              >
                <UserPlus className="mr-2 h-4 w-4" />
                {t("app.inviteParticipant")}
              </Button>
              <Button
                variant="outline"
                size="icon"
                onClick={handleStartEdit}
                title={t("app.edit")}
              >
                <Edit className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>
      </div>

      {application && (
        <>
          {application.application_type_id && (
            <RequiredDocuments
              applicationId={application.id}
              userId={user!.id}
              onError={(msg) => {
                if (msg) toast.error(msg);
              }}
              onSuccess={notifySuccess}
              formatDate={formatDate}
              formatFileSize={formatFileSize}
            />
          )}
          {roomTabs.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-1 border-b border-gray-200">
                {roomTabs.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveRoomTab(tab.id)}
                    className={`px-4 py-2 text-sm font-medium transition-colors -mb-px ${
                      activeRoomTab === tab.id
                        ? "border-b-2 border-primary-600 text-primary-600"
                        : "text-muted-foreground hover:text-gray-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {(() => {
                const activeTab = roomTabs.find((tab) => tab.id === activeRoomTab);
                if (!activeTab) return null;
                if (activeTab.roomType === "useful_documents" && application?.organization_id) {
                  return (
                    <UsefulDocumentsInApp
                      organizationId={application.organization_id}
                    />
                  );
                }
                if (activeTab.roomType !== "useful_documents") {
                  return (
                    <ApplicationDocuments
                      application={application}
                      userId={user!.id}
                      files={files}
                      folders={folders}
                      canUpload={canUpload}
                      canEdit={canEdit}
                      roomType={activeTab.roomType}
                      participantId={activeTab.participantId}
                      roomTitle={activeTab.label}
                      onFilesChange={handleFilesChange}
                      onFoldersChange={handleFoldersChange}
                      onError={(msg) => {
                        if (msg) toast.error(msg);
                      }}
                      onSuccess={notifySuccess}
                      renderFileActions={renderFileActions}
                      formatDate={formatDate}
                      formatFileSize={formatFileSize}
                      onReload={async () => {
                        await loadData(true);
                      }}
                      onFileRowClick={(f) => {
                        if (canPreviewFile(f)) void openPreviewDialog(f);
                      }}
                      canDeleteFile={canDeleteFile}
                    />
                  );
                }
                return null;
              })()}
            </div>
          )}
        </>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {t("app.publicChat")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-3">
            <div
              ref={chatScrollRef}
              className="h-[220px] overflow-y-auto overflow-x-hidden rounded-lg border border-gray-200 p-3 space-y-2 flex flex-col"
            >
              {chatMessages.length === 0 ? (
                <div className="text-sm text-muted-foreground text-center py-6">
                  {t("app.publicChatNoMessages")}
                </div>
              ) : (
                chatMessages.map((msg) => {
                  const isOwn = msg.sender_id === user?.id;
                  const senderName =
                    msg.sender?.fistname || msg.sender?.lastname
                      ? `${msg.sender.fistname || ""} ${msg.sender.lastname || ""}`.trim()
                      : msg.sender?.email || "-";
                  return (
                    <div
                      key={msg.id}
                      className={`text-sm max-w-[85%] rounded-lg px-3 py-2 ${
                        isOwn
                          ? "self-end bg-blue-500 text-white"
                          : "self-start bg-gray-50 border border-gray-200"
                      }`}
                    >
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`font-medium ${isOwn ? "text-blue-100" : "text-gray-700"}`}>
                          {senderName}
                        </span>
                        <span className={`text-xs ${isOwn ? "text-blue-200" : "text-gray-500"}`}>
                          {formatDate(msg.created_at)}
                        </span>
                      </div>
                      <p className={`mt-1 break-words ${isOwn ? "text-white" : "text-gray-800"}`}>
                        {msg.content}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
            <div className="flex gap-2">
              <Input
                value={chatNewMessage}
                onChange={(e) => setChatNewMessage(e.target.value)}
                placeholder={t("app.publicChatTypeMessage")}
                disabled={chatSendLoading}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && chatNewMessage.trim()) {
                    e.preventDefault();
                    void handleSendChatMessage();
                  }
                }}
                className="flex-1"
              />
              <Button
                onClick={() => void handleSendChatMessage()}
                disabled={chatSendLoading || !chatNewMessage.trim()}
                size="default"
              >
                {chatSendLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  t("app.publicChatSend")
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {showActivityLog && (
        <Card className="w-full">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <History className="h-4 w-4" />
              {t("app.activityLog")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ActivityLogList logs={activityLogs} />
          </CardContent>
        </Card>
      )}

      <Card className="w-full">
        <CardHeader>
          <CardTitle className="text-base">
            {t("app.participants")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {customerInvitations.length === 0 ? (
            <div className="text-sm text-gray-500">
              {t("app.noCustomerInvitationsSentYet")}
            </div>
          ) : (
            <div className="rounded-lg border border-gray-200 overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="text-left py-3 px-4 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      {t("app.participantType")}
                    </th>
                    <th className="text-left py-3 px-4 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      {t("app.fullName")}
                    </th>
                    <th className="text-left py-3 px-4 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      {t("app.email")}
                    </th>
                    <th className="text-left py-3 px-4 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      {t("app.invitedAt")}
                    </th>
                    <th className="text-left py-3 px-4 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      {t("app.status")}
                    </th>
                    {canEdit && (
                      <th className="text-left py-3 px-4 text-xs font-semibold text-gray-700 uppercase tracking-wider">
                        {t("app.actions")}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {customerInvitations.map((invitation, index) => {
                    const isPending = !invitation.accepted_at;
                    const isCancelLoading = cancelLoading === invitation.id;
                    const isRemoveLoading = removeLoading === invitation.id;
                    const isResendLoading = resendLoading === invitation.id;
                    const isLoading =
                      isCancelLoading || isRemoveLoading || isResendLoading;
                    const participantType = invitation.participant_type || "customer";
                    const participantTypeLabels: Record<string, string> = {
                      notary: t("app.notary"),
                      real_estate_agent: t("app.realEstateAgent"),
                      architect: t("app.architect"),
                      customer: t("app.customer"),
                      other: t("app.other"),
                    };
                    const fullName = invitation.contact
                      ? `${invitation.contact.firstname || ""} ${invitation.contact.lastname || ""}`.trim() || "-"
                      : invitation.profile
                      ? `${invitation.profile.fistname || ""} ${invitation.profile.lastname || ""}`.trim() || "-"
                      : "-";

                    return (
                      <tr
                        key={invitation.id}
                        className={index % 2 === 0 ? "bg-white" : "bg-gray-50/50"}
                      >
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="text-sm font-medium text-gray-900">
                            {participantTypeLabels[participantType] || participantType}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="text-sm text-gray-900">
                            {fullName}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="text-sm text-gray-600">{invitation.email}</div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="text-sm text-gray-600">
                            {invitation.created_at
                              ? new Date(invitation.created_at).toLocaleDateString()
                              : "-"}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                              invitation.accepted_at
                                ? "bg-green-50 text-green-700"
                                : "bg-yellow-50 text-yellow-700"
                            }`}
                          >
                            {invitation.accepted_at ? t("app.accepted") : t("app.pending")}
                          </span>
                        </td>
                        {canEdit && (
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              {isPending && (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      void handleResendInvitation(invitation.id)
                                    }
                                    disabled={isLoading}
                                    className="h-8 w-8 p-0 text-primary-600 hover:text-primary-700 hover:bg-primary-50"
                                    title={t("app.resendInvitation")}
                                  >
                                    {isResendLoading ? (
                                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary-600" />
                                    ) : (
                                      <Mail className="h-4 w-4" />
                                    )}
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleCancelInvitation(invitation.id)}
                                    disabled={isLoading}
                                    className="h-8 w-8 p-0 text-orange-600 hover:text-orange-700 hover:bg-orange-50"
                                    title={t("app.cancelInvitation")}
                                  >
                                    {isCancelLoading ? (
                                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-orange-600" />
                                    ) : (
                                      <X className="h-4 w-4" />
                                    )}
                                  </Button>
                                </>
                              )}
                              {!isPending && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleRemoveAccess(invitation.id)}
                                  disabled={isLoading}
                                  className="h-8 w-8 p-0 text-red-600 hover:text-red-700 hover:bg-red-50"
                                  title={t("app.removeAccess")}
                                >
                                  {isRemoveLoading ? (
                                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-red-600" />
                                  ) : (
                                    <Trash2 className="h-4 w-4" />
                                  )}
                                </Button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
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
                      void handleDownload(previewState.file as ApplicationFile)
                    }
                  >
                    {t("app.downloadInstead")}
                  </Button>
                </div>
              ))}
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

      <AlertDialog
        open={deleteApplicationDialogOpen}
        onOpenChange={(open) => {
          if (!open && deleteApplicationLoading) {
            return;
          }
          setDeleteApplicationDialogOpen(open);
        }}
      >
        <AlertDialogContent
          onKeyDown={(e) => {
            if (e.key === "Enter" && !deleteApplicationLoading) {
              e.preventDefault();
              void handleDeleteApplication();
            }
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t("app.deleteApplication")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("app.thisActionCannotBeUndone")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteApplicationLoading}>
              {t("app.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                void handleDeleteApplication();
              }}
              className="bg-red-600 hover:bg-red-700"
              disabled={deleteApplicationLoading}
            >
              {deleteApplicationLoading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <span>{t("app.delete")}</span>
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={moveDialogOpen} onOpenChange={setMoveDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("app.moveDocument")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {fileToMove && (
              <>
                <p className="text-sm text-muted-foreground">
                  {t("app.selectDestinationFor")}: {fileToMove.file_name}
                </p>
                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    {t("app.destinationFolder")}
                  </label>
                  <select
                    value={moveTargetFolderId ?? ""}
                    onChange={(e) =>
                      setMoveTargetFolderId(e.target.value || null)
                    }
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    <option value="">{t("app.root")}</option>
                    {moveTargetFoldersWithPath.map((f) => (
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
              onClick={() => setMoveDialogOpen(false)}
              disabled={moveLoading}
            >
              {t("app.cancel")}
            </Button>
            <Button
              onClick={() => void handleMoveFile()}
              disabled={moveLoading}
              className="bg-primary-600 text-white hover:bg-primary-700"
            >
              {moveLoading && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              {t("app.move")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={isEditing} onOpenChange={handleDialogOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("app.edit")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="edit-title" className="text-sm font-medium">
                {t("app.title")} <span className="text-red-500">*</span>
              </label>
              <Input
                id="edit-title"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                placeholder={t("app.enterApplicationTitle")}
                disabled={updateLoading}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && editTitle.trim()) {
                    e.preventDefault();
                    void handleSaveEdit();
                  }
                }}
              />
            </div>
            <div className="space-y-2">
              <label htmlFor="edit-description" className="text-sm font-medium">
                {t("app.description")}
              </label>
              <Textarea
                id="edit-description"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                placeholder={t("app.enterApplicationDescriptionOptional")}
                rows={4}
                disabled={updateLoading}
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={handleCancelEdit}
                disabled={updateLoading}
              >
                {t("app.cancel")}
              </Button>
              <Button
                onClick={() => void handleSaveEdit()}
                disabled={updateLoading || !editTitle.trim()}
              >
                {updateLoading ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <span>{t("app.save")}</span>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={archiveDialogOpen}
        onOpenChange={handleArchiveDialogOpenChange}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("app.archive")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <label
                htmlFor="archive-retention-months"
                className="text-sm font-medium"
              >
                {t("app.retentionPeriodMonths")}
              </label>
              <Input
                id="archive-retention-months"
                type="number"
                min={1}
                value={archiveRetentionMonths}
                onChange={(e) => setArchiveRetentionMonths(e.target.value)}
                disabled={statusActionLoading}
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setArchiveDialogOpen(false)}
                disabled={statusActionLoading}
              >
                {t("app.cancel")}
              </Button>
              <Button
                onClick={() => void handleConfirmArchive()}
                disabled={statusActionLoading}
                className="bg-primary-600 text-white hover:bg-primary-700"
              >
                {statusActionLoading ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <span>{t("app.save")}</span>
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <InviteDialog
        open={inviteDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            setInviteDialogOpen(false);
            setInviteEmail("");
            setInviteParticipantType("");
            setInviteContactId(null);
            setInviteFirstname("");
            setInviteLastname("");
            setInvitePhone("");
          } else {
            setInviteDialogOpen(true);
          }
        }}
        role="customer"
        email={inviteEmail}
        onEmailChange={setInviteEmail}
        loading={inviteLoading}
        error=""
        onSubmit={() => void handleSendInvitation()}
        participantType={inviteParticipantType}
        onParticipantTypeChange={setInviteParticipantType}
        contactId={inviteContactId}
        onContactIdChange={setInviteContactId}
        requireParticipantType={true}
        firstname={inviteFirstname}
        onFirstnameChange={setInviteFirstname}
        lastname={inviteLastname}
        onLastnameChange={setInviteLastname}
        phone={invitePhone}
        onPhoneChange={setInvitePhone}
      />
    </div>
  );
}
