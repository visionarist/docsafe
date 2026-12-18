import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";
import { createServerAdminClient } from "@/lib/supabase/serverAdminClient";

type Params = {
  params: Promise<{
    applicationId: string;
    folderId: string;
  }>;
};

async function getAllSubfolderIds(
  adminClient: Awaited<ReturnType<typeof createServerAdminClient>>,
  folderId: string,
  applicationId: string
): Promise<string[]> {
  const subfolderIds: string[] = [folderId];
  const findSubfolders = async (parentId: string) => {
    const { data: children } = await (adminClient as any)
      .from("folders")
      .select("id")
      .eq("parent_id", parentId)
      .eq("application_id", applicationId);

    if (children) {
      for (const child of children) {
        subfolderIds.push(child.id);
        await findSubfolders(child.id);
      }
    }
  };
  await findSubfolders(folderId);
  return subfolderIds;
}

export async function PATCH(request: Request, context: Params) {
  const { applicationId, folderId } = await context.params;
  if (!applicationId || !folderId) {
    return NextResponse.json(
      { message: "Missing application or folder identifier." },
      { status: 400 }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    const { name, parentId } = body;
    const wantsRename = typeof name === "string" && name.trim().length > 0;
    const wantsReparent = "parentId" in body;
    if (!wantsRename && !wantsReparent) {
      return NextResponse.json(
        { message: "Name or parentId update required." },
        { status: 400 }
      );
    }

    const supabase = await createSSRDocSafeClient();
    const client = supabase.getSupabaseClient();

    const { data: authUser, error: authError } = await client.auth.getUser();
    if (authError || !authUser?.user) {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const userId = authUser.user.id;

    const { data: folder, error: folderError } = await client
      .from("folders")
      .select("id, application_id, created_by, room_id, parent_id")
      .eq("id", folderId)
      .eq("application_id", applicationId)
      .maybeSingle();

    if (folderError || !folder) {
      return NextResponse.json(
        { message: "Folder not found." },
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
    const canUpdate =
      allowedRoles.has(role ?? "") || folder.created_by === userId;

    if (!canUpdate) {
      return NextResponse.json(
        { message: "You are not allowed to rename this folder." },
        { status: 403 }
      );
    }

    const adminClient = await createServerAdminClient();

    let newParentId: string | null | undefined = undefined;
    if (wantsReparent) {
      const normalized =
        parentId && typeof parentId === "string" && parentId.trim()
          ? parentId.trim()
          : null;
      if (normalized) {
        const subIds = await getAllSubfolderIds(
          adminClient,
          folderId,
          applicationId
        );
        if (subIds.includes(normalized)) {
          return NextResponse.json(
            { message: "Invalid folder destination." },
            { status: 400 }
          );
        }
        const { data: parentFolder } = await (adminClient as any)
          .from("folders")
          .select("id, room_id")
          .eq("id", normalized)
          .eq("application_id", applicationId)
          .maybeSingle();
        if (!parentFolder) {
          return NextResponse.json(
            { message: "Parent folder not found." },
            { status: 404 }
          );
        }
        const selfRoom = folder.room_id ?? null;
        const parentRoom = parentFolder.room_id ?? null;
        if (selfRoom !== parentRoom) {
          return NextResponse.json(
            { message: "Folder must remain in the same room." },
            { status: 400 }
          );
        }
        newParentId = normalized;
      } else {
        newParentId = null;
      }
    }

    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (wantsRename) updatePayload.name = (name as string).trim();
    if (wantsReparent) updatePayload.parent_id = newParentId;

    const { error: updateError } = await (adminClient as any)
      .from("folders")
      .update(updatePayload)
      .eq("id", folderId)
      .eq("application_id", applicationId);

    if (updateError) {
      throw updateError;
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to rename folder", error);
    const message =
      error instanceof Error ? error.message : "Internal server error.";
    return NextResponse.json({ message }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: Params) {
  const { applicationId, folderId } = await context.params;

  if (!applicationId || !folderId) {
    return NextResponse.json(
      { message: "Missing application or folder identifier." },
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

    const { data: folder, error: folderError } = await client
      .from("folders")
      .select("id, application_id, created_by")
      .eq("id", folderId)
      .eq("application_id", applicationId)
      .maybeSingle();

    if (folderError || !folder) {
      return NextResponse.json(
        { message: "Folder not found." },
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
      allowedRoles.has(role ?? "") || folder.created_by === userId;

    if (!canDelete) {
      return NextResponse.json(
        { message: "You are not allowed to delete this folder." },
        { status: 403 }
      );
    }

    const adminClient = await createServerAdminClient();

    const allFolderIds = await getAllSubfolderIds(
      adminClient,
      folderId,
      applicationId
    );

    const { data: files, error: filesError } = await (adminClient as any)
      .from("files")
      .select("id, file_path")
      .eq("application_id", applicationId)
      .in("folder_id", allFolderIds);

    if (filesError) {
      console.error("Error fetching folder files:", filesError);
    }

    if (files && files.length > 0) {
      const filePaths = files.map((f: any) => f.file_path).filter(Boolean);
      if (filePaths.length > 0) {
        const { error: storageError } = await adminClient.storage
          .from("files")
          .remove(filePaths);

        if (storageError) {
          console.error("Storage deletion failed", storageError);
        }
      }

      const fileIds = files.map((f: any) => f.id);
      const { error: filesDeleteError } = await (adminClient as any)
        .from("files")
        .delete()
        .in("id", fileIds);

      if (filesDeleteError) {
        console.error("Error deleting file records:", filesDeleteError);
      }
    }

    const foldersToDelete = [...allFolderIds].reverse();
    for (const folderIdToDelete of foldersToDelete) {
      const { error: deleteError } = await adminClient
        .from("folders")
        .delete()
        .eq("id", folderIdToDelete);

      if (deleteError) {
        console.error("Error deleting folder:", deleteError);
        throw deleteError;
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete folder", error);
    const message =
      error instanceof Error ? error.message : "Internal server error.";
    return NextResponse.json({ message }, { status: 500 });
  }
}
