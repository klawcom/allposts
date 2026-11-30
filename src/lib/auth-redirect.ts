export type AuthCallbackState = {
  hasTokens: boolean;
  isRecovery: boolean;
  errorMessage: string | null;
};

/** Inspects OAuth/Supabase callback params in hash or query string. */
export function parseAuthCallbackState(hash: string, search: string): AuthCallbackState {
  const hashParams = new URLSearchParams(hash.replace(/^#/, ""));
  const searchParams = new URLSearchParams(search.replace(/^\?/, ""));
  const get = (key: string) => hashParams.get(key) ?? searchParams.get(key);

  const hasTokens = Boolean(get("access_token") || get("refresh_token") || get("code"));
  const isRecovery = get("type") === "recovery";
  const errorMessage = get("error_description") ?? get("error");

  return { hasTokens, isRecovery, errorMessage };
}

/** Routes that an already-authenticated user should never remain stuck on. */
export function shouldRedirectAuthenticatedFrom(pathname: string): boolean {
  return pathname === "/" || pathname === "/auth";
}

