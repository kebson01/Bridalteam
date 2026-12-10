import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * The Stripe webhook is the only thing that turns a payment into a plan, so
 * these pin the behaviour that protects paying vendors: a failed write is
 * retried (500), a failed card keeps their plan while Stripe retries, and an
 * event about an old subscription can't downgrade the current one.
 */

type Update = { patch: Record<string, unknown>; customer: string; orFilter: string | null };
let updates: Update[] = [];
let updateResult: { data: { id: string }[] | null; error: { code: string; message: string } | null } = {
  data: [{ id: "org1" }],
  error: null,
};
let event: unknown;

function fakeAdmin() {
  return {
    from(table: string) {
      if (table === "inspiration_images") {
        return { update: () => ({ in: async () => ({ error: null }) }) };
      }
      return {
        update(patch: Record<string, unknown>) {
          const u: Update = { patch, customer: "", orFilter: null };
          const q = {
            eq(_col: string, v: string) {
              u.customer = v;
              return q;
            },
            or(f: string) {
              u.orFilter = f;
              return q;
            },
            async select() {
              updates.push(u);
              return updateResult;
            },
          };
          return q;
        },
        select: () => ({ eq: async () => ({ data: [{ id: "org1" }] }) }),
      };
    },
  };
}

vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => fakeAdmin() }));
vi.mock("@/lib/email", () => ({ sendEmail: vi.fn(async () => ({ sent: true })), emailLayout: () => "" }));
vi.mock("@/lib/stripe", () => ({
  stripe: {
    webhooks: { constructEvent: () => event },
    subscriptions: { retrieve: async () => ({ items: { data: [{ price: { id: "price_pro" } }] } }) },
  },
  planForPrice: (id: string) => (id === "price_pro" ? "pro" : null),
}));

async function deliver(e: unknown) {
  event = e;
  const { POST } = await import("./route");
  return POST(new Request("https://bridalteam.com/api/stripe/webhook", { method: "POST", body: "{}", headers: { "stripe-signature": "t" } }));
}

const sub = (status: string, id = "sub_new") => ({
  type: "customer.subscription.updated",
  data: { object: { id, customer: "cus_1", status, cancel_at_period_end: false, items: { data: [{ price: { id: "price_pro" } }] } } },
});

beforeEach(() => {
  vi.resetModules();
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
  updates = [];
  updateResult = { data: [{ id: "org1" }], error: null };
});

describe("POST /api/stripe/webhook", () => {
  it("keeps the plan while a failed renewal is being retried (past_due)", async () => {
    const res = await deliver(sub("past_due"));
    expect(res.status).toBe(200);
    expect(updates[0].patch.plan).toBe("pro");
  });

  it("downgrades once the subscription is unpaid or canceled", async () => {
    await deliver(sub("unpaid"));
    expect(updates[0].patch.plan).toBe("free");
  });

  it("only touches the org whose current subscription the event is about", async () => {
    await deliver({ type: "customer.subscription.deleted", data: { object: { id: "sub_old", customer: "cus_1" } } });
    expect(updates[0].orFilter).toBe("stripe_subscription_id.is.null,stripe_subscription_id.eq.sub_old");
  });

  it("answers 500 when the database write fails, so Stripe retries", async () => {
    updateResult = { data: null, error: { code: "57014", message: "timeout" } };
    const res = await deliver(sub("active"));
    expect(res.status).toBe(500);
  });

  it("records a completed checkout as the new subscription", async () => {
    const res = await deliver({
      type: "checkout.session.completed",
      data: { object: { customer: "cus_1", subscription: "sub_new", customer_details: { email: "v@example.com" } } },
    });
    expect(res.status).toBe(200);
    expect(updates[0].patch).toMatchObject({ stripe_subscription_id: "sub_new", plan: "pro" });
    expect(updates[0].orFilter).toBeNull();
  });
});
