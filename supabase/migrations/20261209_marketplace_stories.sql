-- Marketplace: 합격 스토리 (admissions story) listing type.
--
-- A story is text, not a PDF: the public card fields live on the listing, the
-- full body (story_body) is private and only the buyer, the seller and admin
-- can read it through API routes (service role). The short teaser is stored
-- in `description` (max 300 chars for stories).
--
-- Run by hand in the Supabase dashboard.

-- ---------------------------------------------------------------------------
-- Story columns
-- ---------------------------------------------------------------------------
alter table public.marketplace_listings
  add column if not exists story_university text,
  add column if not exists story_major text,
  add column if not exists story_curriculum text,
  add column if not exists story_score text,
  add column if not exists story_year integer,
  add column if not exists story_body text;      -- private: never in a public view

-- Stories have no subject, page count or PDF.
alter table public.marketplace_listings
  alter column subject drop not null,
  alter column page_count drop not null,
  alter column file_key drop not null,
  alter column file_size_bytes drop not null;

-- New doc type.
-- Drop the old doc_type check whatever it is called on the live database.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.marketplace_listings'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%doc_type%'
  loop
    execute format('alter table public.marketplace_listings drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.marketplace_listings
  add constraint marketplace_listings_doc_type_check
  check (doc_type in ('ia', 'ee', 'tok', 'guide', 'notes', 'questions', 'story'));

-- Per-type required fields. PDF types keep their old NOT NULL rules; stories
-- need the story fields and body instead.
alter table public.marketplace_listings
  drop constraint if exists marketplace_listings_type_fields_check;
alter table public.marketplace_listings
  add constraint marketplace_listings_type_fields_check
  check (
    (
      doc_type = 'story'
      and char_length(btrim(story_university)) between 1 and 60
      and char_length(btrim(story_major)) between 1 and 60
      and story_curriculum in ('IB', 'SAT', 'IB+SAT')
      and char_length(btrim(story_score)) between 1 and 60
      and story_year between 1990 and 2100
      and char_length(btrim(story_body)) between 500 and 10000
      and char_length(btrim(description)) <= 300
      and subject is null
      and page_count is null
      and file_key is null
      and file_size_bytes is null
      and cardinality(preview_urls) = 0
    )
    or
    (
      doc_type <> 'story'
      and subject is not null
      and page_count is not null
      and file_key is not null
      and file_size_bytes is not null
    )
  );

create index if not exists marketplace_listings_story_idx
  on public.marketplace_listings (story_curriculum, story_university)
  where doc_type = 'story';

-- ---------------------------------------------------------------------------
-- Reports: new reason "허위 정보"
-- ---------------------------------------------------------------------------
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.marketplace_reports'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%reason%'
  loop
    execute format('alter table public.marketplace_reports drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.marketplace_reports
  add constraint marketplace_reports_reason_check
  check (reason in ('copyright', 'ib_material', 'low_quality', 'false_info', 'other'));

-- ---------------------------------------------------------------------------
-- Public view: add the story card fields at the end (CREATE OR REPLACE VIEW
-- only allows appending columns). story_body and file_key are NOT exposed.
-- ---------------------------------------------------------------------------
create or replace view public.marketplace_listings_public as
select
  l.id,
  l.slug,
  l.title,
  l.description,
  l.doc_type,
  l.subject,
  l.level,
  l.price_krw,
  l.page_count,
  l.preview_urls,
  l.created_at,
  l.seller_teacher_id,
  t.name as seller_name,
  t.profile_picture as seller_picture,
  t.user_id as seller_user_id,
  l.story_university,
  l.story_major,
  l.story_curriculum,
  l.story_score,
  l.story_year
from public.marketplace_listings l
join public.teachers t on t.id = l.seller_teacher_id
join public.verified_sellers_public vs on vs.teacher_id = l.seller_teacher_id
where l.status = 'approved';

revoke all on public.marketplace_listings_public from anon, authenticated;
grant select on public.marketplace_listings_public to anon, authenticated;
