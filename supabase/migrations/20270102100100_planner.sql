-- Agenda personnel (« Life Planner », ADR-037) et cloisonnement des comptes « Espace personnel ».
-- Un compte personnel ne voit rien de Kelenix (projets, clients, temps, finances, équipe) et
-- personne d'autre ne voit ses données dans l'application.

create function public.is_personal()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role::text = 'personal');
$$;
revoke execute on function public.is_personal() from public, anon;

-- ─── Cloisonnement : aucune table existante n'est accessible à un compte personnel ──────────
-- Politique restrictive : elle s'ajoute (ET logique) à toutes les politiques de chaque table.
-- Toute nouvelle table de Kelenix doit recevoir la même politique.
do $$
declare
  t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' and tablename <> 'profiles' loop
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated using (not public.is_personal()) with check (not public.is_personal())',
      t || '_not_personal', t
    );
  end loop;
end;
$$;

-- Profils : un compte personnel ne voit que le sien ; seuls les administrateurs voient les comptes
-- personnels (pour les créer et les retirer), pas les collaborateurs.
create policy profiles_personal_isolation on public.profiles as restrictive for select to authenticated
  using (id = auth.uid() or (not public.is_personal() and (role::text <> 'personal' or public.is_owner())));

-- Un compte personnel ne peut être rattaché à aucun projet.
create function public.guard_personal_member()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profiles where id = new.user_id and role::text = 'personal') then
    raise exception 'Un compte « Espace personnel » ne peut pas rejoindre un projet.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_personal_member() from public, anon, authenticated;
create trigger project_members_no_personal before insert or update on public.project_members
  for each row execute function public.guard_personal_member();

-- Un compte est personnel dès sa création et le reste : un membre de l'équipe ne devient pas compte
-- personnel (il garderait ses projets), et un compte personnel ne rejoint pas l'équipe.
create or replace function public.guard_profile_update()
returns trigger language plpgsql set search_path = '' as $$
begin
  if auth.uid() is null then
    return new;
  end if;
  if new.email is distinct from old.email then
    raise exception 'L''e-mail ne peut pas être modifié ici.';
  end if;
  if new.role is distinct from old.role or new.can_view_reports is distinct from old.can_view_reports then
    if not public.is_owner() then
      raise exception 'Seul un administrateur peut modifier un rôle ou un accès.';
    end if;
    if new.id = auth.uid() then
      raise exception 'Vous ne pouvez pas modifier votre propre rôle.';
    end if;
    if new.role is distinct from old.role and 'personal' in (new.role::text, old.role::text) then
      raise exception 'Un compte « Espace personnel » ne change pas de type : créez un nouveau compte.';
    end if;
  end if;
  return new;
end;
$$;

-- ─── Données de l'agenda ────────────────────────────────────────────────────────────────────
-- Une ligne par élément (tâche, habitude, rendez-vous, fiche de la semaine…) : `kind` dit ce que
-- c'est, `data` porte ses champs, validés par l'application. Ce format unique permet l'export et la
-- restauration complets de l'agenda, et l'ajout de rubriques sans migration.
create table public.planner_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind ~ '^[a-z][a-z0-9_]{0,39}$'),
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index planner_items_user_kind_idx on public.planner_items (user_id, kind);

create function public.touch_planner_item()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger planner_items_touch before update on public.planner_items
  for each row execute function public.touch_planner_item();

-- Strictement privé : chaque ligne n'est accessible qu'à sa propriétaire, compte personnel.
alter table public.planner_items enable row level security;
create policy planner_items_owner on public.planner_items for all to authenticated
  using (user_id = auth.uid() and public.is_personal())
  with check (user_id = auth.uid() and public.is_personal());
