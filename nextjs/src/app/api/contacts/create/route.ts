import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";
import { createServerAdminClient } from "@/lib/supabase/serverAdminClient";
import { upsertContactForOrganization } from "@/lib/contacts/upsertContactForOrganization";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, firstname, lastname, phone, organizationId } = body;

    if (!email || !organizationId) {
      return NextResponse.json(
        { error: "Missing required fields: email, organizationId" },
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

    if (!membership || (membership.role !== "admin" && membership.role !== "advisor")) {
      return NextResponse.json(
        { error: "You do not have permission to create contacts" },
        { status: 403 }
      );
    }

    const adminClient = await createServerAdminClient();
    const result = await upsertContactForOrganization(adminClient, organizationId, {
      email,
      firstname: firstname || null,
      lastname: lastname || null,
      phone: phone || null,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      contact: result.contact,
    });
  } catch (error) {
    console.error("Error in create contact:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
