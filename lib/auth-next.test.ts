import { describe, expect, it } from "vitest";

import { loginErrorPath, resolveNext, safeNext } from "./auth-next";

const params = (q: string) => new URL(`https://bridalteam.com/auth/confirm?${q}`).searchParams;

describe("resolveNext", () => {
  it("uses an explicit next", () => {
    expect(resolveNext(params("next=%2Faccount"))).toBe("/account");
  });

  it("reads next out of a raw redirect_to", () => {
    expect(
      resolveNext(params("token_hash=x&type=signup&redirect_to=https://bridalteam.com/auth/callback?next=%2Fclaim%2Fabc")),
    ).toBe("/claim/abc");
  });

  it("reads next out of an encoded redirect_to", () => {
    const rt = encodeURIComponent("https://bridalteam.com/auth/callback?next=%2Finvite%2Fxyz");
    expect(resolveNext(params(`type=signup&redirect_to=${rt}`))).toBe("/invite/xyz");
  });

  it("falls back to /onboarding", () => {
    expect(resolveNext(params("type=signup"))).toBe("/onboarding");
    expect(resolveNext(params("redirect_to=https://bridalteam.com"))).toBe("/onboarding");
    expect(resolveNext(params("redirect_to=not%20a%20url%3A%2F%2F"))).toBe("/onboarding");
  });

  it("refuses off-site destinations", () => {
    expect(resolveNext(params("next=https://evil.example"))).toBe("/onboarding");
    expect(resolveNext(params("next=%2F%2Fevil.example"))).toBe("/onboarding");
    expect(
      resolveNext(params(`redirect_to=${encodeURIComponent("https://bridalteam.com/x?next=//evil.example")}`)),
    ).toBe("/onboarding");
  });
});

describe("safeNext", () => {
  it("keeps paths on this site", () => {
    expect(safeNext("/claim/abc", "/x")).toBe("/claim/abc");
    expect(safeNext("/", "/x")).toBe("/");
    expect(safeNext("/w/1?tab=guests", "/x")).toBe("/w/1?tab=guests");
  });

  it("refuses anything a browser would take off-site", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/\\/evil.example", "\\evil.example", "/x\\y", "/%0a", "/\tevil", "javascript:alert(1)", ""]) {
      expect(safeNext(bad === "/%0a" ? "/\n//evil.example" : bad, "/fallback")).toBe("/fallback");
    }
    expect(safeNext(null, "/fallback")).toBe("/fallback");
  });

  it("closes the backslash bypass the old startsWith check allowed", () => {
    // new URL("/\\evil.com", "https://bridalteam.com") is https://evil.com/
    expect(new URL("/\\evil.com", "https://bridalteam.com").host).toBe("evil.com");
    expect(safeNext("/\\evil.com", "/onboarding")).toBe("/onboarding");
  });
});

describe("loginErrorPath", () => {
  it("keeps the claim or invite the person was on", () => {
    expect(loginErrorPath("expired", "/claim/abc")).toBe("/auth/login?error=expired&next=%2Fclaim%2Fabc");
  });
  it("drops the default and anything unsafe", () => {
    expect(loginErrorPath("expired", "/onboarding")).toBe("/auth/login?error=expired");
    expect(loginErrorPath("expired", "//evil.example")).toBe("/auth/login?error=expired");
  });
});
