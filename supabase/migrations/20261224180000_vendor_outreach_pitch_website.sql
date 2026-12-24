-- Vendors with no website of their own get the website-builder wording in
-- place of their next campaign email (lib/outreach/templates.ts). It never
-- adds an extra email.
--
-- Set by hand, after a search has shown the business has no site: a blank
-- vendor_profiles.website only means we don't have one on file. run.ts also
-- drops back to the standard wording if a website has been added since.
--
-- Apply this before deploying the code that reads it.

alter table public.vendor_outreach
  add column if not exists pitch_website boolean not null default false;

comment on column public.vendor_outreach.pitch_website is
  'True when someone has checked that this vendor has no website of their own. Their follow-up and final note then offer the website builder.';
