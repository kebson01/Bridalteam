import { describe, expect, it } from "vitest";
import { clickLabel, isPublicPage } from "./site-click";

function el(html: string): Element {
  const box = document.createElement("div");
  box.innerHTML = html;
  return box.querySelector("[data-hit]")!;
}

describe("isPublicPage", () => {
  it("covers the website and leaves out private pages", () => {
    for (const p of ["/", "/blog/a-post", "/vendors", "/wedding-checklist"]) expect(isPublicPage(p)).toBe(true);
    for (const p of ["/w/1", "/dashboard", "/invite/abc", "/rsvp/abc", "/account", "/admin", "/vendor", "/onboarding", "/something-new"])
      expect(isPublicPage(p)).toBe(false);
  });
});

describe("clickLabel", () => {
  it("reads the words on the link or button around the click", () => {
    expect(clickLabel(el(`<button><span data-hit>See what’s\n first</span></button>`))).toBe("See what’s first");
    expect(clickLabel(el(`<a href="/" aria-label="Bridal Team home"><img data-hit></a>`))).toBe("Bridal Team home");
    expect(clickLabel(el(`<a href="/inspiration"><img data-hit alt="Roses in a vase"></a>`))).toBe("Roses in a vase");
  });

  it("ignores clicks on plain text", () => {
    expect(clickLabel(el(`<p data-hit>Hello</p>`))).toBeNull();
  });

  it("never reports an email address or phone number", () => {
    expect(clickLabel(el(`<a data-hit href="mailto:a@b.com">a@b.com</a>`))).toBe("Email link");
    expect(clickLabel(el(`<a data-hit href="tel:9545551234">(954) 555-1234</a>`))).toBe("Phone link");
    expect(clickLabel(el(`<button data-hit>jane@example.com</button>`))).toBeNull();
    expect(clickLabel(el(`<button data-hit>Call 954-555-1234</button>`))).toBeNull();
  });
});
