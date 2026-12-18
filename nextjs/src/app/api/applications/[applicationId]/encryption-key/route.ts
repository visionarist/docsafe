import { NextResponse } from "next/server";
import { createSSRDocSafeClient } from "@/lib/supabase/server";
import { createServerAdminClient } from "@/lib/supabase/serverAdminClient";
import {
  decryptApplicationKey,
  encryptApplicationKey,
  generateApplicationKey,
} from "@/lib/encryptionServer";

type Params = {
  params: Promise<{ applicationId: string }>;
};

export async function GET(request: Request, context: Params) {
  const { applicationId } = await context.params;

  if (!applicationId) {
    return NextResponse.json(
      { message: "Missing application identifier." },
      { status: 400 }
    );
  }

  try {
    const supabase = await createSSRDocSafeClient();
    const client = supabase.getSupabaseClient();

    const { data: authUser, error: authError } = await client.auth.getUser();
    if (authError || !authUser?.user) {
      return NextResponse.json({ message: "Unauthorized." }, { status: 401 });
    }

    const { data: app, error: appError } = await client
      .from("applications")
      .select("id")
      .eq("id", applicationId)
      .maybeSingle();

    if (appError || !app) {
      return NextResponse.json(
        { message: "Application not found." },
        { status: 404 }
      );
    }

    const adminClient = await createServerAdminClient();
    const { data: keyRow, error: keyError } = await (adminClient as any)
      .from("application_encryption_keys")
      .select("encrypted_key")
      .eq("application_id", applicationId)
      .maybeSingle();

    let plainKey: string;

    if (keyError || !keyRow?.encrypted_key) {
      plainKey = generateApplicationKey();
      const encrypted = encryptApplicationKey(plainKey);
      await (adminClient as any)
        .from("application_encryption_keys")
        .insert({
          application_id: applicationId,
          encrypted_key: encrypted,
        });
    } else {
      plainKey = decryptApplicationKey(keyRow.encrypted_key);
    }

    return NextResponse.json({ key: plainKey });
  } catch (error) {
    if (error instanceof Error && error.message.includes("FILE_ENCRYPTION_MASTER_KEY")) {
      return NextResponse.json(
        { message: "Encryption not configured." },
        { status: 503 }
      );
    }
    console.error("Encryption key fetch failed", error);
    return NextResponse.json(
      { message: "Internal server error." },
      { status: 500 }
    );
  }
}
