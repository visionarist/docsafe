"use client";

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createSPASassClient } from '@/lib/supabase/client';

export default function Home() {
  const router = useRouter();

  useEffect(() => {
    async function checkAuthAndRedirect() {
      try {
        const supabase = await createSPASassClient();
        const client = supabase.getSupabaseClient();
        const { data: { user } } = await client.auth.getUser();
        
        if (user) {
          router.replace('/app');
        } else {
          router.replace('/auth/login');
        }
      } catch (error) {
        console.error('Error checking auth:', error);
        router.replace('/auth/login');
      }
    }

    checkAuthAndRedirect();
  }, [router]);

  return (
    <div className="flex items-center justify-center min-h-screen">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
    </div>
  );
}