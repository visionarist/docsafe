import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";
import { createServerAdminClient } from "@/lib/supabase/serverAdminClient";

type Params = {
  params: Promise<{
    organizationId: string;
    fileId: string;
  }>;
};

export async function DELETE(_request: Request, context: Params) {
  const { organizationId, fileId } = await context.params;

  if (!organizationId || !fileId) {
    return NextResponse.json(
      { message: "Missing organization or file identifier." },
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
      .from("organization_files")
      .select("id, file_path, organization_id, uploaded_by")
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
      .select("role")
      .eq("organization_id", organizationId)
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
      .from("organization_files")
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
