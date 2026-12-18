import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";
import { createServerAdminClient } from "@/lib/supabase/serverAdminClient";

type Params = {
  params: Promise<{
    applicationId: string;
    fileId: string;
  }>;
};

export async function POST(request: Request, context: Params) {
  const { applicationId, fileId } = await context.params;

  if (!applicationId || !fileId) {
    return NextResponse.json(
      { message: "Missing application or file identifier." },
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
      .from("files")
      .select("id, file_path, application_id")
      .eq("id", fileId)
      .eq("application_id", applicationId)
      .maybeSingle();

    if (fileError || !file) {
      return NextResponse.json(
        { message: "Document not found." },
        { status: 404 }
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
