-- The words on a link or button someone clicked on a public page (site_click
-- events only; lib/site-click.ts). Never an email address or phone number.
alter table public.page_events add column if not exists label text;
comment on column public.page_events.label is 'site_click only: the words on the clicked link or button, public pages only.';
