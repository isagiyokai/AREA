import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicSiteOrigin } from "@/lib/auth-redirect-url";

const callbackOtpTypes = ["signup", "email", "recovery", "invite", "magiclink", "email_change"] as const;
type CallbackOtpType = (typeof callbackOtpTypes)[number];

function safeNextPath(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/entry";
  return value;
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const appOrigin = getPublicSiteOrigin(requestUrl.origin);
  const code = requestUrl.searchParams.get("code");
  const tokenHash = requestUrl.searchParams.get("token_hash");
  const rawType = requestUrl.searchParams.get("type");
  const otpType = callbackOtpTypes.includes(rawType as CallbackOtpType) ? rawType as CallbackOtpType : null;
  const next = safeNextPath(requestUrl.searchParams.get("next"));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key || (!code && !(tokenHash && otpType))) {
    return NextResponse.redirect(new URL("/login?error=confirmation", appOrigin));
  }

  const response = NextResponse.redirect(new URL(next, appOrigin));
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(items: {
        name: string;
        value: string;
        options?: Parameters<typeof response.cookies.set>[2];
      }[]) {
        items.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Support both PKCE callbacks and Supabase email-template token-hash links.
  const result = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : await supabase.auth.verifyOtp({ token_hash: tokenHash!, type: otpType! });

  if (result.error) {
    return NextResponse.redirect(new URL("/login?error=confirmation", appOrigin));
  }

  return response;
}
