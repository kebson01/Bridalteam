import { supabasePublic } from "@/lib/supabase";
import { entitlements, publicPlan, PUBLIC_PLAN_COLUMN } from "@/lib/tiers";
import { fetchAll } from "@/lib/supabase/fetch-all";
import type { DirectoryVendor, VendorDetail, VendorReview, VendorSource } from "@/lib/mcp/tools";
import { lowestPrice, readFaqs, readHighlights, readPackages } from "@/lib/vendor-extras";

/**
 * The MCP server's view of the vendor directory: the same rows /vendors and
 * /v/[id] render, read with the public anon key so RLS limits it to published
 * profiles. No cookies and no user session; MCP calls are anonymous.
 *
 * Errors are logged and read as "nothing found" rather than thrown, so a
 * database hiccup gives the assistant an empty result instead of a 500.
 */
export function supabaseVendorSource(): VendorSource {
  const db = supabasePublic();

  return {
    async listPublished(): Promise<DirectoryVendor[]> {
      const { data, error } = await fetchAll((from, to) =>
        db
          .from("vendor_profiles")
          .select(`org_id, business_name, category, description, city, region, price_tier, packages, ${PUBLIC_PLAN_COLUMN}`)
          .eq("status", "published")
          .order("org_id")
          .range(from, to),
      );
      if (error) {
        console.error("mcp listPublished failed:", error.code, error.message);
        return [];
      }
      return (data ?? []).map((v) => ({
        org_id: v.org_id,
        business_name: v.business_name,
        category: v.category,
        description: v.description,
        city: v.city,
        region: v.region,
        featured: publicPlan(v) === "featured",
        price_tier: v.price_tier ?? null,
        packages_from: lowestPrice(readPackages(v.packages)),
      }));
    },

    async getPublished(orgId: string): Promise<VendorDetail | null> {
      const { data: v, error } = await db
        .from("vendor_profiles")
        .select(
          `org_id, business_name, category, description, city, region, website, logo_url, cover_url, price_tier, packages, highlights, faqs, ${PUBLIC_PLAN_COLUMN}`,
        )
        .eq("org_id", orgId)
        .eq("status", "published")
        .maybeSingle();
      if (error) console.error("mcp getPublished failed:", error.code, error.message);
      if (!v) return null;
      const plan = publicPlan(v);
      return {
        org_id: v.org_id,
        business_name: v.business_name,
        category: v.category,
        description: v.description,
        city: v.city,
        region: v.region,
        featured: plan === "featured",
        // Same rule as the profile page: only show the link the plan allows.
        website: entitlements(plan).canLinkSite ? v.website : null,
        logo_url: v.logo_url,
        cover_url: v.cover_url,
        // Read the same way the profile page does: only well-formed entries.
        price_tier: v.price_tier ?? null,
        packages: readPackages(v.packages),
        highlights: readHighlights(v.highlights),
        faqs: readFaqs(v.faqs),
      };
    },

    async reviews(orgId: string): Promise<VendorReview[]> {
      // Author names and reviewer ids are left out: the assistant needs what
      // was said, not who said it, and this text ends up in third-party chats.
      const { data, error } = await db
        .from("vendor_reviews")
        .select("rating, body, created_at")
        .eq("vendor_org_id", orgId)
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) {
        console.error("mcp reviews failed:", error.code, error.message);
        return [];
      }
      return (data ?? []) as VendorReview[];
    },
  };
}
