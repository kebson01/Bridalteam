import { describe, expect, it } from "vitest";

import { resolveNext } from "./auth-next";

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
