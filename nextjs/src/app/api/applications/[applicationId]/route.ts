import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";
import { createServerAdminClient } from "@/lib/supabase/serverAdminClient";

type Params = {
  params: Promise<{
    applicationId: string;
  }>;
};

export async function DELETE(_request: Request, context: Params) {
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

    const userId = authUser.user.id;

    const { data: application, error: applicationError } = await client
      .from("applications")
      .select("id, organization_id, owner_id")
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
      allowedRoles.has(role ?? "") || application.owner_id === userId;

    if (!canDelete) {
      return NextResponse.json(
        { message: "You are not allowed to delete this application." },
        { status: 403 }
      );
    }

    const adminClient = await createServerAdminClient();

    const { data: files, error: filesError } = await adminClient
      .from("files")
      .select("id, file_path")
      .eq("application_id", applicationId);

    if (filesError) {
      console.error("Error fetching application files:", filesError);
    }

    if (files && files.length > 0) {
      const filePaths = files
        .map((f: { id: string; file_path: string }) => f.file_path)
        .filter(Boolean);
      if (filePaths.length > 0) {
        const { error: storageError } = await adminClient.storage
          .from("files")
          .remove(filePaths);

        if (storageError) {
          console.error("Storage deletion failed", storageError);
        }
      }

      const { error: filesDeleteError } = await adminClient
        .from("files")
        .delete()
        .eq("application_id", applicationId);

      if (filesDeleteError) {
        console.error("Error deleting file records:", filesDeleteError);
      }
    }

    const { error: deleteError } = await client
      .from("applications")
      .delete()
      .eq("id", applicationId);

    if (deleteError) {
      throw deleteError;
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete application", error);
    const message =
      error instanceof Error ? error.message : "Internal server error.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
