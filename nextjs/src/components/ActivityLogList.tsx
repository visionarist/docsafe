"use client";

import React from "react";
import { useTranslation } from "react-i18next";
import type { ActivityLogEntry } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import {
  getActorDisplayName,
  getActorRoleLabel,
  getActivityActionDescription,
} from "@/lib/activityActionDescription";

type ActivityLogListProps = {
  logs: ActivityLogEntry[];
};

export default function ActivityLogList({ logs }: ActivityLogListProps) {
  const { t } = useTranslation();
  if (logs.length === 0) {
    return (
      <div className="text-sm text-gray-500">
        {t("app.noActivityYet")}
      </div>
    );
  }

  return (
    <div className="space-y-2 max-h-[200px] overflow-y-auto">
      {logs.map((log) => {
        const actorName = getActorDisplayName(log);
        const roleLabel = getActorRoleLabel(log, t);
        const rolePart = roleLabel ? ` (${roleLabel})` : "";
        const actionText = getActivityActionDescription(log, t);

        return (
          <div
            key={log.id}
            className="text-sm py-2 px-3 rounded-lg bg-gray-50 border border-gray-100"
          >
            <span className="font-medium text-gray-900">
              {actorName}
              {rolePart}
            </span>{" "}
            <span className="text-gray-700">{actionText}</span>
            <span className="text-xs text-gray-500 ml-2">
              {formatDate(log.created_at)}
            </span>
          </div>
        );
      })}
    </div>
  );
}
