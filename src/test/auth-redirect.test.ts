import { describe, expect, it } from "vitest";
import { parseAuthCallbackState, shouldRedirectAuthenticatedFrom } from "@/lib/auth-redirect";

describe("redirecionamento pós-login", () => {
  it("identifica tokens de retorno OAuth no hash ou query string", () => {
    expect(parseAuthCallbackState("#access_token=abc&refresh_token=xyz", "")).toEqual({
      hasTokens: true,
      isRecovery: false,
      errorMessage: null,
    });
    expect(parseAuthCallbackState("", "?code=oauth_code_123")).toEqual({
      hasTokens: true,
      isRecovery: false,
      errorMessage: null,
    });
  });

  it("identifica recuperação de senha e erros no retorno de autenticação", () => {
    expect(parseAuthCallbackState("#access_token=abc&type=recovery", "").isRecovery).toBe(true);
    expect(parseAuthCallbackState("#error=access_denied&error_description=Negado", "").errorMessage).toBe("Negado");
    expect(parseAuthCallbackState("#", "")).toEqual({
      hasTokens: false,
      isRecovery: false,
      errorMessage: null,
    });
  });

  it("redireciona usuário autenticado apenas quando estiver em / ou /auth", () => {
    expect(shouldRedirectAuthenticatedFrom("/")).toBe(true);
    expect(shouldRedirectAuthenticatedFrom("/auth")).toBe(true);
    expect(shouldRedirectAuthenticatedFrom("/reset-password")).toBe(false);
    expect(shouldRedirectAuthenticatedFrom("/dashboard")).toBe(false);
  });
});

