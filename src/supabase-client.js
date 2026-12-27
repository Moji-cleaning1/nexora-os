import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { CONFIG, isSupabaseConfigured } from "./config.js";

export const supabase = isSupabaseConfigured
  ? createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    })
  : null;
