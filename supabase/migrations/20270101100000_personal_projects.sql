-- Projets personnels de l'année (« Projets 2027 », ADR-036) : la liste de ce que l'administrateur
-- compte réaliser, avec le temps prévu et une case « réalisé ». Sans lien avec les projets clients.
-- Données privées, comme les finances : chaque ligne n'est visible que de son propriétaire administrateur.
create table public.personal_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  year smallint not null check (year between 2000 and 2100),
  title text not null check (char_length(btrim(title)) between 1 and 200),
  -- Temps prévu pour réaliser le projet (facultatif) : un nombre et son unité, renseignés ensemble.
  duration_value integer check (duration_value between 1 and 999),
  duration_unit text check (duration_unit in ('hours', 'days', 'weeks', 'months')),
  note text check (char_length(note) <= 1000),
  -- Date à laquelle le projet a été coché « réalisé » ; vide tant qu'il ne l'est pas.
  done_at timestamptz,
  created_at timestamptz not null default now(),
  constraint personal_projects_duration check ((duration_value is null) = (duration_unit is null))
);
create index personal_projects_user_year_idx on public.personal_projects (user_id, year);

alter table public.personal_projects enable row level security;
create policy personal_projects_owner on public.personal_projects for all to authenticated
  using (public.is_finance_user(user_id)) with check (public.is_finance_user(user_id));
