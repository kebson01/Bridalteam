import Link from "next/link";
import PageHero from "@/components/page-hero";
import { pageMetadata } from "@/lib/site";
import {
  Item,
  LastUpdated,
  Lead,
  LegalBody,
  List,
  MailLink,
  P,
  Preamble,
  Section,
  SubprocessorTable,
} from "@/components/legal-doc";

export const metadata = pageMetadata({
  path: "/privacy",
  title: "Privacy Policy",
  description:
    "How Bridal Team collects, uses, and shares your information — and how to export or delete your data.",
});

const SUBPROCESSORS = [
  { provider: "Supabase", purpose: "Database, authentication, file storage", data: "Account + planning data" },
  { provider: "Stripe", purpose: "Vendor subscription payments", data: "Billing / contact data" },
  { provider: "Anthropic", purpose: "AI planning features", data: "Prompts + context you submit" },
  { provider: "Resend", purpose: "Transactional email", data: "Email address, message content" },
  { provider: "DigitalOcean", purpose: "Application hosting", data: "Usage / request data" },
  { provider: "Cloudflare", purpose: "CDN, security, DNS", data: "Request metadata, IP address" },
  { provider: "Pexels", purpose: "Inspiration imagery", data: "Image requests" },
  {
    provider: "Google (Analytics)",
    purpose: "Website traffic statistics",
    data: "Pages viewed, device/browser, approximate location, cookie id",
  },
];

export default function PrivacyPage() {
  return (
    <>
      <PageHero eyebrow="Legal" title="Privacy Policy" />
      <LegalBody>
        <div className="space-y-4">
          <LastUpdated date="November 23, 2026" />
          <Preamble>
            <P>
              This Privacy Policy explains how <Lead>Bridal Team, LLC</Lead> (&ldquo;Bridal
              Team,&rdquo; &ldquo;we,&rdquo; &ldquo;us&rdquo;), a Florida limited liability company,
              collects, uses, and shares information when you use the Bridal Team website and
              applications (the &ldquo;Service&rdquo;). By using the Service you agree to this
              Policy.
            </P>
          </Preamble>
        </div>

        <Section n={1} title="Information we collect">
          <P>
            <Lead>Information you provide:</Lead>
          </P>
          <List>
            <Item>Account details (name, email, password credentials, profile photo).</Item>
            <Item>
              Planning content (weddings, tasks, budgets, timelines, travel details, saved
              inspiration, messages to the AI planner).
            </Item>
            <Item>Vendor details (business name, category, location, gallery, contact info).</Item>
            <Item>Community content (posts, comments, reviews, group memberships).</Item>
            <Item>
              Payment information for vendor subscriptions (processed by Stripe &mdash; we do not
              store full card numbers).
            </Item>
            <Item>Communications you send us (for example, support requests).</Item>
          </List>
          <P>
            <Lead>Information collected automatically:</Lead> device and usage data (IP address,
            browser type, pages viewed, actions taken), and cookies or local storage needed to run
            the Service and keep you signed in.
          </P>
          <P>
            <Lead>Information from third parties:</Lead> if you sign in or interact through a
            third-party service, we may receive limited information from it.
          </P>
        </Section>

        <Section n={2} title="How we use information">
          <List>
            <Item>Provide, maintain, and secure the Service and your account.</Item>
            <Item>Generate AI planning assistance from the prompts and context you provide.</Item>
            <Item>Process vendor subscriptions and prevent fraud.</Item>
            <Item>
              Communicate with you (transactional email, and &mdash; only with consent where
              required &mdash; updates).
            </Item>
            <Item>Enforce our Terms and comply with legal obligations.</Item>
            <Item>Improve the Service, using aggregated or de-identified data where feasible.</Item>
          </List>
        </Section>

        <Section n={3} title="Legal bases (where applicable, e.g. EEA/UK)">
          <P>
            We process personal data to perform our contract with you, for our legitimate interests
            (operating and improving the Service, security), to comply with law, and with your
            consent where required.
          </P>
        </Section>

        <Section n={4} title="How we share information">
          <P>
            We do <Lead>not</Lead> sell your personal information. We share it only:
          </P>
          <List>
            <Item>
              With service providers and sub-processors (Section 5) who process it on our behalf.
            </Item>
            <Item>
              With other users when you post or share content publicly (for example, vendor
              profiles, community posts, shared weddings).
            </Item>
            <Item>
              For legal reasons (to comply with law, respond to lawful requests, or protect rights,
              safety, and the Service).
            </Item>
            <Item>In a business transfer (merger, acquisition, or asset sale), subject to this Policy.</Item>
          </List>
        </Section>

        <Section n={5} title="Service providers and sub-processors">
          <P>We use the following processors:</P>
          <SubprocessorTable rows={SUBPROCESSORS} />
        </Section>

        <Section n={6} title="Cookies and similar technologies">
          <P>
            We use cookies and local storage that are necessary to run the Service &mdash; for
            example, to keep you signed in and to remember your session. You can control cookies
            through your browser; disabling essential cookies may break core features such as
            signing in.
          </P>
          <P>
            <Lead>We use Google Analytics</Lead> to understand how many people visit the site and
            which pages they use. Google Analytics sets its own cookies (named{" "}
            <code>_ga</code>) and receives the pages you view, your browser and device type, and
            your approximate location, which Google derives from your IP address. It is also told
            which links and buttons are clicked on our public pages, when someone uses the home
            page planning tools (never the date chosen), and when a visit leads to creating an
            account, setting up a wedding, inviting someone, joining from an invite (and in which
            role) or sending a vendor an inquiry (and that vendor&rsquo;s category), so we can see
            which pages and campaigns lead to sign-ups.
            We have turned off Google signals and ad personalisation, so this data is not used to
            show you ads, and we do not send Google your name, email, account id or the content of
            any message. Google processes it under{" "}
            <a href="https://policies.google.com/privacy" className="underline">
              its own privacy policy
            </a>
            . You can opt out with Google&rsquo;s{" "}
            <a href="https://tools.google.com/dlpage/gaoptout" className="underline">
              opt-out browser add-on
            </a>{" "}
            or by blocking cookies for google-analytics.com. We do not run advertising trackers.
          </P>
          <P>
            Separately, we also count how the site is used &mdash; which pages are visited, how long they stay
            on screen, which page people go to next, which links and buttons are clicked on our
            public pages, how many tried the AI planner and how many
            went on to create an account. Those records are kept on our own servers and contain{" "}
            <Lead>no IP address, no account id, no cookie and no fingerprint.</Lead> To tell one
            visit from another, your browser keeps a random visit number in session storage for
            the tab you have open; it is forgotten when you close the tab or after 30 minutes of
            inactivity, and a new one is made next time. It is never linked to your account, your
            device or any earlier visit, so these records can show how a visit moved through the
            site but cannot tell us who you are or connect today&rsquo;s visit to another one
            &mdash; even by us, with full access to our own database. They tell us how many and
            in what order, never who.
          </P>
          <P>
            If you arrive from an advertisement or a tagged link, we note which one in your
            browser&rsquo;s session storage and attach it to your account if you go on to sign up,
            so that we can tell which campaigns are worth running. That note is first-party and
            stays with us: no advertising network is involved, nothing is shared, and if you
            don&rsquo;t sign up it is discarded when you close the tab.
          </P>
        </Section>

        <Section n={7} title="Data retention">
          <P>
            We keep personal data for as long as your account is active or as needed to provide the
            Service, then delete or de-identify it, except where we must retain it to comply with
            law, resolve disputes, or enforce agreements. Backups are purged on a rolling basis.
          </P>
        </Section>

        <Section n={8} title="Security">
          <P>
            We use administrative, technical, and organizational safeguards &mdash; including access
            controls and database row-level security &mdash; to protect personal data. No method of
            transmission or storage is completely secure, so we cannot guarantee absolute security.
          </P>
        </Section>

        <Section n={9} title="Your rights and choices">
          <P>
            Depending on where you live, you may have rights to access, correct, export, delete, or
            restrict processing of your personal data, and to object or withdraw consent.
          </P>
          <List>
            <Item>
              <Lead>Access and export:</Lead> download a copy of your data from{" "}
              <Link href="/account" className="font-semibold text-brand-text underline-offset-2 hover:underline">
                Account &rarr; Your data
              </Link>
              .
            </Item>
            <Item>
              <Lead>Deletion:</Lead> delete your account from <Lead>Account &rarr; Delete
              account</Lead>. If you co-manage a shared wedding, we remove you without deleting the
              shared plan.
            </Item>
            <Item>
              <Lead>Other requests and appeals:</Lead> contact{" "}
              <MailLink address="info@bridalteam.com" />. We will verify and respond within the time
              required by applicable law.
            </Item>
          </List>
          <P>
            We do not sell or &ldquo;share&rdquo; personal information for cross-context behavioral
            advertising as those terms are defined under applicable state privacy laws, including the
            Florida Digital Bill of Rights and California&rsquo;s CCPA/CPRA.
          </P>
        </Section>

        <Section n={10} title="Children's privacy">
          <P>
            The Service is not directed to children under 18, and we do not knowingly collect
            personal data from them. If you believe a child has provided us data, contact{" "}
            <MailLink address="info@bridalteam.com" /> and we will delete it.
          </P>
        </Section>

        <Section n={11} title="International data transfers">
          <P>
            We are based in the United States, and our database, authentication, and file storage run
            in a United States region (US East). If you access the Service from outside the United
            States, you consent to that processing. Where required, we use appropriate safeguards
            (such as Standard Contractual Clauses) for cross-border transfers.
          </P>
        </Section>

        <Section n={12} title="Changes to this Policy">
          <P>
            We may update this Policy. If changes are material, we will provide notice before they
            take effect and update the &ldquo;Last updated&rdquo; date above.
          </P>
        </Section>

        <Section n={13} title="Contact us">
          <P>Questions or privacy requests:</P>
          <List>
            <Item>
              <Lead>Bridal Team, LLC</Lead>
            </Item>
            <Item>
              Mail: 2139 N University Dr #2055, Coral Springs, FL 33071, United States
            </Item>
            <Item>
              Privacy requests: <MailLink address="info@bridalteam.com" />
            </Item>
            <Item>
              General and support: <MailLink address="hello@bridalteam.com" />
            </Item>
          </List>
        </Section>
      </LegalBody>
    </>
  );
}
