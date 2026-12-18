import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";
import { sendTransactionalEmail } from "@/lib/mailer";
import type { Json } from "@/lib/types";

const ACTIONS = new Set([
  "document_approved",
  "document_rejected",
  "required_docs_completed",
]);

type Params = {
  params: Promise<{ applicationId: string }>;
};

function buildEmailLines(
  action: string,
  appTitle: string,
  metadata: Record<string, unknown>
): { subject: string; text: string } {
  const fileName = typeof metadata.file_name === "string" ? metadata.file_name : "";
  const docType =
    typeof metadata.document_type === "string" ? metadata.document_type : "";
  const slotCount =
    typeof metadata.slot_count === "number" ? metadata.slot_count : null;

  if (action === "document_approved") {
    const detail = fileName || docType || "document";
    return {
      subject: `Document approved - ${appTitle}`,
      text: `A document was approved for application "${appTitle}".\n\n${detail}\n`,
    };
  }
  if (action === "document_rejected") {
    const detail = fileName || docType || "document";
    return {
      subject: `Document rejected - ${appTitle}`,
      text: `A document was rejected for application "${appTitle}".\n\n${detail}\n`,
    };
  }
  if (action === "required_docs_completed") {
    const n = slotCount != null ? String(slotCount) : "all";
    return {
      subject: `Required documents complete - ${appTitle}`,
      text: `All required documents (${n}) are submitted for application "${appTitle}".\n`,
    };
  }
  return {
    subject: `Application update - ${appTitle}`,
    text: `There is an update for application "${appTitle}".\n`,
  };
}

export async function POST(request: Request, context: Params) {
  const { applicationId } = await context.params;

  if (!applicationId) {
    return NextResponse.json(
      { message: "Missing application identifier." },
      { status: 400 }
    );
  }

  let payload: { action?: string; metadata?: Json } = {};
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid JSON body." }, { status: 400 });
  }

  const action = typeof payload.action === "string" ? payload.action : "";
  if (!ACTIONS.has(action)) {
    return NextResponse.json({ message: "Unsupported action." }, { status: 400 });
  }

  const meta =
    payload.metadata !== null &&
    typeof payload.metadata === "object" &&
    !Array.isArray(payload.metadata)
      ? (payload.metadata as Record<string, unknown>)
      : {};

  try {
    const supabase = await createSSRDocSafeClient();
    const client = supabase.getSupabaseClient();

    const { data: authUser, error: authError } = await client.auth.getUser();
    if (authError || !authUser?.user) {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const { data: app } = await client
      .from("applications")
      .select("title")
      .eq("id", applicationId)
      .maybeSingle();

    const appTitle = app?.title ?? "Application";

    const { data: invites } = await client
      .from("application_invitations")
      .select("profile_id")
      .eq("application_id", applicationId)
      .eq("participant_type", "customer");

    const profileIds = [
      ...new Set(
        (invites ?? [])
          .map((r) => r.profile_id)
          .filter((id): id is string => typeof id === "string")
      ),
    ];

    if (profileIds.length === 0) {
      return NextResponse.json({ sent: 0 });
    }

    const { data: profiles } = await client
      .from("profiles")
      .select("email")
      .in("id", profileIds);

    const emails = [
      ...new Set(
        (profiles ?? [])
          .map((p) => p.email)
          .filter((e): e is string => typeof e === "string" && e.length > 0)
      ),
    ];

    const { subject, text } = buildEmailLines(action, appTitle, meta);
    let sent = 0;
    for (const to of emails) {
      if (await sendTransactionalEmail({ to, subject, text })) {
        sent += 1;
      }
    }

    return NextResponse.json({ sent });
  } catch (err) {
    console.error("notify-customers failed", err);
    const message =
      err instanceof Error ? err.message : "Internal server error.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
