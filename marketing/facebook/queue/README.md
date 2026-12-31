# Facebook queue

> **PAUSED on 2026-12-31, at the owner's (Tee's) request.** No Facebook or
> Instagram posts go out while the site is being rebuilt. The 24 approved posts
> for 2027-01-01 to 2027-01-15 are in `marketing/facebook/paused/`. Do not plan,
> add or publish posts until Tee says to start again. To restart, move the
> folders back here and give each one a new `publish_at`.

Posts waiting to go out on the Bridal Team Facebook Page. The
`bridalteam:facebook-posting` skill plans them a month at a time and
publishes them through the Zapier connector, one post per run, on a
schedule. Each published post moves to `marketing/facebook/posted/` with a
`result.json` holding its Facebook link.

- **Approve** a month's posts by merging its pull request. Only posts on
  `main` are published.
- **Cancel** a post by deleting its folder before its time, or with `skip`.
- **Change** a post by editing its `post.json` on `main`.

## A post

One folder per post, named `YYYY-MM-DD-<noon|eve>-short-name`, holding a
`post.json`:

```json
{
  "publish_at": "2026-11-04T19:13:00-05:00",
  "type": "tool",
  "message": "The post text. With images, put the tagged link at the end:\n\nhttps://bridalteam.com/wedding-checklist?utm_source=facebook&utm_medium=social&utm_campaign=2026-11&utm_content=2026-11-04-eve-checklist",
  "images": ["../../../pinterest/2026-10-29-batch-2/01-wedding-checklist-with-dates.png"]
}
```

- **`publish_at`** must include the time zone: `-05:00` for Eastern
  standard time (November to March), `-04:00` for daylight time. A post goes
  out on the first run after this time.
- **`type`** (optional): the content type from the skill's mix (`guide`,
  `tool`, `question`, `conversation`, `blog`, `seasonal`, `about`), for the
  monthly report.
- **`message`** is the post text. `\n` is a line break.
  It has to read as written by a person: `check` rejects emoji, em dashes,
  stock AI phrases and Title Case headlines (see `scripts/human-voice.mjs`).
- **`images`** (required): every post has at least one photo, since photo
  posts get more engagement. Up to 10 `.png` or `.jpg` files, each under 4 MB
  (ideally under 1 MB). Paths are relative to the post's folder, so an image
  can sit in the folder itself or be reused from elsewhere in `marketing/`.
  Zapier fetches them from the website: run
  `node scripts/facebook-queue.mjs photos`, then merge and deploy before the post is
  due.
- **No `link` field.** Facebook drops the link preview from posts with
  photos, so put the tagged URL at the end of the message.

Stories and Facebook groups can't be posted from here. Post those from the
Facebook app.

## Commands

```
node scripts/facebook-queue.mjs check             list the queue, fail on any broken post
node scripts/facebook-queue.mjs next              the one post due now, as JSON (or null)
node scripts/facebook-queue.mjs done <name> <id>  record a post as published
node scripts/facebook-queue.mjs skip <name> <why> take a stale post out, into skipped/
```

A post that isn't published because it went stale (a holiday that passed)
moves to `marketing/facebook/skipped/` with a `skipped.json` saying why, so the
queue keeps moving.
