-- Import d'un cahier des charges (ADR-031) :
-- - les tâches sont affectées à l'auteur de l'import, s'il est membre du projet (« Mes tâches ») ;
-- - le client (raison sociale, e-mail, téléphone), les dates, la devise, le budget, l'échéancier,
--   les paiements déjà reçus et les notes internes sont repris du document. Rien de déjà saisi n'est écrasé, et l'argent
--   n'est enregistré que pour un administrateur (comme le prévoit la RLS de ces tables).

-- Date AAAA-MM-JJ valide, sinon null (l'IA peut renvoyer une chaîne vide ou une date impossible).
create function public.plan_date(p_value text)
returns date language plpgsql immutable set search_path = '' as $$
begin
  if p_value ~ '^\d{4}-\d{2}-\d{2}$' then
    return p_value::date;
  end if;
  return null;
exception when others then
  return null;
end;
$$;
revoke execute on function public.plan_date(text) from public, anon;
grant execute on function public.plan_date(text) to authenticated;

create or replace function public.apply_project_plan(p_project_id uuid, p_plan jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_project uuid := p_project_id;
  v_client uuid;
  v_client_name text := nullif(btrim(p_plan ->> 'client'), '');
  v_email text := nullif(btrim(p_plan ->> 'client_email'), '');
  v_phone text := nullif(btrim(p_plan ->> 'client_phone'), '');
  v_start date := public.plan_date(p_plan ->> 'start_date');
  v_due date := public.plan_date(p_plan ->> 'due_date');
  v_currency text := nullif(p_plan ->> 'currency', '');
  v_budget bigint := round(coalesce((p_plan ->> 'budget')::numeric, 0) * 100);
  v_owner boolean := public.is_owner();
  v_assignee uuid;
  v_installments uuid[] := '{}';
  v_installment uuid;
  v_amount bigint;
  v_date date;
  v_phase uuid;
  v_phase_position integer := 0;
  v_task_position integer;
  phase jsonb;
  task jsonb;
  item jsonb;
begin
  -- Les valeurs illisibles sont ignorées plutôt que de faire échouer l'import.
  if v_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then v_email := null; end if;
  if v_phone !~ '^\+?[0-9 ().-]{6,30}$' then v_phone := null; end if;
  if v_start > v_due then v_start := null; end if;
  if v_currency not in ('XAF', 'XOF', 'EUR', 'USD', 'GNF') then v_currency := null; end if;
  if v_budget not between 1 and 100000000000000 then v_budget := 0; end if;

  if v_client_name is not null and v_owner then
    select id into v_client from public.clients where lower(name) = lower(v_client_name) order by created_at limit 1;
    if v_client is null then
      insert into public.clients (name, email, phone) values (left(v_client_name, 120), v_email, v_phone) returning id into v_client;
    else
      update public.clients set email = coalesce(email, v_email), phone = coalesce(phone, v_phone)
      where id = v_client and ((email is null and v_email is not null) or (phone is null and v_phone is not null));
    end if;
  end if;

  if v_project is null then
    insert into public.projects (name, description, client_id, kind, source_file, start_date, due_date)
    values (
      left(coalesce(nullif(btrim(p_plan ->> 'title'), ''), 'Nouveau projet'), 120),
      nullif(left(btrim(coalesce(p_plan ->> 'description', '')), 5000), ''),
      v_client,
      case when p_plan ->> 'kind' in ('site', 'app', 'saas', 'automation', 'training')
        then (p_plan ->> 'kind')::public.project_kind else 'other' end,
      nullif(left(p_plan ->> 'source_file', 255), ''),
      v_start,
      v_due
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
        source_file = coalesce(nullif(left(p_plan ->> 'source_file', 255), ''), source_file),
        client_id = coalesce(client_id, v_client),
        start_date = case when start_date is null and due_date is null then v_start else start_date end,
        due_date = case when start_date is null and due_date is null then v_due else due_date end
    where id = v_project;
    if not found then
      raise exception 'Projet introuvable ou non modifiable.';
    end if;
    delete from public.tasks where project_id = v_project;
    delete from public.project_phases where project_id = v_project;
  end if;

  -- Argent du client et notes internes : seulement sur un projet qui n'en a pas encore.
  if v_owner then
    update public.project_billing set notes = left(btrim(p_plan ->> 'notes'), 20000)
    where project_id = v_project and notes = '' and nullif(btrim(p_plan ->> 'notes'), '') is not null;

    update public.project_billing
    set currency = coalesce(v_currency, currency), budget_cents = v_budget
    where project_id = v_project and v_budget > 0 and budget_cents = 0
      and not exists (select 1 from public.project_installments where project_id = v_project)
      and not exists (select 1 from public.project_payments where project_id = v_project);

    if not exists (select 1 from public.project_installments where project_id = v_project)
      and not exists (select 1 from public.project_payments where project_id = v_project) then
      for item in select value from jsonb_array_elements(coalesce(p_plan -> 'installments', '[]'::jsonb)) loop
        v_amount := round(coalesce((item ->> 'amount')::numeric, 0) * 100);
        v_date := public.plan_date(item ->> 'due_date');
        v_installment := null;
        if v_amount between 1 and 100000000000000 and v_date is not null then
          insert into public.project_installments (project_id, label, due_date, amount_cents, position)
          values (v_project, left(coalesce(nullif(btrim(item ->> 'label'), ''), 'Échéance'), 120), v_date, v_amount,
            coalesce(array_length(v_installments, 1), 0))
          returning id into v_installment;
        end if;
        v_installments := v_installments || v_installment; -- garde la position, même pour une échéance ignorée
      end loop;

      for item in select value from jsonb_array_elements(coalesce(p_plan -> 'payments', '[]'::jsonb)) loop
        v_amount := round(coalesce((item ->> 'amount')::numeric, 0) * 100);
        v_date := public.plan_date(item ->> 'paid_on');
        if v_amount between 1 and 100000000000000 and v_date is not null then
          insert into public.project_payments (project_id, installment_id, amount_cents, paid_on, method, note)
          values (
            v_project,
            v_installments[coalesce((item ->> 'installment')::integer, -1) + 1],
            v_amount,
            v_date,
            case when item ->> 'method' in ('mobile_money', 'transfer', 'cash', 'card', 'paypal')
              then (item ->> 'method')::public.payment_method else 'other' end,
            nullif(left(btrim(coalesce(item ->> 'note', '')), 500), '')
          );
        end if;
      end loop;
    end if;
  end if;

  select user_id into v_assignee from public.project_members where project_id = v_project and user_id = auth.uid();

  for phase in select value from jsonb_array_elements(coalesce(p_plan -> 'phases', '[]'::jsonb)) loop
    insert into public.project_phases (project_id, name, position)
    values (v_project, left(coalesce(nullif(btrim(phase ->> 'name'), ''), 'Phase'), 120), v_phase_position)
    returning id into v_phase;
    v_phase_position := v_phase_position + 1;
    v_task_position := 0;
    for task in select value from jsonb_array_elements(coalesce(phase -> 'tasks', '[]'::jsonb)) loop
      insert into public.tasks (project_id, phase_id, title, description, estimated_minutes, status, position, assignee_id)
      values (
        v_project,
        v_phase,
        left(coalesce(nullif(btrim(task ->> 'title'), ''), 'Tâche'), 200),
        nullif(left(btrim(coalesce(task ->> 'detail', '')), 10000), ''),
        least(greatest(round(coalesce((task ->> 'hours')::numeric, 0) * 60), 0), 100000)::integer,
        case when coalesce((task ->> 'done')::boolean, false) then 'done' else 'todo' end::public.task_status,
        v_task_position,
        v_assignee
      );
      v_task_position := v_task_position + 1;
    end loop;
  end loop;
  return v_project;
end;
$$;

revoke execute on function public.apply_project_plan(uuid, jsonb) from public, anon;
grant execute on function public.apply_project_plan(uuid, jsonb) to authenticated;

-- Rattrapage : les tâches créées depuis « Projets clients » (3 décembre 2026), restées sans
-- personne, reviennent à leur auteur s'il est membre du projet. Les plus anciennes ne bougent pas.
update public.tasks t
set assignee_id = t.created_by
where t.assignee_id is null
  and t.created_by is not null
  and t.created_at >= '2026-12-03 00:00:00+00'
  and not exists (select 1 from public.task_assignees a where a.task_id = t.id)
  and exists (select 1 from public.project_members m where m.project_id = t.project_id and m.user_id = t.created_by);

-- Les projets déjà importés perdent les tirets cadratins écrits par l'IA (« A — B » devient « A, B »).
update public.projects set name = regexp_replace(name, '\s*[—–]\s*', ', ', 'g'),
  description = regexp_replace(description, '\s*[—–]\s*', ', ', 'g')
where source_file is not null and (name ~ '[—–]' or description ~ '[—–]');
update public.project_phases ph set name = regexp_replace(ph.name, '\s*[—–]\s*', ', ', 'g')
from public.projects p where p.id = ph.project_id and p.source_file is not null and ph.name ~ '[—–]';
update public.tasks t set title = regexp_replace(t.title, '\s*[—–]\s*', ', ', 'g'),
  description = regexp_replace(t.description, '\s*[—–]\s*', ', ', 'g')
from public.projects p where p.id = t.project_id and p.source_file is not null and t.phase_id is not null
  and (t.title ~ '[—–]' or t.description ~ '[—–]');
