import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";

export async function PATCH(request: Request) {
  try {
    const supabase = await createSSRDocSafeClient();
    const client = supabase.getSupabaseClient();

    const { data: authUser, error: authError } = await client.auth.getUser();
    if (authError || !authUser?.user) {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    let payload: { ids?: string[]; all?: boolean } = {};
    try {
      payload = await request.json();
    } catch {
      return NextResponse.json({ message: "Invalid JSON body." }, { status: 400 });
    }

    const now = new Date().toISOString();

    if (payload.all) {
      const { error } = await client
        .from("notifications")
        .update({ read_at: now })
        .eq("user_id", authUser.user.id)
        .is("read_at", null);
      if (error) {
        throw error;
      }
      return NextResponse.json({ ok: true });
    }

    const ids = Array.isArray(payload.ids)
      ? payload.ids.filter((id): id is string => typeof id === "string")
      : [];
    if (ids.length === 0) {
      return NextResponse.json({ message: "No notification ids provided." }, { status: 400 });
    }

    const { error } = await client
      .from("notifications")
      .update({ read_at: now })
      .eq("user_id", authUser.user.id)
      .in("id", ids);

    if (error) {
      throw error;
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Failed to update notifications", err);
    const message =
      err instanceof Error ? err.message : "Internal server error.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
