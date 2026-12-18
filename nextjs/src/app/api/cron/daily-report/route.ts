import { NextResponse } from "next/server";
import { createServiceRoleDocSafeClient } from "@/lib/supabase/service-role";
import { sendTransactionalEmail } from "@/lib/mailer";
import {
  buildDailyReportEmailContent,
  buildDailyReportRows,
  type DailyReportLogRow,
} from "@/lib/helpers/daily-report-email";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
  }

  try {
    const svc = createServiceRoleDocSafeClient();
    const client = svc.getSupabaseClient();

    const end = new Date();
    end.setUTCHours(0, 0, 0, 0);
    const start = new Date(end);
    start.setUTCDate(start.getUTCDate() - 1);

    const { data: orgs, error: orgErr } = await client
      .from("organizations")
      .select("id, name");
    if (orgErr) {
      throw orgErr;
    }

    let emailsSent = 0;

    for (const org of orgs ?? []) {
      const { data: staff } = await client
        .from("organization_profiles")
        .select("profile_id, role")
        .eq("organization_id", org.id)
        .in("role", ["admin", "advisor"]);

      const staffIds = (staff ?? [])
        .map((s) => s.profile_id)
        .filter((id): id is string => typeof id === "string");
      if (staffIds.length === 0) {
        continue;
      }

      const { data: apps } = await client
        .from("applications")
        .select("id, title")
        .eq("organization_id", org.id);

      const appRows = apps ?? [];
      const appById = new Map(appRows.map((a) => [a.id, a.title ?? ""]));
      const appIds = appRows.map((a) => a.id);
      if (appIds.length === 0) {
        continue;
      }

      const { data: logs } = await client
        .from("activity_logs")
        .select(
          "id, application_id, action, metadata, created_at, actor_id"
        )
        .in("application_id", appIds)
        .gte("created_at", start.toISOString())
        .lt("created_at", end.toISOString())
        .order("created_at", { ascending: true });

      const logRows = logs ?? [];
      if (logRows.length === 0) {
        continue;
      }

      const actorIds = [...new Set(logRows.map((l) => l.actor_id))];
      const { data: actors } = await client
        .from("profiles")
        .select("id, email, fistname, lastname")
        .in("id", actorIds);
      const actorById = new Map((actors ?? []).map((a) => [a.id, a]));

      const reportTitle = `Daily activity report for ${org.name ?? "organization"} (${start.toISOString().slice(0, 10)})`;

      const rowsForTable = buildDailyReportRows(
        logRows as DailyReportLogRow[],
        appById,
        actorById
      );

      const { text: bodyText, html: bodyHtml } =
        await buildDailyReportEmailContent({
          reportTitle,
          rows: rowsForTable,
        });

      const { data: profiles } = await client
        .from("profiles")
        .select("email")
        .in("id", staffIds);

      const toList = [
        ...new Set(
          (profiles ?? [])
            .map((p) => p.email)
            .filter((e): e is string => typeof e === "string" && e.length > 0)
        ),
      ];

      for (const to of toList) {
        const delivered = await sendTransactionalEmail({
          to,
          subject: `Daily report - ${org.name ?? "DocSafe"}`,
          text: bodyText,
          html: bodyHtml,
        });
        if (delivered) {
          emailsSent += 1;
        }
      }
    }

    return NextResponse.json({ ok: true, emailsSent });
  } catch (err) {
    console.error("daily-report cron failed", err);
    const message =
      err instanceof Error ? err.message : "Internal server error.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
