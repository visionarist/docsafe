import { createServerClient } from '@supabase/ssr'
import {Database} from "@/lib/types";
import {supabaseServerFetch} from "@/lib/supabase/internal-url";

export interface ServerAdminClient {
    rpc: (functionName: string, args?: Record<string, unknown>) => Promise<{ data: any; error: any }>;
    storage: {
        from: (bucket: string) => {
            remove: (paths: string[]) => Promise<{ data?: any; error: any }>;
            createSignedUrl: (path: string, expiresIn: number, options?: { download?: boolean }) => Promise<{ data?: { signedUrl?: string }; error: any }>;
        };
    };
    auth: {
        admin: {
            updateUserById: (id: string, attrs: Record<string, unknown>) => Promise<{ data?: any; error: any }>;
            inviteUserByEmail: (email: string, options?: Record<string, unknown>) => Promise<{ data?: any; error: any }>;
        };
    };
    from: (table: string) => {
        select: (columns?: string) => any;
        insert: (values: Record<string, unknown>) => Promise<{ data?: any; error: any }>;
        delete: () => {
            eq: (column: string, value: unknown) => Promise<{ data?: any; error: any }>;
        };
    };
}

export async function createServerAdminClient(): Promise<ServerAdminClient> {
    return createServerClient<Database, "public">(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.PRIVATE_SUPABASE_SERVICE_KEY!,
        {
            global: {fetch: supabaseServerFetch()},
            cookies: {
                getAll: () => [],
                setAll: () => {},
            },
            auth: {
                persistSession: false,
                autoRefreshToken: false,
            },
            db: {
                schema: 'public'
            },
        }
    ) as unknown as ServerAdminClient;
}