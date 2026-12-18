import { NextResponse } from "next/server";
import { createServerAdminClient } from "@/lib/supabase/serverAdminClient";

type OnboardingBody = {
  companyName: string;
  siren: string;
  address: string;
  zipcode: string;
  city: string;
  country: string;
  teamSize?: string | null;
  sector?: string | null;
  sectorOther?: string | null;
  adminEmail: string;
  adminPassword: string;
  adminFirstName: string;
  adminLastName: string;
};

export async function POST(request: Request) {
  if (process.env.DISABLE_SIGNUP === "true") {
    return NextResponse.json(
      { error: "Sign-up is disabled on this instance" },
      { status: 403 }
    );
  }

  try {
    const body = (await request.json()) as OnboardingBody;
    const {
      companyName,
      siren,
      address,
      zipcode,
      city,
      country,
      teamSize,
      sector,
      sectorOther,
      adminEmail,
      adminPassword,
      adminFirstName,
      adminLastName,
    } = body;

    if (
      !companyName ||
      !siren ||
      !address ||
      !zipcode ||
      !city ||
      !country ||
      !adminEmail ||
      !adminPassword ||
      !adminFirstName ||
      !adminLastName
    ) {
      return NextResponse.json(
        { error: "Missing required onboarding fields" },
        { status: 400 }
      );
    }

    if (adminPassword.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters" },
        { status: 400 }
      );
    }

    const adminClient = await createServerAdminClient();

    const {
      data: { user },
      error: createUserError,
    } = await (adminClient as any).auth.admin.createUser({
      email: adminEmail,
      password: adminPassword,
      email_confirm: true,
    });

    if (createUserError || !user) {
      console.error("Error creating user:", createUserError);
      return NextResponse.json(
        {
          error:
            createUserError?.message ||
            "Failed to create user for onboarding",
        },
        { status: 500 }
      );
    }

    const userId = user.id as string;

    const organizationSettings: Record<string, unknown> = {
      siren: siren,
      address: address,
      zipcode: zipcode,
      city: city,
      country: country,
      teamSize: teamSize || null,
      sector: sector || null,
      sectorOther: sectorOther || null,
    };

    const { error: profileError } = await (adminClient as any)
      .from("profiles")
      .upsert(
        {
          id: userId,
          email: adminEmail,
          fistname: adminFirstName,
          lastname: adminLastName,
          marketing_preferences: null,
          start_guide: true,
        },
        { onConflict: "id" }
      );

    if (profileError) {
      console.error("Error creating user profile:", profileError);
      return NextResponse.json(
        { error: "Failed to create user profile" },
        { status: 500 }
      );
    }

    const {
      data: organization,
      error: organizationError,
    } = await (adminClient as any)
      .from("organizations")
      .insert({
        name: companyName,
        description: null,
        settings: organizationSettings,
      })
      .select("*")
      .single();

    if (organizationError || !organization) {
      console.error("Error creating organization:", organizationError);
      return NextResponse.json(
        { error: "Failed to create organization" },
        { status: 500 }
      );
    }

    const { error: orgProfileError } = await (adminClient as any)
      .from("organization_profiles")
      .insert({
        organization_id: organization.id,
        profile_id: userId,
        role: "admin",
        status: "active",
      });

    if (orgProfileError) {
      console.error("Error linking user to organization:", orgProfileError);
      return NextResponse.json(
        { error: "Failed to link user to organization" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      organizationId: organization.id as string,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Internal server error";
    console.error("Onboarding error:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
