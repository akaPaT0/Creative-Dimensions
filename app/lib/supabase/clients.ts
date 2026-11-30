import { createClient } from "@supabase/supabase-js";
import { GOOGLE_CALLBACK_PATH } from "./google-navigation";

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: {
      // This route handles its own tab-bound OAuth code exchange.
      detectSessionInUrl: typeof window === "undefined" || window.location.pathname !== GOOGLE_CALLBACK_PATH,
    },
  }
);
