import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";
import { createServerAdminClient } from "@/lib/supabase/serverAdminClient";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { invitationId, applicationId } = body;

    if (!invitationId || !applicationId) {
      return NextResponse.json(
        { error: "Missing required fields: invitationId, applicationId" },
        { status: 400 }
      );
    }

    const supabase = await createSSRDocSafeClient();
    const client = supabase.getSupabaseClient();

    const { data: authUser, error: authError } = await client.auth.getUser();
    if (authError || !authUser?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: application, error: appError } = await client
      .from("applications")
      .select("id, organization_id, owner_id")
      .eq("id", applicationId)
      .maybeSingle();

    if (appError || !application) {
      return NextResponse.json(
        { error: "Application not found" },
        { status: 404 }
      );
    }

    const adminClient = await createServerAdminClient();

    const { data: appInvitation, error: appInvError } = await adminClient
      .from("application_invitations")
      .select("id, profile_id, application_id")
      .eq("id", invitationId)
      .eq("application_id", applicationId)
      .maybeSingle();

    if (appInvError || !appInvitation) {
      return NextResponse.json(
        { error: "Invitation not found" },
        { status: 404 }
      );
    }

    const { profile_id: profileId } = appInvitation;

    const { error: deleteAppInvError } = await adminClient
      .from("application_invitations")
      .delete()
      .eq("id", invitationId);

    if (deleteAppInvError) {
      return NextResponse.json(
        { error: "Failed to remove access" },
        { status: 500 }
      );
    }

    const { data: organizationApplications } = await adminClient
      .from("applications")
      .select("id")
      .eq("organization_id", application.organization_id);

    const applicationIds =
      organizationApplications?.map((app: { id: string }) => app.id) || [];

    const { data: otherAppInvitations } =
      applicationIds.length > 0
        ? await adminClient
            .from("application_invitations")
            .select("id")
            .eq("profile_id", profileId)
            .in("application_id", applicationIds)
        : { data: [] };

    if (!otherAppInvitations || otherAppInvitations.length === 0) {
      await (adminClient as any)
        .from("organization_profiles")
        .delete()
        .eq("organization_id", application.organization_id)
        .eq("profile_id", profileId)
        .eq("role", "customer");
    }

    return NextResponse.json({
      success: true,
      message: "Access removed successfully",
    });
  } catch (error) {
    console.error("Error removing access:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

