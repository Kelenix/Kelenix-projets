-- Projets clients : type, date de début, cahier des charges importé, phases, estimation des
-- tâches, devise et budget, échéancier et paiements du client, notes internes.
-- L'argent du client et les notes internes ne sont lisibles et modifiables que par les administrateurs.

-- ─── « Clos » remplace l'archivage ──────────────────────────────────────────
update public.projects set status = 'closed' where archived_at is not null;
alter table public.projects drop column archived_at;

-- ─── Projet et client ───────────────────────────────────────────────────────
create type public.project_kind as enum ('site', 'app', 'saas', 'automation', 'training', 'other');

alter table public.projects
  add column kind public.project_kind not null default 'other',
  add column start_date date,
  add column source_file text check (char_length(source_file) <= 255),
  add constraint projects_dates_order check (start_date is null or due_date is null or start_date <= due_date);

alter table public.clients add column phone text check (phone ~ '^\+?[0-9 ().-]{6,30}$');

-- ─── Phases et tâches ───────────────────────────────────────────────────────
create table public.project_phases (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index project_phases_project_id_idx on public.project_phases (project_id, position);

-- Supprimer une phase supprime ses tâches (l'interface le confirme avant).
alter table public.tasks
  add column phase_id uuid references public.project_phases (id) on delete cascade,
  add column estimated_minutes integer check (estimated_minutes between 0 and 100000),
  add column position integer not null default 0;
create index tasks_phase_id_idx on public.tasks (phase_id);

-- La phase d'une tâche appartient à son projet.
create function public.check_task_phase()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.phase_id is not null and not exists (
    select 1 from public.project_phases where id = new.phase_id and project_id = new.project_id
  ) then
    raise exception 'La phase doit appartenir au projet de la tâche.';
  end if;
  return new;
end;
$$;
create trigger tasks_check_phase before insert or update of phase_id, project_id on public.tasks
  for each row execute function public.check_task_phase();

alter table public.project_phases enable row level security;
create policy "project_phases_select" on public.project_phases for select to authenticated
  using (public.can_access_project(project_id));
create policy "project_phases_insert" on public.project_phases for insert to authenticated
  with check (public.can_manage_project(project_id));
create policy "project_phases_update" on public.project_phases for update to authenticated
  using (public.can_manage_project(project_id)) with check (public.can_manage_project(project_id));
create policy "project_phases_delete" on public.project_phases for delete to authenticated
  using (public.can_manage_project(project_id));

-- ─── Facturation : devise, budget, notes internes (administrateurs) ──────────
-- Montants en centimes entiers, y compris pour les devises sans décimales (FCFA, GNF).
create table public.project_billing (
  project_id uuid primary key references public.projects (id) on delete cascade,
  currency text not null default 'XAF' check (currency in ('XAF', 'XOF', 'EUR', 'USD', 'GNF')),
  budget_cents bigint not null default 0 check (budget_cents between 0 and 100000000000000),
  notes text not null default '' check (char_length(notes) <= 20000),
  updated_at timestamptz not null default now()
);
create trigger project_billing_updated_at before update on public.project_billing
  for each row execute function public.set_updated_at();

-- Chaque projet a sa ligne de facturation, créée avec lui.
create function public.create_project_billing()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.project_billing (project_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;
create trigger projects_create_billing after insert on public.projects
  for each row execute function public.create_project_billing();
insert into public.project_billing (project_id) select id from public.projects on conflict do nothing;

create table public.project_installments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  label text not null check (char_length(btrim(label)) between 1 and 120),
  due_date date not null,
  amount_cents bigint not null check (amount_cents between 1 and 100000000000000),
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index project_installments_project_id_idx on public.project_installments (project_id, position);

create type public.payment_method as enum ('mobile_money', 'transfer', 'cash', 'card', 'paypal', 'other');

create table public.project_payments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  installment_id uuid references public.project_installments (id) on delete set null,
  amount_cents bigint not null check (amount_cents between 1 and 100000000000000),
  paid_on date not null,
  method public.payment_method not null default 'mobile_money',
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index project_payments_project_id_idx on public.project_payments (project_id);
create index project_payments_installment_id_idx on public.project_payments (installment_id);

-- Un paiement ne peut régler qu'une échéance de son propre projet.
create function public.check_payment_installment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.installment_id is not null and not exists (
    select 1 from public.project_installments where id = new.installment_id and project_id = new.project_id
  ) then
    raise exception 'L''échéance doit appartenir au projet du paiement.';
  end if;
  return new;
end;
$$;
create trigger project_payments_check_installment before insert or update of installment_id, project_id on public.project_payments
  for each row execute function public.check_payment_installment();

do $$
declare
  t text;
begin
  foreach t in array array['project_billing', 'project_installments', 'project_payments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.is_owner()) with check (public.is_owner())',
      t || '_owner', t
    );
  end loop;
  -- Synchronisation entre navigateurs.
  foreach t in array array['project_phases', 'project_billing', 'project_installments', 'project_payments'] loop
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each statement execute function public.bump_data_version()',
      t || '_bump_version', t
    );
  end loop;
end;
$$;

-- ─── Découpage importé (cahier des charges, IA) ─────────────────────────────
-- Une seule transaction, droits de l'appelant (RLS) :
-- - p_project_id null : crée le projet (et son client, retrouvé par son nom ou créé) ;
-- - sinon : met à jour la description et remplace toutes les phases et tâches du projet.
-- p_plan : { client, title, kind, description, source_file, phases: [{ name, tasks: [{ title, detail, hours, done }] }] }
create function public.apply_project_plan(p_project_id uuid, p_plan jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_project uuid := p_project_id;
  v_client uuid;
  v_client_name text := nullif(btrim(p_plan ->> 'client'), '');
  v_phase uuid;
  v_phase_position integer := 0;
  v_task_position integer;
  phase jsonb;
  task jsonb;
begin
  if v_project is null then
    if v_client_name is not null then
      select id into v_client from public.clients where lower(name) = lower(v_client_name) order by created_at limit 1;
      if v_client is null then
        insert into public.clients (name) values (left(v_client_name, 120)) returning id into v_client;
      end if;
    end if;
    insert into public.projects (name, description, client_id, kind, source_file)
    values (
      left(coalesce(nullif(btrim(p_plan ->> 'title'), ''), 'Nouveau projet'), 120),
      nullif(left(btrim(coalesce(p_plan ->> 'description', '')), 5000), ''),
      v_client,
      case when p_plan ->> 'kind' in ('site', 'app', 'saas', 'automation', 'training')
        then (p_plan ->> 'kind')::public.project_kind else 'other' end,
      nullif(left(p_plan ->> 'source_file', 255), '')
    )
    returning id into v_project;
    -- Comme à la création manuelle : l'auteur est membre (il peut recevoir les tâches).
    if auth.uid() is not null then
      insert into public.project_members (project_id, user_id, role) values (v_project, auth.uid(), 'member')
      on conflict do nothing;
    end if;
  else
    update public.projects
    set description = coalesce(nullif(left(btrim(coalesce(p_plan ->> 'description', '')), 5000), ''), description),
        source_file = coalesce(nullif(left(p_plan ->> 'source_file', 255), ''), source_file)
    where id = v_project;
    if not found then
      raise exception 'Projet introuvable ou non modifiable.';
    end if;
    delete from public.tasks where project_id = v_project;
    delete from public.project_phases where project_id = v_project;
  end if;

  for phase in select value from jsonb_array_elements(coalesce(p_plan -> 'phases', '[]'::jsonb)) loop
    insert into public.project_phases (project_id, name, position)
    values (v_project, left(coalesce(nullif(btrim(phase ->> 'name'), ''), 'Phase'), 120), v_phase_position)
    returning id into v_phase;
    v_phase_position := v_phase_position + 1;
    v_task_position := 0;
    for task in select value from jsonb_array_elements(coalesce(phase -> 'tasks', '[]'::jsonb)) loop
      insert into public.tasks (project_id, phase_id, title, description, estimated_minutes, status, position)
      values (
        v_project,
        v_phase,
        left(coalesce(nullif(btrim(task ->> 'title'), ''), 'Tâche'), 200),
        nullif(left(btrim(coalesce(task ->> 'detail', '')), 10000), ''),
        least(greatest(round(coalesce((task ->> 'hours')::numeric, 0) * 60), 0), 100000)::integer,
        case when coalesce((task ->> 'done')::boolean, false) then 'done' else 'todo' end::public.task_status,
        v_task_position
      );
      v_task_position := v_task_position + 1;
    end loop;
  end loop;
  return v_project;
end;
$$;

revoke execute on function public.apply_project_plan(uuid, jsonb) from public, anon;
grant execute on function public.apply_project_plan(uuid, jsonb) to authenticated;
revoke execute on function public.check_task_phase() from public, anon, authenticated;
revoke execute on function public.check_payment_installment() from public, anon, authenticated;
revoke execute on function public.create_project_billing() from public, anon, authenticated;
