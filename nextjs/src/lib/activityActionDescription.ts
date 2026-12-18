import type { TFunction } from "i18next";
import type { ActivityLogEntry } from "@/lib/types";

const ROLE_KEYS: Record<string, string> = {
  notary: "app.notary",
  real_estate_agent: "app.realEstateAgent",
  architect: "app.architect",
  customer: "app.customer",
  other: "app.other",
  admin: "app.adminRole",
  advisor: "app.advisor",
};

export function getActorDisplayName(log: ActivityLogEntry): string {
  if (!log.actor) return "-";
  const full = `${log.actor.fistname || ""} ${log.actor.lastname || ""}`.trim();
  return full || log.actor.email;
}

export function getActorRoleLabel(
  log: ActivityLogEntry,
  t: (k: string) => string
): string {
  const key = log.participant_type ?? log.actor_role;
  if (!key) return "";
  return ROLE_KEYS[key] ? t(ROLE_KEYS[key]) : key;
}

export function getActivityActionDescription(
  log: ActivityLogEntry,
  t: TFunction
): string {
  if (log.action === "file_upload") {
    const count = (log.metadata?.file_count as number) ?? 1;
    const name = log.metadata?.file_name as string | undefined;
    return count > 1
      ? t("app.activityUploadedFiles", { count })
      : name
        ? t("app.activityUploadedFile", { name })
        : t("app.activityUploadedOne");
  }
  if (log.action === "required_docs_completed") {
    return t("app.activityRequiredDocsCompleted");
  }
  if (log.action === "document_approved") {
    const name = log.metadata?.file_name as string | undefined;
    const docType = log.metadata?.document_type as string | undefined;
    return name
      ? t("app.activityDocumentApproved", { name })
      : docType
        ? t("app.activityDocumentApprovedType", { type: docType })
        : t("app.activityDocumentApprovedGeneric");
  }
  if (log.action === "document_rejected") {
    const name = log.metadata?.file_name as string | undefined;
    const docType = log.metadata?.document_type as string | undefined;
    return name
      ? t("app.activityDocumentRejected", { name })
      : docType
        ? t("app.activityDocumentRejectedType", { type: docType })
        : t("app.activityDocumentRejectedGeneric");
  }
  if (log.action === "participant_invited") {
    const email = log.metadata?.invitee_email as string | undefined;
    const ptype = log.metadata?.participant_type as string | undefined;
    if (!email) return t("app.activityParticipantInvitedGeneric");
    const typeLabel = ptype ? (ROLE_KEYS[ptype] ? t(ROLE_KEYS[ptype]) : ptype) : "";
    return typeLabel
      ? t("app.activityParticipantInvitedWithType", { email, type: typeLabel })
      : t("app.activityParticipantInvited", { email });
  }
  if (log.action === "application_updated") {
    const changes = log.metadata?.changes as string[] | undefined;
    if (changes && changes.length > 0) {
      const changeLabels = changes.map((c) =>
        c === "title" ? t("app.activityChangeTitle") : c === "description" ? t("app.activityChangeDescription") : c
      );
      return t("app.activityApplicationUpdatedWithChanges", { changes: changeLabels.join(", ") });
    }
    return t("app.activityApplicationUpdated");
  }
  if (log.action === "application_message") {
    return t("app.activityNewMessage");
  }
  return log.action;
}
