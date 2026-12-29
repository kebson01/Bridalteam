import { describe, expect, it } from "vitest";
import { checkWorkEmail, websiteDomain } from "./work-email";

describe("websiteDomain", () => {
  it.each([
    ["https://www.HerFlorist.com/contact?x=1", "herflorist.com"],
    ["herflorist.com", "herflorist.com"],
    ["http://www3.hilton.com/en", "hilton.com"],
    ["https://herflorist.com:8080/", "herflorist.com"],
    ["https://herflorist.com@evil.com/", "evil.com"],
    ["", null],
    [null, null],
    ["not a site", null],
    ["https://127.0.0.1/", null],
    ["javascript:alert(1)", null],
  ])("%s → %s", (site, host) => expect(websiteDomain(site)).toBe(host));
});

describe("checkWorkEmail", () => {
  it("accepts an address at the listing's own domain, any case", () => {
    expect(checkWorkEmail("Maria@HerFlorist.com", "https://www.herflorist.com/about").reason).toBeNull();
  });

  it.each([
    ["maria@gmail.com", "https://herflorist.com", "free_email"],
    ["maria@other.com", "https://herflorist.com", "domain_mismatch"],
    ["maria@evilherflorist.com", "https://herflorist.com", "domain_mismatch"],
    ["maria@herflorist.com.evil.com", "https://herflorist.com", "domain_mismatch"],
    ["maria@mail.herflorist.com", "https://herflorist.com", "domain_mismatch"],
    ["maria@somehost.com", "https://herflorist.somehost.com", "domain_mismatch"],
    ["a@b@herflorist.com", "https://herflorist.com", "domain_mismatch"],
    ["maria@herflorist.com", null, "no_website"],
    ["maria@facebook.com", "https://www.facebook.com/herflorist", "shared_site"],
    ["x@her.wixsite.com", "https://her.wixsite.com/site", "shared_site"],
    ["x@gmail.com", "https://gmail.com", "shared_site"],
    ["clerk@marriott.com", "https://www.marriott.com/hotels/x", "chain"],
    ["clerk@cocoabeach.hilton.com", "https://cocoabeach.hilton.com", "chain"],
    ["clerk@sunrisefl.gov", "https://www.sunrisefl.gov/venue", "chain"],
    ["prof@school.edu", "https://school.edu", "chain"],
  ])("sends %s for %s to review: %s", (email, site, reason) => expect(checkWorkEmail(email, site).reason).toBe(reason));
});
