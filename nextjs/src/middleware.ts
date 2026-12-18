import { type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/middleware'

export async function middleware(request: NextRequest) {
    return await updateSession(request)
}

export const config = {
    matcher: [
        '/((?!_next|favicon.ico|.*\\.(?:ico|png|svg|jpg|jpeg|gif|webp)).*)',
    ],
}