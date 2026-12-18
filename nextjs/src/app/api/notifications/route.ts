import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";
import type { ActivityLogEntry } from "@/lib/types";

type ProfileRow = {
  id: string;
  fistname: string | null;
  lastname: string | null;
  email: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export async function GET() {
  try {
    const supabase = await createSSRDocSafeClient();
    const client = supabase.getSupabaseClient();

    const { data: authUser, error: authError } = await client.auth.getUser();
    if (authError || !authUser?.user) {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const { data: rows, error } = await client
      .from("notifications")
      .select(
        "id, application_id, activity_log_id, action, metadata, actor_id, actor_role, participant_type, read_at, created_at"
      )
      .eq("user_id", authUser.user.id)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      throw error;
    }

    const list = rows ?? [];
    const actorIds = [...new Set(list.map((r) => r.actor_id))];
    const { data: profiles } =
      actorIds.length > 0
        ? await client
            .from("profiles")
            .select("id, fistname, lastname, email")
            .in("id", actorIds)
        : { data: [] };

    const profilesById = new Map(
      (profiles || []).map((p) => [p.id, p as ProfileRow])
    );

    const payload: ActivityLogEntry[] = list.map((r) => {
      const actor = profilesById.get(r.actor_id) ?? null;
      return {
        id: r.id,
        actor_id: r.actor_id,
        actor_role: r.actor_role,
        participant_type: r.participant_type,
        action: r.action,
        metadata: isRecord(r.metadata as unknown) ? (r.metadata as Record<string, unknown>) : null,
        created_at: r.created_at,
        actor: actor
          ? { fistname: actor.fistname, lastname: actor.lastname, email: actor.email }
          : null,
        application_id: r.application_id,
        read_at: r.read_at,
      };
    });

    return NextResponse.json(payload);
  } catch (err) {
    console.error("Failed to load notifications", err);
    const message =
      err instanceof Error ? err.message : "Internal server error.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
