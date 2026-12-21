import { describe, it, expect } from "vitest";
import { momentsPool, rotationStep } from "./home-moments";

const row = (image_url: string, title: string, media_type = "photo") => ({ image_url, title, media_type });

describe("momentsPool", () => {
  const STONEBRIDGE = "https://bridalteam.com/media/real-weddings/st-charles-2012-stonebridge.jpg";
  const CAKE = "https://images.pexels.com/photos/29051736/pexels-photo-29051736.jpeg?auto=compress";

  it("serves our own photos from a local path and splits out the wedding", () => {
    const [m] = momentsPool([row(STONEBRIDGE, "Stonebridge Golf & Country Club · St. Charles wedding, Boca Raton")]);
    expect(m).toEqual({
      src: "/media/real-weddings/st-charles-2012-stonebridge.jpg",
      caption: "Stonebridge Golf & Country Club",
      where: "St. Charles wedding · Boca Raton",
    });
  });

  it("labels vendor and stock photos as inspiration, never as a wedding", () => {
    const [m] = momentsPool([row(CAKE, "White flowers and greenery cake")]);
    expect(m.where).toBe("Inspiration");
  });

  it("only lets in photos checked to have no people", () => {
    const pool = momentsPool([
      // People in them, or never checked: all stay off the homepage.
      row("https://bridalteam.com/media/real-weddings/paul-2014-archway-kiss.jpg", "Kiss · Paul wedding, Parkland"),
      row("https://bridalteam.com/media/real-weddings/paul-2014-bridal-party.jpg", "Team Bride · Paul wedding, Parkland"),
      row("https://images.pexels.com/photos/27442593/pexels-photo-27442593.jpeg", "Seaside vows"),
      row("https://images.pexels.com/photos/99999999/new.jpeg", "A photo added later"),
      // A video, even of an allowed id.
      row("https://images.pexels.com/photos/29051736/poster.jpeg", "A film", "video"),
      row(CAKE, "White flowers and greenery cake"),
    ]);
    expect(pool.map((m) => m.caption)).toEqual(["White flowers and greenery cake"]);
  });

  it("skips duplicates and anything already shown", () => {
    const pool = momentsPool(
      [
        row("https://bridalteam.com/media/real-weddings/st-charles-2012-rings.jpg", "Rings · St. Charles wedding, Boca Raton"),
        row(CAKE, "White flowers and greenery cake"),
        row(CAKE, "White flowers and greenery cake"),
      ],
      [{ src: "/media/real-weddings/st-charles-2012-rings.jpg", caption: "Rings", where: "x" }],
    );
    expect(pool.map((m) => m.caption)).toEqual(["White flowers and greenery cake"]);
  });

  it("keeps the charter bus photos off even though they're people-free", () => {
    const BUS = "https://yubcwyfhgxjnqydhgjit.supabase.co/storage/v1/object/public/vendor-media/x/4e37c74c-d1a7-4f15-9bd1-fc8c21bb6915.jpg";
    expect(momentsPool([{ ...row(BUS, "Our Charter Bus Fleet"), has_people: false }])).toEqual([]);
  });

  it("goes by the database's has_people when it's there", () => {
    const NEW = "https://yubcwyfhgxjnqydhgjit.supabase.co/storage/v1/object/public/vendor-media/x/new.jpg";
    const pool = momentsPool([
      // A new photo the AI check found people-free: in, though no list names it.
      { ...row(NEW, "New florals"), has_people: false },
      // On the fallback list, but the database says people (or hasn't checked): out.
      { ...row(CAKE, "White flowers and greenery cake"), has_people: true },
      { ...row(STONEBRIDGE, "Stonebridge · St. Charles wedding, Boca Raton"), has_people: null },
    ]);
    expect(pool.map((m) => m.caption)).toEqual(["New florals"]);
  });
});


describe("rotationStep", () => {
  it("gives every tile a turn each round and keeps about half on their own photo", () => {
    const order = [3, 0, 10, 7, 1, 9, 5, 2, 8, 4, 6];
    const away = new Set<number>();
    const firstRound = new Set<number>();
    for (let step = 0; step < 55; step++) {
      const s = rotationStep(order, step);
      if (s.home !== null) {
        expect(away.has(s.home)).toBe(true);
        away.delete(s.home);
      }
      expect(away.has(s.away)).toBe(false);
      away.add(s.away);
      if (step < order.length) firstRound.add(s.away);
      expect(away.size).toBeLessThanOrEqual(6);
      if (step >= 6) expect(away.size).toBe(6);
    }
    expect(firstRound.size).toBe(order.length);
  });
});
