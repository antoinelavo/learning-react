# Community board notes

Details for `/community` (Naver-cafe style). Remaining launch steps are in `TODO.md`.

- Tables are `community_*`. Base tables have RLS on with no policies, so clients can't touch them; all reads and writes go through API routes with `supabaseAdmin`. The one public read path is the `community_posts_public` view (no `user_id`, hides deleted posts), which the feed and post page query with the anon key (`lib/communityFeed.js`, `lib/communityPost.js`).
- Every write route calls `requireCommunityWriter`, which returns 401 without a token and 403 when the user is banned (`community_bans`, a service-role-only table) or has no username. Wrap new community handlers in `withCommunityErrors` (returns JSON 500s the client can parse) and throttle writes with `checkRateLimit`, both in `lib/communityAuth.js`.
- Anonymous posts and comments must never expose `user_id` or the real author in public responses; only `/api/admin/community/*` returns real authors. Anonymous comment labels (익명1, 익명2…) come from `lib/communityAnon.js`.
- Board categories, page size and category validation live in `lib/community.js`, which client and server code both import. It has no Supabase or Node imports, so keep it that way.
- **Admin drafts:** `community_posts.is_draft` rows are hidden from the public view and from every public route (they 404 like missing posts). The owner reviews them at `/admin/community/drafts` (linked from `/admin`) and publishes with 게시하기, which sets `is_draft = false` and `created_at = now()`. User submissions default to `is_draft = false`.
- **Writing drafts (Claude):** only when the owner asks. Use the Supabase connector (project `scdoramzssnimcbsojml`):
  - Insert into `community_posts` with `user_id` = the `users.id` of username `Admin` (check `role = 'admin'` first), `is_draft = true`, `is_anonymous = false`, `image_urls = '{}'`, `categories` from `CATEGORY_LIST` (1–3) and `category` = `categories[1]`.
  - Use the slug format of `generateSlug` in `app/api/community/posts/route.js`, a title of at most 100 chars and content of at most 20,000.
  - Revise with `update ... where slug = ... and is_draft`. Never touch published posts this way.
  - Content is Korean Markdown with no raw HTML (`lib/communityMarkdown.js`).
- **SEO:** live posts are listed by the dynamic `app/community/sitemap.xml/route.js` (CDN-cached for an hour, no `lastmod` because a trigger bumps `updated_at` on every counter update), linked from `public/robots.txt`. The feed page and its skeleton live in the `app/community/(feed)/` route group, and the post page has no `loading.jsx`, so a missing or draft post returns a real 404 (a `loading.jsx` above it would stream and force a 200). Deleted posts are `noindex`. Post lookup errors throw (500), never 404. The post page server-renders the logged-out comment tree (`lib/communityComments.js`, shared with the comments API) and puts it in the `DiscussionForumPosting` JSON-LD.
- Deletes are soft (`deleted_at`, plus `deleted_by_admin` for admin removals). Post markdown is rendered with `lib/communityMarkdown.js`, which drops raw HTML and unsafe link schemes.
- `/blog` has its own list component (`app/blog/BlogBoard.client.jsx`); it no longer shares the community board.
