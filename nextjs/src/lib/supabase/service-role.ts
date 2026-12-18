import { createClient } from "@supabase/supabase-js";
import { Database } from "@/lib/types";
import { SassClient, ClientType } from "@/lib/supabase/unified";

export function createServiceRoleDocSafeClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.PRIVATE_SUPABASE_SERVICE_KEY;
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or PRIVATE_SUPABASE_SERVICE_KEY.");
  }
  const client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return new SassClient(client as never, ClientType.SERVER);
}
