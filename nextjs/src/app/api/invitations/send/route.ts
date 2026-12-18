import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";
import { createServerAdminClient } from "@/lib/supabase/serverAdminClient";
import { Database } from "@/lib/types";
import crypto from "crypto";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, role, organizationId, applicationId, participantType, contactId, firstname, lastname, phone } = body;

    if (!email || !role || !organizationId) {
      return NextResponse.json(
        { error: "Missing required fields: email, role, organizationId" },
        { status: 400 }
      );
    }

    if (role === "admin") {
      return NextResponse.json(
        { error: "Inviting users with admin role is not allowed" },
        { status: 400 }
      );
    }

    if (role === "customer" && !applicationId) {
      return NextResponse.json(
        { error: "Missing required field: applicationId for customer invitations" },
        { status: 400 }
      );
    }

    if (role === "customer" && !participantType) {
      return NextResponse.json(
        { error: "Missing required field: participantType for customer invitations" },
        { status: 400 }
      );
    }

    const supabase = await createSSRDocSafeClient();
    const client = supabase.getSupabaseClient();

    const { data: authUser, error: authError } = await client.auth.getUser();
    if (authError || !authUser?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { data: membership } = await client
      .from("organization_profiles")
      .select("role")
      .eq("organization_id", organizationId)
      .eq("profile_id", authUser.user.id)
      .maybeSingle();

    if (!membership) {
      return NextResponse.json(
        { error: "You are not a member of this organization" },
        { status: 403 }
      );
    }

    const adminClient = await createServerAdminClient();

    let contactIdToUse: string | null = contactId || null;
    let contactFirstname: string | null = null;
    let contactLastname: string | null = null;
    if (role === "customer") {
      if (firstname.trim()) contactFirstname = firstname.trim();
      if (lastname.trim()) contactLastname = lastname.trim();
    }

    if (role === "customer" && !contactIdToUse) {
      const { data: existingContact } = await adminClient
        .from("contacts")
        .select("id")
        .eq("email", email)
        .maybeSingle();

      if (existingContact) {
        contactIdToUse = existingContact.id;
        const { data: existingOrgContact } = await adminClient
          .from("organization_contacts")
          .select("id")
          .eq("organization_id", organizationId)
          .eq("contact_id", contactIdToUse)
          .maybeSingle();

        if (!existingOrgContact) {
          await adminClient
            .from("organization_contacts")
            .insert({
              organization_id: organizationId,
              contact_id: contactIdToUse,
            });
        }
      } else {
        const contactInsert: Record<string, unknown> = { email };
        if (firstname.trim()) contactInsert.firstname = firstname.trim();
        if (lastname.trim()) contactInsert.lastname = lastname.trim();
        if (phone.trim()) contactInsert.phone = phone.trim();
        const { data: newContact, error: contactError } = await (adminClient as any)
          .from("contacts")
          .insert(contactInsert)
          .select("id")
          .single();

        if (contactError || !newContact) {
          return NextResponse.json(
            { error: "Failed to create contact" },
            { status: 500 }
          );
        }

        contactIdToUse = newContact.id;

        await adminClient
          .from("organization_contacts")
          .insert({
            organization_id: organizationId,
            contact_id: contactIdToUse,
          });
      }
    }

    if (role === "customer" && contactIdToUse && (!contactFirstname || !contactLastname)) {
      const { data: contactRow } = await (adminClient as any)
        .from("contacts")
        .select("firstname, lastname")
        .eq("id", contactIdToUse)
        .maybeSingle();
      if (contactRow) {
        if (!contactFirstname && contactRow.firstname) contactFirstname = contactRow.firstname;
        if (!contactLastname && contactRow.lastname) contactLastname = contactRow.lastname;
      }
    }

    const { data: existingProfile } = await adminClient
      .from("profiles")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    const existingProfileId = existingProfile
        ? (existingProfile as Database["public"]["Tables"]["profiles"]["Row"]).id
        : null;
    let existingMember: Database["public"]["Tables"]["organization_profiles"]["Row"] | null = null;
    let profileData: Database["public"]["Tables"]["profiles"]["Row"] | null = null;
    let newUserId: string | null = null;
    let newInvitation: Database["public"]["Tables"]["organization_invitations"]["Row"] | null = null;
    let activateImmediately = false;

    if (existingProfile) {
      profileData = existingProfile as Database["public"]["Tables"]["profiles"]["Row"];
      const { data: member } = await adminClient
        .from("organization_profiles")
        .select("status, role")
        .eq("organization_id", organizationId)
        .eq("profile_id", profileData.id)
        .maybeSingle();

      if (member) {
        existingMember = member as Database["public"]["Tables"]["organization_profiles"]["Row"];
        if (existingMember.status === "active" && role !== "customer") {
          return NextResponse.json(
            { error: "User is already a member of this organization" },
            { status: 400 }
          );
        }
      }

      if (role === "customer" && applicationId) {
        const { data: existingAppInvitation } = await adminClient
          .from("application_invitations")
          .select("id")
          .eq("application_id", applicationId)
          .eq("profile_id", profileData.id)
          .maybeSingle();

        if (existingAppInvitation) {
          return NextResponse.json(
            { error: "This user has already been invited to this application" },
            { status: 400 }
          );
        }
      }
    }

    const isExistingActiveCustomer = 
      role === "customer" &&
      existingProfile &&
      existingMember &&
      existingMember.status === "active";

    if (isExistingActiveCustomer && applicationId && profileData) {
      if (contactFirstname || contactLastname) {
        await (adminClient as any)
          .from("profiles")
          .update({
            fistname: profileData.fistname ?? contactFirstname,
            lastname: profileData.lastname ?? contactLastname,
            updated_at: new Date().toISOString(),
          })
          .eq("id", profileData.id);
      }

      const appInvitationInsert: Database["public"]["Tables"]["application_invitations"]["Insert"] =
        {
          application_id: applicationId,
          profile_id: profileData.id,
          invited_by: authUser.user.id,
          contact_id: contactIdToUse,
          participant_type: participantType || null,
        };

      const { data: appInvitation, error: appInviteError } = await (adminClient as any)
        .from("application_invitations")
        .insert(appInvitationInsert)
        .select()
        .single();

      if (appInviteError || !appInvitation) {
        console.error("Error creating application_invitation:", appInviteError);
        return NextResponse.json(
          { error: appInviteError?.message || "Failed to create application invitation" },
          { status: 500 }
        );
      }

      const appInvitationData = appInvitation as Database["public"]["Tables"]["application_invitations"]["Row"];
      return NextResponse.json({
        success: true,
        invitation: {
          id: appInvitationData.id,
          email: email,
          role: role,
          expires_at: null,
        },
        emailSent: false,
      });
    }

    const { data: existingInvitation } = await adminClient
      .from("organization_invitations")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("email", email)
      .is("accepted_at", null)
      .maybeSingle();

    if (existingInvitation && !applicationId) {
      return NextResponse.json(
        { error: "An invitation has already been sent to this email" },
        { status: 400 }
      );
    }

    if (!existingInvitation) {
      const token = crypto.randomBytes(32).toString("base64url");
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 7);

      const invitationInsert: Database["public"]["Tables"]["organization_invitations"]["Insert"] = {
          organization_id: organizationId,
          email: email,
          role: role as "admin" | "advisor" | "customer",
        invited_by: authUser.user.id,
          token: token,
          expires_at: expiresAt.toISOString(),
      };

      const { data: invitation, error: insertError } = await (adminClient as any)
        .from("organization_invitations")
        .insert(invitationInsert)
        .select()
        .single();

      newInvitation = invitation;
      if (insertError || !invitation) {
        return NextResponse.json(
          { error: insertError?.message || "Failed to create invitation" },
          { status: 500 }
        );
      }

      const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
      const invitationType = role === "advisor" ? "organization" : "application";
      const invitationUrl = `${siteUrl}/auth/set-password?token=${token}&type=${invitationType}${applicationId ? `&applicationId=${applicationId}` : ''}`;

      const { data: inviteUserData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(
        email,
        { redirectTo: invitationUrl }
      );

      if (inviteError) {
        const isAlreadyRegisteredError =
          typeof inviteError.message === "string" &&
          inviteError.message.toLowerCase().includes("already been registered");

        console.error("[invite/send] inviteUserByEmail error", {
          email,
          message: inviteError.message,
          isAlreadyRegisteredError,
          hasExistingProfile: Boolean(existingProfileId),
        });

        if (!isAlreadyRegisteredError || !existingProfileId) {
          const invitationData =
            invitation as Database["public"]["Tables"]["organization_invitations"]["Row"];
          await (adminClient as any)
            .from("organization_invitations")
            .delete()
            .eq("id", invitationData.id);

          return NextResponse.json(
            {
              error:
                inviteError.message ||
                "Failed to create user and send invitation email",
            },
            { status: 500 }
          );
        }
        newUserId = existingProfileId;
        activateImmediately = true;
      } else {
        newUserId = inviteUserData?.user?.id || existingProfileId;
      }

      if (!newUserId) {
        const invitationData = invitation as Database["public"]["Tables"]["organization_invitations"]["Row"];
        await (adminClient as any)
          .from("organization_invitations")
          .delete()
          .eq("id", invitationData.id);

        return NextResponse.json(
          { error: "Failed to get user ID after creation" },
          { status: 500 }
        );
      }

      console.log("[invite/send] resolved user for org membership", {
        email,
        newUserId,
        activateImmediately,
      });

      if (role === "customer" && newUserId && (contactFirstname || contactLastname)) {
        await (adminClient as any)
          .from("profiles")
          .update({
            fistname: contactFirstname,
            lastname: contactLastname,
            updated_at: new Date().toISOString(),
          })
          .eq("id", newUserId);
      }

      const { data: existingOrgProfile } = await adminClient
        .from("organization_profiles")
        .select("id")
        .eq("organization_id", organizationId)
        .eq("profile_id", newUserId)
        .maybeSingle();
      
      const orgStatus: Database["public"]["Tables"]["organization_profiles"]["Row"]["status"] =
        activateImmediately ? "active" : "pending";

      const orgProfileData: Database["public"]["Tables"]["organization_profiles"]["Insert"] = {
        organization_id: organizationId,
        profile_id: newUserId,
        role: role as "admin" | "advisor" | "customer",
        status: orgStatus,
      };

      if (existingOrgProfile) {
        const orgProfileUpdate: Database["public"]["Tables"]["organization_profiles"]["Update"] = {
          role: role as "admin" | "advisor" | "customer",
          status: orgStatus,
        };

        const orgProfileRow =
          existingOrgProfile as Database["public"]["Tables"]["organization_profiles"]["Row"];
        const { error: updateError } = await (adminClient as any)
          .from("organization_profiles")
          .update(orgProfileUpdate)
          .eq("id", orgProfileRow.id);

        if (updateError) {
          console.error("Error updating organization_profile:", updateError);
          return NextResponse.json(
            { error: "Failed to update organization membership" },
            { status: 500 }
          );
        }

        console.log("[invite/send] updated organization_profile", {
          id: orgProfileRow.id,
          status: orgStatus,
          email,
        });
      } else {
        const { error: orgProfileError } = await (adminClient as any)
          .from("organization_profiles")
          .insert(orgProfileData);

        if (orgProfileError) {
          console.error("Error creating organization_profile:", orgProfileError);
          return NextResponse.json(
            { error: "Failed to create organization membership" },
            { status: 500 }
          );
        }

        console.log("[invite/send] created organization_profile", {
          organizationId,
          profileId: newUserId,
          status: orgStatus,
          email,
        });
      }
    }

    if (role === "customer" && applicationId) {
      const appInvitationInsert: Database["public"]["Tables"]["application_invitations"]["Insert"] =
        {
          application_id: applicationId,
          profile_id: newUserId || existingProfileId || '',
          invited_by: authUser.user.id,
          contact_id: contactIdToUse,
          participant_type: participantType || null,
        };

      const { error: appInviteError } = await (adminClient as any)
        .from("application_invitations")
        .insert(appInvitationInsert);

      if (appInviteError) {
        console.error("Error creating application_invitation:", appInviteError);
        return NextResponse.json(
          { error: "Failed to create application invitation" },
          { status: 500 }
        );
      }
    }

    const invitationData = (existingInvitation || newInvitation) as Database["public"]["Tables"]["organization_invitations"]["Row"];
    return NextResponse.json({
      success: true,
      invitation: {
        id: invitationData.id,
        email: invitationData.email,
        role: invitationData.role,
        expires_at: invitationData.expires_at,
      },
      emailSent: true,
    });
  } catch (error) {
    console.error("Error in send invitation:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
