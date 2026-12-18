import { NextResponse } from "next/server";
import crypto from "crypto";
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
      .select("id, organization_id")
      .eq("id", applicationId)
      .maybeSingle();

    if (appError || !application) {
      return NextResponse.json(
        { error: "Application not found" },
        { status: 404 }
      );
    }

    const { data: membership } = await client
      .from("organization_profiles")
      .select("role")
      .eq("organization_id", application.organization_id)
      .eq("profile_id", authUser.user.id)
      .maybeSingle();

    if (
      !membership ||
      (membership.role !== "admin" && membership.role !== "advisor")
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const adminClient = await createServerAdminClient();

    const { data: appInvitation, error: invErr } = await adminClient
      .from("application_invitations")
      .select("id, profile_id, application_id")
      .eq("id", invitationId)
      .eq("application_id", applicationId)
      .maybeSingle();

    if (invErr || !appInvitation) {
      return NextResponse.json(
        { error: "Invitation not found" },
        { status: 404 }
      );
    }

    const profileId = (appInvitation as { profile_id: string }).profile_id;

    const { data: orgProfile } = await adminClient
      .from("organization_profiles")
      .select("status")
      .eq("organization_id", application.organization_id)
      .eq("profile_id", profileId)
      .maybeSingle();

    if (orgProfile?.status === "active") {
      return NextResponse.json(
        { error: "This participant has already accepted" },
        { status: 400 }
      );
    }

    const { data: profile } = await adminClient
      .from("profiles")
      .select("email")
      .eq("id", profileId)
      .maybeSingle();

    if (!profile?.email) {
      return NextResponse.json(
        { error: "Profile email not found" },
        { status: 400 }
      );
    }

    const email = (profile as { email: string }).email;

    const { data: existingOrgInv } = await adminClient
      .from("organization_invitations")
      .select("id, accepted_at")
      .eq("organization_id", application.organization_id)
      .eq("email", email)
      .maybeSingle();

    if (existingOrgInv?.accepted_at) {
      return NextResponse.json(
        { error: "Organization invitation already accepted" },
        { status: 400 }
      );
    }

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
    const token = crypto.randomBytes(32).toString("base64url");
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    if (existingOrgInv && !existingOrgInv.accepted_at) {
      const { error: updErr } = await (adminClient as any)
        .from("organization_invitations")
        .update({
          token,
          expires_at: expiresAt.toISOString(),
        })
        .eq("id", existingOrgInv.id);

      if (updErr) {
        return NextResponse.json(
          { error: "Failed to refresh invitation" },
          { status: 500 }
        );
      }
    } else {
      const { error: insErr } = await (adminClient as any)
        .from("organization_invitations")
        .insert({
          organization_id: application.organization_id,
          email,
          role: "customer",
          invited_by: authUser.user.id,
          token,
          expires_at: expiresAt.toISOString(),
        });

      if (insErr) {
        return NextResponse.json(
          { error: insErr?.message || "Failed to create invitation" },
          { status: 500 }
        );
      }
    }

    const invitationUrl = `${siteUrl}/auth/set-password?token=${token}&type=application&applicationId=${applicationId}`;

    const { error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(
      email,
      {
        redirectTo: invitationUrl,
      }
    );

    if (inviteError) {
      console.error("resend-application inviteUserByEmail:", inviteError);
      return NextResponse.json(
        {
          error:
            inviteError.message || "Failed to send invitation email",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("resend-application:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
