/**
 * Build the Facebook OAuth authorization URL.
 * Required permissions to list pages and receive their messages:
 *  - pages_show_list, pages_manage_metadata
 *  - pages_messaging
 *  - pages_read_engagement (for comments)
 */
const SCOPES = [
  "email",
  "pages_show_list",
  "pages_manage_metadata",
  "pages_messaging",
  "pages_read_engagement",
];

export function buildOAuthUrl(state: string): string {
  const appId = process.env.FB_APP_ID;
  const redirectUri = process.env.FB_OAUTH_REDIRECT_URI;
  if (!appId || !redirectUri) {
    throw new Error(
      "FB_APP_ID and FB_OAUTH_REDIRECT_URI must be set in your environment.",
    );
  }
  const url = new URL("https://www.facebook.com/v19.0/dialog/oauth");
  url.searchParams.set("client_id", appId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", SCOPES.join(","));
  url.searchParams.set("response_type", "code");
  return url.toString();
}
