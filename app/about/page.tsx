import Link from "next/link";
import PageHero from "@/components/page-hero";
import { pageMetadata } from "@/lib/site";
import { SIGNUP_URL } from "@/lib/config";

export const metadata = pageMetadata({
  path: "/about",
  title: "About",
  description:
    "Bridal Team started in 2014 to give couples one place to pick a date, set a budget and plan with the people helping them.",
});

export default function AboutPage() {
  return (
    <>
      <PageHero
        eyebrow="Our story"
        title="Planning weddings since 2014"
        subtitle="One place for the date, the budget, the guest list and the people helping you."
      />

      <section className="mx-auto max-w-3xl px-5 py-16 text-lg leading-relaxed text-ink-soft/85">
        <p>
          If you&rsquo;re planning a wedding, you may already have a spreadsheet, a pile of sticky notes and a dozen
          browser tabs open. That&rsquo;s why we started Bridal Team in 2014. We wanted couples to have one place to keep
          the details, find ideas and plan with the people helping them.
        </p>
        <h2 className="mt-10 text-2xl font-medium text-ink">Here&rsquo;s how it helps</h2>
        <ul className="mt-4 list-disc space-y-3 pl-6">
          <li>Pick a date, and you&rsquo;ll see what to do and when.</li>
          <li>Set a budget, and you&rsquo;ll see how much to set aside for each part.</li>
          <li>Add your guests, and you can keep track of who&rsquo;s coming and what they&rsquo;re eating.</li>
          <li>If you get stuck, ask a question. You&rsquo;ll get an answer right away.</li>
        </ul>
        <p className="mt-6">
          You don&rsquo;t have to do it by yourself, either. Invite your partner, your family and your wedding party, and
          everyone looks at the same plan. It&rsquo;s free for couples, whether you got engaged yesterday or the wedding
          is two months away.
        </p>

        <div className="mt-10 grid gap-4 sm:grid-cols-3">
          {[
            ["2014", "Started"],
            ["1 place", "For the whole plan"],
            ["Free", "For couples"],
          ].map(([stat, label]) => (
            <div key={label} className="rounded-2xl border border-stone-2 bg-white p-6 text-center shadow-card">
              <div className="text-2xl font-semibold text-brand">{stat}</div>
              <div className="mt-1 text-sm uppercase tracking-wider text-ink-soft/70">{label}</div>
            </div>
          ))}
        </div>

        <div id="contact" className="mt-12 rounded-2xl bg-stone-4 p-8 text-center">
          <h2 className="text-xl font-medium text-ink">Get in touch</h2>
          <p className="mt-2 text-base text-ink-soft/75">
            Questions, press, or partnerships? Email{" "}
            <a href="mailto:hello@bridalteam.com" className="font-semibold text-brand-text">
              hello@bridalteam.com
            </a>
            .
          </p>
          <Link
            href={SIGNUP_URL}
            className="mt-6 inline-flex rounded-full bg-gradient-to-r from-brand-btn to-brand-btn-dark px-8 py-3 text-sm font-semibold text-white"
          >
            Create a free account
          </Link>
        </div>
      </section>
    </>
  );
}
