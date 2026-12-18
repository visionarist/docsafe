import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";
import { createServerAdminClient } from "@/lib/supabase/serverAdminClient";
import { upsertContactForOrganization } from "@/lib/contacts/upsertContactForOrganization";

type ImportRow = {
  email: string;
  firstname: string | null;
  lastname: string | null;
  phone: string | null;
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { organizationId, rows } = body as {
      organizationId?: string;
      rows?: ImportRow[];
    };

    if (!organizationId || !Array.isArray(rows)) {
      return NextResponse.json(
        { error: "Missing required fields: organizationId, rows" },
        { status: 400 }
      );
    }

    if (rows.length > 500) {
      return NextResponse.json(
        { error: "Too many rows (max 500 per import)" },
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
        { error: "You do not have permission to import contacts" },
        { status: 403 }
      );
    }

    const adminClient = await createServerAdminClient();
    const errors: { index: number; message: string }[] = [];
    let processed = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const email = typeof row.email === "string" ? row.email.trim() : "";
      if (!email) {
        errors.push({ index: i + 1, message: "Missing email" });
        continue;
      }

      const result = await upsertContactForOrganization(adminClient, organizationId, {
        email,
        firstname:
          typeof row.firstname === "string" && row.firstname.trim()
            ? row.firstname.trim()
            : null,
        lastname:
          typeof row.lastname === "string" && row.lastname.trim()
            ? row.lastname.trim()
            : null,
        phone:
          typeof row.phone === "string" && row.phone.trim() ? row.phone.trim() : null,
      });

      if (!result.ok) {
        errors.push({ index: i + 1, message: result.error });
        continue;
      }
      processed += 1;
    }

    return NextResponse.json({
      success: true,
      processed,
      failed: errors.length,
      errors,
    });
  } catch (error) {
    console.error("Error in import contacts:", error);
    const message =
      error instanceof Error ? error.message : "Internal server error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
