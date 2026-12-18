import { readFile } from "fs/promises";
import path from "path";
import type { Json } from "@/lib/types";

export type DailyReportRow = {
  whenUtc: string;
  title: string;
  actorLabel: string;
  summary: string;
};

export type DailyReportLogRow = {
  application_id: string;
  actor_id: string;
  action: string;
  metadata: Json | null;
  created_at: string;
};

export type DailyReportActor = {
  fistname: string | null;
  lastname: string | null;
  email: string;
};

const TEMPLATES_DIR = path.join(process.cwd(), "src", "email-templates");
const LAYOUT_FILE = "daily-report.html";
const ROW_FILE = "daily-report-row.html";

let layoutCache: string | null = null;
let rowCache: string | null = null;

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function summarizeDailyReportAction(
  action: string,
  metadata: Json | null
): string {
  const m = isRecord(metadata) ? metadata : {};
  if (action === "file_upload") {
    const name = typeof m.file_name === "string" ? m.file_name : "";
    return name ? `File uploaded: ${name}` : "File uploaded";
  }
  if (action === "application_message") {
    const preview =
      typeof m.content_preview === "string" ? m.content_preview : "";
    return preview ? `New message: ${preview}` : "New message";
  }
  if (action === "document_approved") {
    return `Document approved (${typeof m.file_name === "string" ? m.file_name : "document"})`;
  }
  if (action === "document_rejected") {
    return `Document rejected (${typeof m.file_name === "string" ? m.file_name : "document"})`;
  }
  if (action === "required_docs_completed") {
    return "Required documents completed";
  }
  if (action === "participant_invited") {
    return `Participant invited (${typeof m.invitee_email === "string" ? m.invitee_email : ""})`;
  }
  if (action === "application_updated") {
    return "Application updated";
  }
  return action;
}

export function buildDailyReportRows(
  logRows: DailyReportLogRow[],
  appById: Map<string, string>,
  actorById: Map<string, DailyReportActor>
): DailyReportRow[] {
  return logRows.map((log) => {
    const title = appById.get(log.application_id) ?? "";
    const actor = actorById.get(log.actor_id);
    const who =
      actor &&
      `${actor.fistname || ""} ${actor.lastname || ""}`.trim() +
        ` <${actor.email}>`;
    const actorLabel = who || log.actor_id;
    const whenUtc = new Date(log.created_at)
      .toISOString()
      .replace("T", " ")
      .slice(0, 19);
    const summary = summarizeDailyReportAction(log.action, log.metadata);
    return { whenUtc, title, actorLabel, summary };
  });
}

async function loadLayoutTemplate(): Promise<string> {
  if (!layoutCache) {
    layoutCache = await readFile(
      path.join(TEMPLATES_DIR, LAYOUT_FILE),
      "utf-8"
    );
  }
  return layoutCache;
}

async function loadRowTemplate(): Promise<string> {
  if (!rowCache) {
    rowCache = await readFile(path.join(TEMPLATES_DIR, ROW_FILE), "utf-8");
  }
  return rowCache;
}

function applyRowTemplate(rowTpl: string, r: DailyReportRow): string {
  return rowTpl
    .replace(/\{\{whenUtc\}\}/g, escapeHtml(r.whenUtc))
    .replace(/\{\{title\}\}/g, escapeHtml(r.title))
    .replace(/\{\{actorLabel\}\}/g, escapeHtml(r.actorLabel))
    .replace(/\{\{summary\}\}/g, escapeHtml(r.summary));
}

export async function buildDailyReportEmailContent(params: {
  reportTitle: string;
  rows: DailyReportRow[];
}): Promise<{ text: string; html: string }> {
  const { reportTitle, rows } = params;

  const text = [
    reportTitle,
    "",
    ...rows.map(
      (r) => `[${r.whenUtc}] ${r.title}: ${r.actorLabel} — ${r.summary}`
    ),
  ].join("\n");

  const [layoutTpl, rowTpl] = await Promise.all([
    loadLayoutTemplate(),
    loadRowTemplate(),
  ]);

  const tableRowsHtml = rows.map((r) => applyRowTemplate(rowTpl, r)).join("");

  const html = layoutTpl
    .replace("{{REPORT_TITLE}}", escapeHtml(reportTitle))
    .replace("{{TABLE_ROWS}}", tableRowsHtml);

  return { text, html };
}
