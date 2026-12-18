import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";

type Params = {
  params: Promise<{
    applicationId: string;
  }>;
};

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

    const { data: messages, error: messagesError } = await client
      .from("application_messages")
      .select(
        "id, application_id, sender_id, content, created_at, profiles(fistname, lastname, email)"
      )
      .eq("application_id", applicationId)
      .order("created_at", { ascending: true });

    if (messagesError) {
      throw messagesError;
    }

    return NextResponse.json(
      (messages || []).map((m) => ({
        id: m.id,
        application_id: m.application_id,
        sender_id: m.sender_id,
        content: m.content,
        created_at: m.created_at,
        sender: m.profiles,
      }))
    );
  } catch (error) {
    console.error("Failed to fetch messages", error);
    const message =
      error instanceof Error ? error.message : "Internal server error.";
    return NextResponse.json({ message }, { status: 500 });
  }
}

export async function POST(request: Request, context: Params) {
  const { applicationId } = await context.params;

  if (!applicationId) {
    return NextResponse.json(
      { message: "Missing application identifier." },
      { status: 400 }
    );
  }

  let payload: { content?: string } = {};
  try {
    payload = await request.json();
  } catch {}

  const content = typeof payload.content === "string" ? payload.content.trim() : "";
  if (!content) {
    return NextResponse.json(
      { message: "Content is required." },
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

    const { data: message, error: insertError } = await client
      .from("application_messages")
      .insert({
        application_id: applicationId,
        sender_id: authUser.user.id,
        content,
      })
      .select(
        "id, application_id, sender_id, content, created_at, profiles(fistname, lastname, email)"
      )
      .single();

    if (insertError) {
      throw insertError;
    }

    const m = message;
    return NextResponse.json({
      id: m.id,
      application_id: m.application_id,
      sender_id: m.sender_id,
      content: m.content,
      created_at: m.created_at,
      sender: m.profiles,
    });
  } catch (error) {
    console.error("Failed to send message", error);
    const message =
      error instanceof Error ? error.message : "Internal server error.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
