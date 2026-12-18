// src/app/api/auth/callback/route.ts
import { NextResponse } from 'next/server'
import { createSSRDocSafeClient } from "@/lib/supabase/server";

function getBaseUrl(request: Request): string {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
    if (siteUrl) return siteUrl.replace(/\/$/, "")
    const url = new URL(request.url)
    return `${url.protocol}//${url.host}`
}

export async function GET(request: Request) {
    const requestUrl = new URL(request.url)
    const code = requestUrl.searchParams.get('code')
    const isMagicLink = requestUrl.searchParams.get('magic_link') === '1'
    const baseUrl = getBaseUrl(request)

    if (code) {
        const supabase = await createSSRDocSafeClient()
        const client = supabase.getSupabaseClient()

        // Exchange the code for a session
        await supabase.exchangeCodeForSession(code)

        // Magic link bypasses MFA
        if (!isMagicLink) {
            const { data: aal, error: aalError } = await client.auth.mfa.getAuthenticatorAssuranceLevel()

            if (aalError) {
                console.error('Error checking MFA status:', aalError)
                return NextResponse.redirect(`${baseUrl}/auth/login`)
            }

            if (aal.nextLevel === 'aal2' && aal.nextLevel !== aal.currentLevel) {
                return NextResponse.redirect(`${baseUrl}/auth/2fa`)
            }
        }

        return NextResponse.redirect(`${baseUrl}/app`)
    }

    return NextResponse.redirect(`${baseUrl}/auth/login`)
}