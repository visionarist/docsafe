"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ActivityLogEntry } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import {
  getActorDisplayName,
  getActorRoleLabel,
  getActivityActionDescription,
} from "@/lib/activityActionDescription";

export default function NotificationBell() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<ActivityLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications");
      if (!res.ok) {
        return;
      }
      const data = (await res.json()) as ActivityLogEntry[];
      setItems(data);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onRefresh = () => void load();
    window.addEventListener("notifications:refresh", onRefresh);
    return () => window.removeEventListener("notifications:refresh", onRefresh);
  }, [load]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!open) return;
      const el = rootRef.current;
      if (el && !el.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const unread = items.filter((i) => !i.read_at).length;

  const markRead = async (ids: string[]) => {
    if (ids.length === 0) return;
    await fetch("/api/notifications/read", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids }),
    });
    await load();
  };

  const markAllRead = async () => {
    await fetch("/api/notifications/read", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ all: true }),
    });
    await load();
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="relative rounded-md p-2 text-gray-600 hover:bg-gray-100 hover:text-gray-900"
        aria-label={t("app.notifications")}
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-medium text-white">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-96 max-h-[min(24rem,70vh)] overflow-hidden rounded-md border border-gray-200 bg-white shadow-lg flex flex-col">
          <div className="flex items-center justify-between border-b border-gray-100 px-3 py-2">
            <span className="text-sm font-medium text-gray-900">
              {t("app.notifications")}
            </span>
            {!loading && items.length > 0 && unread > 0 && (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="text-xs text-primary-600 hover:text-primary-700"
              >
                {t("app.markAllRead")}
              </button>
            )}
          </div>
          <div className="overflow-y-auto flex-1">
            {loading ? (
              <div className="px-3 py-6 text-center text-sm text-gray-500">
                {t("auth.loading")}
              </div>
            ) : items.length === 0 ? (
              <div className="px-3 py-6 text-center text-sm text-gray-500">
                {t("app.noNotifications")}
              </div>
            ) : (
              <ul className="divide-y divide-gray-100">
                {items.map((log) => {
                  const href =
                    log.application_id != null
                      ? `/app/applications/${log.application_id}`
                      : "/app";
                  const bold = !log.read_at;
                  return (
                    <li key={log.id}>
                      <Link
                        href={href}
                        className={`block px-3 py-2.5 text-sm hover:bg-gray-50 ${
                          bold ? "bg-primary-50/60" : ""
                        }`}
                        onClick={() => {
                          void markRead([log.id]);
                          setOpen(false);
                        }}
                      >
                        <div className="font-medium text-gray-900">
                          {getActorDisplayName(log)}
                          {getActorRoleLabel(log, t) ? (
                            <span className="font-normal text-gray-600">
                              {" "}
                              ({getActorRoleLabel(log, t)})
                            </span>
                          ) : null}
                        </div>
                        <div className="text-gray-700 mt-0.5">
                          {getActivityActionDescription(log, t)}
                        </div>
                        <div className="text-xs text-gray-500 mt-1">
                          {formatDate(log.created_at)}
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
