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

    const { profileId } = appInvitation;

    const { data: orgProfile } = await adminClient
      .from("organization_profiles")
      .select("id, status")
      .eq("organization_id", application.organization_id)
      .eq("profile_id", profileId)
      .maybeSingle();

    if (orgProfile && orgProfile.status !== "active") {
      await (adminClient as any)
        .from("organization_profiles")
        .delete()
        .eq("id", orgProfile.id);
    }
    
    const { data: profile } = await adminClient
      .from("profiles")
      .select("email")
      .eq("id", profileId)
      .maybeSingle();

    let orgInvitation = null;
    if (profile?.email) {
      const { data: orgInv } = await adminClient
        .from("organization_invitations")
        .select("id, accepted_at")
        .eq("organization_id", application.organization_id)
        .eq("email", profile.email)
        .maybeSingle();
      orgInvitation = orgInv;
    }

    const { error: deleteAppInvError } = await (adminClient as any)
      .from("application_invitations")
      .delete()
      .eq("id", invitationId);

    if (deleteAppInvError) {
      return NextResponse.json(
        { error: "Failed to cancel invitation" },
        { status: 500 }
      );
    }

    if (orgInvitation && !orgInvitation.accepted_at) {
      await (adminClient as any)
        .from("organization_invitations")
        .delete()
        .eq("id", orgInvitation.id);
    }

    return NextResponse.json({
      success: true,
      message: "Invitation canceled successfully",
    });
  } catch (error) {
    console.error("Error canceling invitation:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

