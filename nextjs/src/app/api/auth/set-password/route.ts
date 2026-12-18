import { NextResponse } from "next/server";
import { createServerAdminClient } from "@/lib/supabase/serverAdminClient";
import { Database } from "@/lib/types";

type SetPasswordBody = {
  token: string;
  password: string;
  applicationId?: string | null;
};

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as SetPasswordBody;
    const { token, password, applicationId } = body;

    if (!token || !password) {
      return NextResponse.json(
        { error: "Missing required fields: token, password" },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters" },
        { status: 400 }
      );
    }

    const adminClient = await createServerAdminClient();

    const { data: invitation, error: invitationError } = await adminClient
      .from("organization_invitations")
      .select("*")
      .eq("token", token)
      .maybeSingle();

    if (invitationError || !invitation) {
      return NextResponse.json(
        { error: "Invitation not found or invalid token" },
        { status: 404 }
      );
    }

    const invitationData =
      invitation as Database["public"]["Tables"]["organization_invitations"]["Row"];

    const expiresAt = new Date(invitationData.expires_at);
    if (expiresAt < new Date()) {
      return NextResponse.json(
        { error: "This invitation has expired" },
        { status: 400 }
      );
    }

    const email = invitationData.email;

    const { data: profileRow, error: profileError } = await adminClient
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (profileError || !profileRow) {
      return NextResponse.json(
        { error: "User not found for this invitation" },
        { status: 404 }
      );
    }

    const userId = (profileRow as Database["public"]["Tables"]["profiles"]["Row"]).id;

    const { error: updateError } =
      await adminClient.auth.admin.updateUserById(userId, {
        password,
      });

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message || "Failed to update password" },
        { status: 500 }
      );
    }

    const { data: existingOrgProfile } = await adminClient
      .from("organization_profiles")
      .select("id, status")
      .eq("organization_id", invitationData.organization_id)
      .eq("profile_id", userId)
      .maybeSingle();

    if (!existingOrgProfile) {
      return NextResponse.json(
        { error: "Organization membership not found" },
        { status: 404 }
      );
    }

    const orgProfileRow =
      existingOrgProfile as Database["public"]["Tables"]["organization_profiles"]["Row"];
    const orgProfileUpdate: Database["public"]["Tables"]["organization_profiles"]["Update"] = {
      status: "active",
    };

    const { error: orgProfileUpdateError } = await (adminClient as any)
      .from("organization_profiles")
      .update(orgProfileUpdate)
      .eq("id", orgProfileRow.id);

    if (orgProfileUpdateError) {
      return NextResponse.json(
        { error: "Failed to update organization membership" },
        { status: 500 }
      );
    }

    const now = new Date().toISOString();

    await (adminClient as any)
      .from("organization_invitations")
      .update({ accepted_at: now })
      .eq("id", invitationData.id);

    const redirectTo =
      invitationData.role === "advisor"
        ? "/app"
        : applicationId
        ? `/app/applications/${applicationId}`
        : "/app";

    return NextResponse.json({
      success: true,
      email,
      redirectTo,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}


