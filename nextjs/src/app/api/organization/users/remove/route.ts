import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";
import { createServerAdminClient } from "@/lib/supabase/serverAdminClient";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { organizationProfileId, organizationId } = body;

    if (!organizationProfileId || !organizationId) {
      return NextResponse.json(
        {
          error: "Missing required fields: organizationProfileId, organizationId",
        },
        { status: 400 }
      );
    }

    const supabase = await createSSRDocSafeClient();
    const client = supabase.getSupabaseClient();

    const { data: authUser, error: authError } = await client.auth.getUser();
    if (authError || !authUser?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const adminClient = await createServerAdminClient();

    const { data: orgProfileToRemove, error: profileError } = await adminClient
      .from("organization_profiles")
      .select("id, organization_id, profile_id, role")
      .eq("id", organizationProfileId)
      .eq("organization_id", organizationId)
      .maybeSingle();

    if (profileError || !orgProfileToRemove) {
      return NextResponse.json(
        { error: "Organization member not found" },
        { status: 404 }
      );
    }

    if (orgProfileToRemove.role !== "advisor") {
      return NextResponse.json(
        { error: "Only collaborators (advisors) can be removed this way" },
        { status: 403 }
      );
    }

    const { data: requesterProfile } = await client
      .from("organization_profiles")
      .select("role")
      .eq("organization_id", organizationId)
      .eq("profile_id", authUser.user.id)
      .maybeSingle();

    if (!requesterProfile || requesterProfile.role !== "admin") {
      return NextResponse.json(
        { error: "Only admins can remove collaborators" },
        { status: 403 }
      );
    }

    const { error: deleteError } = await (adminClient as any)
      .from("organization_profiles")
      .delete()
      .eq("id", organizationProfileId);

    if (deleteError) {
      console.error("Error removing organization user:", deleteError);
      return NextResponse.json(
        { error: "Failed to remove collaborator" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Collaborator removed successfully",
    });
  } catch (error) {
    console.error("Error removing organization user:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
