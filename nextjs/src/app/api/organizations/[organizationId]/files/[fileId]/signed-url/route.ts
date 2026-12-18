import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";
import { createServerAdminClient } from "@/lib/supabase/serverAdminClient";

type Params = {
  params: Promise<{
    organizationId: string;
    fileId: string;
  }>;
};

export async function POST(request: Request, context: Params) {
  const { organizationId, fileId } = await context.params;

  if (!organizationId || !fileId) {
    return NextResponse.json(
      { message: "Missing organization or file identifier." },
      { status: 400 }
    );
  }

  let payload: { expiresIn?: number; download?: boolean } = {};

  try {
    payload = await request.json();
  } catch {}

  const expiresIn = Math.min(
    Math.max(payload.expiresIn ?? 60, 30),
    60 * 60 * 24
  );
  const download = Boolean(payload.download);

  try {
    const supabase = await createSSRDocSafeClient();
    const client = supabase.getSupabaseClient();

    const { data: authUser, error: authError } = await client.auth.getUser();
    if (authError || !authUser?.user) {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const { data: file, error: fileError } = await client
      .from("organization_files")
      .select("id, file_path, organization_id")
      .eq("id", fileId)
      .eq("organization_id", organizationId)
      .maybeSingle();

    if (fileError || !file) {
      return NextResponse.json(
        { message: "Document not found." },
        { status: 404 }
      );
    }

    const { data: membership } = await client
      .from("organization_profiles")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("profile_id", authUser.user.id)
      .eq("status", "active")
      .maybeSingle();

    if (!membership) {
      return NextResponse.json(
        { message: "You do not have access to this document." },
        { status: 403 }
      );
    }

    const adminClient = await createServerAdminClient();
    const { data: signed, error: signedError } = await adminClient.storage
      .from("files")
      .createSignedUrl(file.file_path, expiresIn, { download });

    if (signedError || !signed?.signedUrl) {
      throw signedError ?? new Error("Unable to generate signed URL.");
    }

    return NextResponse.json({ url: signed.signedUrl });
  } catch (error) {
    console.error("Failed to generate signed URL", error);
    const message =
      error instanceof Error ? error.message : "Internal server error.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
