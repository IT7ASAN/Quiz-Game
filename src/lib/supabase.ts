import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Supabase project credentials — the anon key is PUBLIC by design
// (Row Level Security protects the data). Fill these from your
// Supabase project: Project Settings → API.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(url && anonKey && url.startsWith('http'));

export const supabase: SupabaseClient | null = isSupabaseConfigured
    ? createClient(url!, anonKey!)
    : null;

if (!isSupabaseConfigured) {
    console.warn(
        '[quiz] Supabase not configured — set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env',
    );
}
