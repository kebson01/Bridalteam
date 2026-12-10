import { describe, expect, it } from "vitest";
import { escapeHtml } from "./email";

describe("escapeHtml", () => {
  it("turns markup in a user-typed name into plain text", () => {
    expect(escapeHtml(`<a href="https://evil.example">Verify</a> & 'co'`)).toBe(
      "&lt;a href=&quot;https://evil.example&quot;&gt;Verify&lt;/a&gt; &amp; &#39;co&#39;",
    );
  });
});
