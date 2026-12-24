-- Let people edit text they've written. These tables had no UPDATE policy, so a
-- registry link, post, comment, group or event could only be deleted and
-- written again.
--
-- Each policy covers the author's own rows (registry links: anyone who can edit
-- the wedding, the same rule as adding and removing them). A policy can't limit
-- columns, so the grants do: only the wording can change, never the author, the
-- like count, the image, or who can see it. bump_post_like_count is security
-- definer, so likes keep working.

revoke update on public.posts, public.post_comments, public.inspiration_comments,
  public.post_groups, public.events, public.registry_links from anon, authenticated;

grant update (body) on public.posts to authenticated;
grant update (body) on public.post_comments to authenticated;
grant update (body) on public.inspiration_comments to authenticated;
grant update (name) on public.post_groups to authenticated;
grant update (title, location) on public.events to authenticated;
grant update (label, url) on public.registry_links to authenticated;

drop policy if exists "posts: edit own" on public.posts;
create policy "posts: edit own" on public.posts
  for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());

drop policy if exists "post comments: edit own" on public.post_comments;
create policy "post comments: edit own" on public.post_comments
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "edit own inspiration comment" on public.inspiration_comments;
create policy "edit own inspiration comment" on public.inspiration_comments
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "groups: owner renames" on public.post_groups;
create policy "groups: owner renames" on public.post_groups
  for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "events_update_own" on public.events;
create policy "events_update_own" on public.events
  for update to authenticated
  using (creator_id = auth.uid()) with check (creator_id = auth.uid());

drop policy if exists "registry_update_editors" on public.registry_links;
create policy "registry_update_editors" on public.registry_links
  for update to authenticated
  using (public.can_edit_wedding(wedding_id)) with check (public.can_edit_wedding(wedding_id));
