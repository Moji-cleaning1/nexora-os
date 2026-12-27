// Public browser configuration only. These values are not secrets.
// Replace placeholders after creating your Supabase project.
export const CONFIG = {
  SUPABASE_URL:   SUPABASE_URL: "https://aorviqhuuplpjqllmcwg.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_-rm1CsxV0IAWoik02hA0sQ_74A-T5Rq
",
  API_BASE_URL: "YOUR_CLOUDFLARE_WORKER_URL"
};

export const isSupabaseConfigured =
  CONFIG.SUPABASE_URL.startsWith("https://") &&
  !CONFIG.SUPABASE_URL.includes("YOUR_") &&
  CONFIG.SUPABASE_ANON_KEY.length > 20 &&
  !CONFIG.SUPABASE_ANON_KEY.includes("YOUR_");

export const isApiConfigured =
  CONFIG.API_BASE_URL.startsWith("https://") &&
  !CONFIG.API_BASE_URL.includes("YOUR_");
