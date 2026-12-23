import { createClient } from "@supabase/supabase-js";
import { createDemoClient } from "./demo/client";
import { getDemoRole } from "./demo/mode";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? "";
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY ?? "";

export const demoRole = getDemoRole();

function createLiveClient(auth) {
  if (!supabaseUrl || !supabaseAnonKey) {
    // eslint-disable-next-line no-console
    console.warn("Missing Supabase environment variables.");
  }
  // A placeholder keeps the public pages and the demo working without a database.
  return createClient(supabaseUrl || "https://unconfigured.invalid", supabaseAnonKey || "unconfigured", { auth });
}

export const supabase = demoRole
  ? createDemoClient(demoRole)
  : createLiveClient({ persistSession: true, autoRefreshToken: true, detectSessionInUrl: true });

// Signing up a new person signs them in. A separate client keeps the manager's own session untouched.
export function createSignupClient() {
  if (demoRole) return supabase;
  return createLiveClient({
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
    storageKey: "wp-signup",
  });
}
