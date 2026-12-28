-- יומן מסחר — מבנה מסד הנתונים. כל שורה שייכת למשתמש מחובר אחד.
create table if not exists public.journal_data (
  user_id    text        not null,
  data_key   text        not null,
  value      jsonb,
  updated_at timestamptz not null default now(),
  owner_id   uuid        not null default auth.uid() references auth.users(id) on delete restrict,
  primary key (user_id, data_key)
);
alter table public.journal_data enable row level security;
revoke all on public.journal_data from anon;
create policy owner_only on public.journal_data for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
