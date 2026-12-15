import { describe, expect, it } from "vitest";
import { checkSubmission, cleanVideoUrl, defaultTitle, submissionSlug, validSlug } from "./real-wedding-submissions";

const USER = "11111111-1111-1111-1111-111111111111";
const NOW = new Date("2026-12-15T12:00:00Z");

const good = () => ({
  couple_names: "Ana & Ben",
  wedding_date: "2024-05-04",
  city: "Miami",
  venue: "Vizcaya",
  title: "",
  story: "We met at a friend's barbecue. ".repeat(20),
  photographer: "Lens & Light",
  vendors: [{ role: "Florist", name: "Bloom", url: "https://bloom.example.com" }, { role: "", name: "", url: "" }],
  video_url: "",
  photos: [{ path: `${USER}/abc/1.webp`, alt: "First dance", width: 2400, height: 1600 }],
  consent_couple: true,
  consent_photographer: true,
  consent_people: true,
});

describe("checkSubmission", () => {
  it("accepts a complete story and tidies it", () => {
    const { input, problems } = checkSubmission(good(), USER, NOW);
    expect(problems).toEqual([]);
    expect(input.vendors).toEqual([{ role: "Florist", name: "Bloom", url: "https://bloom.example.com" }]);
    expect(input.title).toBeUndefined();
    expect(input.photos[0]).toEqual({ path: `${USER}/abc/1.webp`, alt: "First dance", width: 2400, height: 1600 });
  });

  it("keeps paragraph breaks but squeezes extra blank lines", () => {
    const story = "First paragraph that is long enough. ".repeat(8) + "\r\n\r\n\r\n\r\n" + "Second paragraph. ".repeat(14);
    const { input } = checkSubmission({ ...good(), story }, USER, NOW);
    expect(input.story.split("\n\n")).toHaveLength(2);
  });

  it("refuses weddings that haven't happened yet", () => {
    const { problems } = checkSubmission({ ...good(), wedding_date: "2027-03-01" }, USER, NOW);
    expect(problems.join(" ")).toMatch(/already happened/);
  });

  it("needs every permission box", () => {
    for (const key of ["consent_couple", "consent_photographer", "consent_people"]) {
      const { problems } = checkSubmission({ ...good(), [key]: false }, USER, NOW);
      expect(problems).toContain("Please tick all three permission boxes.");
    }
    // A truthy string isn't consent.
    expect(checkSubmission({ ...good(), consent_couple: "yes" }, USER, NOW).problems).toContain(
      "Please tick all three permission boxes.",
    );
  });

  it("only takes photos from the couple's own folder", () => {
    const other = { ...good(), photos: [{ path: "22222222-2222-2222-2222-222222222222/x/1.webp", alt: "x" }] };
    expect(checkSubmission(other, USER, NOW).problems.join(" ")).toMatch(/didn't upload/);
    const sneaky = { ...good(), photos: [{ path: `${USER}/../other/1.webp`, alt: "x" }] };
    expect(checkSubmission(sneaky, USER, NOW).problems.join(" ")).toMatch(/didn't upload/);
  });

  it("needs a photo, a photographer and a real story", () => {
    const { problems } = checkSubmission({ ...good(), photos: [], photographer: " ", story: "Short." }, USER, NOW);
    expect(problems).toEqual(
      expect.arrayContaining([
        "Add at least one photo.",
        "Credit your photographer.",
        expect.stringMatching(/a little short/),
      ]),
    );
  });

  it("caps photos at twelve", () => {
    const photos = Array.from({ length: 13 }, (_, i) => ({ path: `${USER}/f/${i}.webp`, alt: "" }));
    expect(checkSubmission({ ...good(), photos }, USER, NOW).problems).toContain("Choose up to 12 photos.");
  });

  it("only takes YouTube or Vimeo video links, cleaned up", () => {
    expect(checkSubmission({ ...good(), video_url: "https://example.com/v.mp4" }, USER, NOW).problems).toContain(
      "The video link must be a YouTube or Vimeo link.",
    );
    const { input } = checkSubmission({ ...good(), video_url: "https://youtu.be/dQw4w9WgXcQ?t=3" }, USER, NOW);
    expect(input.video_url).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  });

  it("wants a role and a name for each vendor, and real website addresses", () => {
    const { problems } = checkSubmission(
      { ...good(), vendors: [{ role: "DJ", name: "" }, { role: "Cake", name: "Sweet", url: "javascript:alert(1)" }] },
      USER,
      NOW,
    );
    expect(problems).toContain("Each vendor needs both what they did and their name.");
    expect(problems.join(" ")).toMatch(/doesn't look like a website/);
  });

  it("survives junk input", () => {
    expect(checkSubmission(null, USER, NOW).problems.length).toBeGreaterThan(3);
    expect(checkSubmission({ photos: "nope", vendors: 7 }, USER, NOW).input.photos).toEqual([]);
  });
});

describe("slugs and titles", () => {
  it("builds a slug from names, city and year", () => {
    expect(submissionSlug("Ana & Benjamín", "Boca Raton", "2024-05-04")).toBe("ana-and-benjamin-boca-raton-2024");
    expect(validSlug(submissionSlug("Ana & Benjamín", "Boca Raton", "2024-05-04"))).toBe(true);
  });

  it("never hands out the share page's address", () => {
    expect(validSlug("share")).toBe(false);
    expect(submissionSlug("Share", "", "")).not.toBe("share");
    expect(validSlug("Bad Slug")).toBe(false);
  });

  it("titles a story by its venue, else its city", () => {
    expect(defaultTitle({ couple_names: "Ana & Ben", venue: "Vizcaya", city: "Miami" })).toBe("Ana & Ben at Vizcaya");
    expect(defaultTitle({ couple_names: "Ana & Ben", venue: undefined, city: "Miami" })).toBe("Ana & Ben in Miami");
  });

  it("cleans video links like the upload script", () => {
    expect(cleanVideoUrl("https://vimeo.com/12345?autoplay=1")).toBe("https://vimeo.com/12345");
    expect(cleanVideoUrl("https://www.youtube.com/watch?list=x&v=dQw4w9WgXcQ")).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  });
});
