import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";
import { createServerAdminClient } from "@/lib/supabase/serverAdminClient";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { invitationId, organizationId } = body;

    if (!invitationId || !organizationId) {
      return NextResponse.json(
        { error: "Missing required fields: invitationId, organizationId" },
        { status: 400 }
      );
    }

    const supabase = await createSSRDocSafeClient();
    const client = supabase.getSupabaseClient();

    const { data: authUser, error: authError } = await client.auth.getUser();
    if (authError || !authUser?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: organization, error: orgError } = await client
      .from("organizations")
      .select("id")
      .eq("id", organizationId)
      .maybeSingle();

    if (orgError || !organization) {
      return NextResponse.json(
        { error: "Organization not found" },
        { status: 404 }
      );
    }

    // Check if user has permission to cancel invitations
    const { data: orgProfile } = await client
      .from("organization_profiles")
      .select("role")
      .eq("organization_id", organizationId)
      .eq("profile_id", authUser.user.id)
      .maybeSingle();

    if (!orgProfile || (orgProfile.role !== "admin" && orgProfile.role !== "advisor")) {
      return NextResponse.json(
        { error: "You do not have permission to cancel invitations" },
        { status: 403 }
      );
    }

    const adminClient = await createServerAdminClient();

    const { data: orgInvitation, error: orgInvError } = await adminClient
      .from("organization_invitations")
      .select("id, email, role, accepted_at, organization_id")
      .eq("id", invitationId)
      .eq("organization_id", organizationId)
      .maybeSingle();

    if (orgInvError || !orgInvitation) {
      return NextResponse.json(
        { error: "Invitation not found" },
        { status: 404 }
      );
    }

    // Only allow canceling pending invitations
    if (orgInvitation.accepted_at) {
      return NextResponse.json(
        { error: "Cannot cancel an accepted invitation" },
        { status: 400 }
      );
    }

    // Delete the organization invitation
    const { error: deleteError } = await (adminClient as any)
      .from("organization_invitations")
      .delete()
      .eq("id", invitationId);

    if (deleteError) {
      return NextResponse.json(
        { error: "Failed to cancel invitation" },
        { status: 500 }
      );
    }

    // If there's a pending organization_profile for this invitation, delete it
    if (orgInvitation.email) {
      const { data: profile } = await adminClient
        .from("profiles")
        .select("id")
        .eq("email", orgInvitation.email)
        .maybeSingle();

      if (profile) {
        const { data: pendingOrgProfile } = await adminClient
          .from("organization_profiles")
          .select("id, status")
          .eq("organization_id", organizationId)
          .eq("profile_id", profile.id)
          .eq("role", orgInvitation.role)
          .maybeSingle();

        if (pendingOrgProfile && pendingOrgProfile.status !== "active") {
          await (adminClient as any)
            .from("organization_profiles")
            .delete()
            .eq("id", pendingOrgProfile.id);
        }
      }
    }

    return NextResponse.json({
      success: true,
      message: "Invitation canceled successfully",
    });
  } catch (error) {
    console.error("Error canceling organization invitation:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

