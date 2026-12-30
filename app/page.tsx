import HomeStart from "@/components/home-start";
import { GuestListCost, LookingForIdeas, WhoIsHelping } from "@/components/home-sections";
import type { Metadata } from "next";
import { SITE_NAME, SITE_DESCRIPTION } from "@/lib/site";
import JsonLd from "@/components/json-ld";
import { webApplicationSchema } from "@/lib/structured-data";

// Self-canonical for the homepage. og:url has to be stated here rather than
// inherited: the root layout deliberately no longer carries a page-specific url
// (that inheritance is what canonicalised the whole site to "/"), so a page that
// doesn't declare its own gets none. Title/description still fall through to the
// root layout defaults.
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    url: "/",
    title: "Bridal Team — Plan Your Wedding in One Place",
    description: SITE_DESCRIPTION,
    locale: "en_US",
  },
};

export default function Home() {
  return (
    <>
      <JsonLd data={webApplicationSchema()} />
      <HomeStart />
      <GuestListCost />
      <WhoIsHelping />
      <LookingForIdeas />
    </>
  );
}
