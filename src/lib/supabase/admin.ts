
import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

const REQUEST_TIMEOUT_MS = 30000;
const MAX_RETRIES = 2;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL.");
  }

  if (!serviceRoleKey) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY.");
  }

  let parsedUrl: URL;

  try {
    parsedUrl = new URL(supabaseUrl);
  } catch {
    throw new Error("NEXT_PUBLIC_SUPABASE_URL is not a valid URL.");
  }

  if (
    parsedUrl.protocol !== "https:" &&
    !(parsedUrl.protocol === "http:" &&
      (parsedUrl.hostname === "localhost" ||
        parsedUrl.hostname === "127.0.0.1" ||
        parsedUrl.hostname === "::1"))
  ) {
    throw new Error("Supabase URL must use HTTPS.");
  }

  return createSupabaseClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: async (input, init = {}) => {
        let lastError: unknown;

        for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
          try {
            const timeoutSignal = AbortSignal.timeout(
              REQUEST_TIMEOUT_MS
            );

            const signal = init.signal
              ? AbortSignal.any([init.signal, timeoutSignal])
              : timeoutSignal;

            return await fetch(input, {
              ...init,
              signal,
            });
          } catch (error) {
            lastError = error;

            if (init.signal?.aborted || attempt === MAX_RETRIES) {
              throw error;
            }

            console.warn(
              `[Supabase] Network request failed. Retry ${attempt + 1}/${MAX_RETRIES}.`
            );

            await delay(1000 * (attempt + 1));
          }
        }

        throw lastError;
      },
    },
  });
}
