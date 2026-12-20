// Lets the server reach Supabase at a different address than the browser does.
//
// NEXT_PUBLIC_SUPABASE_URL is the address the browser uses. When the app runs
// in a container or a pod, that address may not lead to Supabase from there:
// with the local stack it is http://127.0.0.1:54321, which inside a container
// is the container itself. Set SUPABASE_INTERNAL_URL to the address that works
// from where the server runs (for example http://host.docker.internal:54321).
//
// Only the transport changes. Server clients are still created with the public
// URL, so the session cookie keeps the name the browser gave it and signed
// storage URLs handed to the browser still point at the public address.
// Leave SUPABASE_INTERNAL_URL unset when the public URL works from the server.

// The address without trailing slash, with its path when Supabase is published
// under one (https://example.com/supabase).
function base(value: string | undefined): string | null {
    if (!value) return null;
    try {
        const url = new URL(value);
        return (url.origin + url.pathname).replace(/\/+$/, "");
    } catch {
        return null;
    }
}

/**
 * A `fetch` for server-side Supabase clients that sends requests made to the
 * public Supabase URL to SUPABASE_INTERNAL_URL instead. Returns `undefined`
 * (use the default fetch) when no internal URL is configured.
 */
export function supabaseServerFetch(): typeof fetch | undefined {
    const publicBase = base(process.env.NEXT_PUBLIC_SUPABASE_URL);
    const internalBase = base(process.env.SUPABASE_INTERNAL_URL);
    if (!publicBase || !internalBase || publicBase === internalBase) {
        return undefined;
    }

    const rewrite = (url: string) =>
        url === publicBase || url.startsWith(`${publicBase}/`)
            ? internalBase + url.slice(publicBase.length)
            : url;

    return (input, init) => {
        if (typeof input === "string") {
            return fetch(rewrite(input), init);
        }
        if (input instanceof URL) {
            return fetch(rewrite(input.href), init);
        }
        const target = rewrite(input.url);
        return fetch(target === input.url ? input : new Request(target, input), init);
    };
}
