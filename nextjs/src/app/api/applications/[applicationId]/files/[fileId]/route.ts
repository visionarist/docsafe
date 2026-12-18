import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";
import { createServerAdminClient } from "@/lib/supabase/serverAdminClient";

type Params = {
  params: Promise<{
    applicationId: string;
    fileId: string;
  }>;
};

async function checkFileAccess(
  client: ReturnType<Awaited<ReturnType<typeof createSSRDocSafeClient>>["getSupabaseClient"]>,
  applicationId: string,
  fileId: string,
  userId: string
) {
  const { data: file, error: fileError } = await client
    .from("files")
    .select("id, application_id, uploaded_by, folder_id")
    .eq("id", fileId)
    .eq("application_id", applicationId)
    .maybeSingle();

  if (fileError || !file) return { file: null, application: null, canEdit: false };
  const { data: application, error: appError } = await client
    .from("applications")
    .select("organization_id")
    .eq("id", applicationId)
    .maybeSingle();
  if (appError || !application) return { file, application: null, canEdit: false };

  const { data: membership } = await client
    .from("organization_profiles")
    .select("role")
    .eq("organization_id", application.organization_id)
    .eq("profile_id", userId)
    .maybeSingle();
  const role = membership?.role as string | undefined;
  const canEdit = ["admin", "advisor"].includes(role ?? "") || file.uploaded_by === userId;
  return { file, application, canEdit };
}

export async function PATCH(request: Request, context: Params) {
  const { applicationId, fileId } = await context.params;
  if (!applicationId || !fileId) {
    return NextResponse.json({ message: "Missing application or file identifier." }, { status: 400 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const { folderId } = body;
    const supabase = await createSSRDocSafeClient();
    const client = supabase.getSupabaseClient();
    const { data: authUser, error: authError } = await client.auth.getUser();
    if (authError || !authUser?.user) {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const { file, canEdit } = await checkFileAccess(client, applicationId, fileId, authUser.user.id);
    if (!file || !canEdit) {
      return NextResponse.json({ message: "Document not found or access denied." }, { status: 404 });
    }

    const adminClient = await createServerAdminClient();
    const updatePayload: { folder_id: string | null } = { folder_id: null };
    if (folderId && typeof folderId === "string" && folderId.trim()) {
      const { data: folder } = await adminClient
        .from("folders")
        .select("id")
        .eq("id", folderId)
        .eq("application_id", applicationId)
        .maybeSingle();
      if (folder) updatePayload.folder_id = folderId;
    }

    const { error: updateError } = await (adminClient as any)
      .from("files")
      .update(updatePayload)
      .eq("id", fileId)
      .eq("application_id", applicationId);

    if (updateError) throw updateError;
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to move document", error);
    const message = error instanceof Error ? error.message : "Internal server error.";
    return NextResponse.json({ message }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: Params) {
  const { applicationId, fileId } = await context.params;

  if (!applicationId || !fileId) {
    return NextResponse.json(
      { message: "Missing application or file identifier." },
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

    const userId = authUser.user.id;

    const { data: file, error: fileError } = await client
      .from("files")
      .select("id, file_path, application_id, uploaded_by")
      .eq("id", fileId)
      .eq("application_id", applicationId)
      .maybeSingle();

    if (fileError || !file) {
      return NextResponse.json(
        { message: "Document not found." },
        { status: 404 }
      );
    }

    const { data: application, error: applicationError } = await client
      .from("applications")
      .select("organization_id")
      .eq("id", applicationId)
      .maybeSingle();

    if (applicationError || !application) {
      return NextResponse.json(
        { message: "Application not found." },
        { status: 404 }
      );
    }

    const { data: membership } = await client
      .from("organization_profiles")
      .select("role")
      .eq("organization_id", application.organization_id)
      .eq("profile_id", userId)
      .maybeSingle();

    const role = membership?.role as string | undefined;
    const allowedRoles = new Set(["admin", "advisor"]);
    const canDelete =
      allowedRoles.has(role ?? "") || file.uploaded_by === userId;

    if (!canDelete) {
      return NextResponse.json(
        { message: "You are not allowed to delete this document." },
        { status: 403 }
      );
    }

    const adminClient = await createServerAdminClient();

    const { error: storageError } = await adminClient.storage
      .from("files")
      .remove([file.file_path]);

    if (storageError) {
      console.error("Storage deletion failed", storageError);
    }

    const { error: deleteError } = await adminClient
      .from("files")
      .delete()
      .eq("id", fileId);

    if (deleteError) {
      throw deleteError;
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete document", error);
    const message =
      error instanceof Error ? error.message : "Internal server error.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
