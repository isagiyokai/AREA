# AREA authentication redirect runbook

## Symptom

A citizen submits signup, receives a confirmation email, clicks it, and the browser reports that localhost refused the connection.

This is a destination-selection failure after Supabase has processed the signup/verification request. It is not evidence that the user's browser should run the developer's local Next.js server.

## Evidence and current application behavior

- The live AREA Supabase Auth logs recorded a successful signup confirmation request (POST /signup, HTTP 200) and a subsequent verification request (GET /verify, HTTP 303) on 1 January 2027. This confirms Supabase accepted the signup and processed the verification redirect; it does not prove that the final browser destination was correct.
- Signup now derives its callback from NEXT_PUBLIC_SITE_URL when configured, falling back to the current origin for preview/local development.
- The callback route uses the same canonical origin for success and failure redirects, exchanges PKCE codes or token hashes, and writes the resulting session cookies to the response.
- Vercel Production now has NEXT_PUBLIC_SITE_URL=https://area-woad.vercel.app. A new production build is required for this public build-time variable to be reflected in the deployed bundle.

## Required hosted Supabase URL configuration

In the AREA Supabase project (bxztezwmxjsxxmxqiaxn), open **Authentication → URL Configuration** and verify:

1. **Site URL** is exactly https://area-woad.vercel.app (not http://localhost:3000).
2. **Redirect URLs** includes the exact callback https://area-woad.vercel.app/auth/callback.
3. Keep local development separate as http://localhost:3000/**; it must not be the production Site URL.
4. If preview deployments need auth testing, add a narrowly scoped Vercel preview pattern supported by Supabase, rather than a broad wildcard to arbitrary domains.

Supabase falls back to the Site URL when the requested redirect is absent from the allow-list. The production callback URL must therefore be allow-listed even though the application explicitly sends it.

## Confirmation email template

The standard Supabase confirmation link using {{ .ConfirmationURL }} carries the redirect destination supplied by the signup request. If the project has a custom confirmation template that constructs its own link, it must preserve {{ .RedirectTo }} rather than hard-code {{ .SiteURL }} as the destination. Do not change the email template blindly: inspect the active template first. Some newer Free-plan projects cannot customize built-in email templates without a custom sender or Send Email hook.

## Verification procedure

1. Apply/save the Site URL and exact callback allow-list entry.
2. Start a fresh signup after the configuration change; old confirmation emails may still contain the old localhost destination.
3. Inspect the confirmation link's redirect_to destination before opening it. It must resolve to https://area-woad.vercel.app/auth/callback, never localhost or a preview URL.
4. Open it in a separate browser/device. Confirm that the callback establishes the session cookie and redirects to /entry without asking the citizen to sign in again.
5. Refresh /entry; the session must persist. Then sign out and verify ordinary sign-in still works.
6. Test malformed, expired, and replayed links; they must fail safely and offer a useful sign-in/retry path.

A successful Supabase /verify response or a READY Vercel deployment alone does not satisfy the browser-journey gate.

## Security boundaries

- Do not accept arbitrary redirect hosts or forward unvalidated next URLs.
- Do not put passwords, publishable secrets, or auth tokens in redirect query parameters.
- Do not log confirmation URLs, token hashes, or full email addresses.
- Do not disable email confirmation merely to hide a redirect problem.
