/**
 * Resolve the canonical public origin for auth callbacks.
 *
 * Production sets NEXT_PUBLIC_SITE_URL to the stable AREA domain. Preview and
 * local environments fall back to the origin that initiated the flow.
 */
export function getPublicSiteOrigin(fallbackOrigin: string) {
  const fallback = new URL(fallbackOrigin);
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!configured) return fallback.origin;

  try {
    const parsed = new URL(configured);
    const isSecure = parsed.protocol === "https:";
    const isLocalDevelopment = parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");
    return isSecure || isLocalDevelopment ? parsed.origin : fallback.origin;
  } catch {
    return fallback.origin;
  }
}

export function getAuthCallbackUrl(fallbackOrigin: string) {
  const callback = new URL("/auth/callback", getPublicSiteOrigin(fallbackOrigin));
  callback.searchParams.set("next", "/entry");
  return callback.toString();
}
