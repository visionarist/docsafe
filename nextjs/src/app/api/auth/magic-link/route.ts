import { NextResponse } from "next/server";
import { createServerAdminClient } from "@/lib/supabase/serverAdminClient";

export async function POST(request: Request) {
  try {
    const { email } = (await request.json()) as { email?: string };

    if (!email || typeof email !== "string") {
      return NextResponse.json(
        { error: "Email is required" },
        { status: 400 }
      );
    }

    const adminClient = await createServerAdminClient();
    const { data: profile } = await (adminClient as any)
      .from("profiles")
      .select("id")
      .eq("email", email.trim().toLowerCase())
      .maybeSingle();

    if (!profile) {
      return NextResponse.json(
        { exists: false, error: "Aucun compte trouvé avec cette adresse email" },
        { status: 404 }
      );
    }

    return NextResponse.json({ exists: true });
  } catch (err) {
    console.error("Magic link check failed:", err);
    return NextResponse.json(
      { error: "Une erreur s'est produite" },
      { status: 500 }
    );
  }
}
