import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";
import type { ActivityLogEntry, Json } from "@/lib/types";

type Params = {
  params: Promise<{ applicationId: string }>;
};

type ActivityLogRow = {
  id: string;
  actor_id: string;
  actor_role: string | null;
  participant_type: string | null;
  action: string;
  metadata: Json | null;
  created_at: string;
};

type ProfileRow = {
  id: string;
  fistname: string | null;
  lastname: string | null;
  email: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function toActivityLogEntry(
  log: ActivityLogRow,
  profilesById: Map<string, ProfileRow>
): ActivityLogEntry {
  const actor = profilesById.get(log.actor_id) ?? null;
  return {
    id: log.id,
    actor_id: log.actor_id,
    actor_role: log.actor_role,
    participant_type: log.participant_type,
    action: log.action,
    metadata: isRecord(log.metadata) ? log.metadata : null,
    created_at: log.created_at,
    actor: actor ? { fistname: actor.fistname, lastname: actor.lastname, email: actor.email } : null,
  };
}

export async function GET(_request: Request, context: Params) {
  const { applicationId } = await context.params;

  if (!applicationId) {
    return NextResponse.json(
      { message: "Missing application identifier." },
      { status: 400 }
    );
  }

  try {
    const supabase = await createSSRDocSafeClient();
    const client = supabase.getSupabaseClient();

    const { data: authUser, error: authError } = await client.auth.getUser();
    if (authError || !authUser?.user) {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const { data: logs, error: logsError } = await supabase.getActivityLogs(
      applicationId
    );

    if (logsError) {
      throw logsError;
    }

    const rows = (logs || []) as ActivityLogRow[];
    if (rows.length === 0) {
      return NextResponse.json([]);
    }

    const actorIds = [...new Set(rows.map((r) => r.actor_id))];
    const { data: profiles } = await client
      .from("profiles")
      .select("id, fistname, lastname, email")
      .in("id", actorIds);

    const profilesById = new Map(
      (profiles || []).map((p) => [p.id, p as ProfileRow])
    );

    const entries = rows.map((log) => toActivityLogEntry(log, profilesById));
    return NextResponse.json(entries);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Internal server error.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
