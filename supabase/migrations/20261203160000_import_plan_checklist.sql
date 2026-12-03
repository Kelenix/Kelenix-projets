-- Import d'un cahier des charges (ADR-032) : chaque tâche reçoit sa checklist (2 à 5 étapes
-- proposées par l'IA, cochées seulement si le document les dit faites). Même fonction que
-- 20261203140000_import_plan_details.sql, avec l'enregistrement de la checklist en plus.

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
  v_task uuid;
  v_item_position integer;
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
      )
      returning id into v_task;
      -- Checklist de la tâche, dans l'ordre du document (tri par date de création).
      v_item_position := 0;
      for item in select value from jsonb_array_elements(coalesce(task -> 'checklist', '[]'::jsonb)) loop
        continue when nullif(btrim(item ->> 'label'), '') is null or v_item_position >= 20;
        insert into public.task_checklist_items (task_id, label, done, created_at)
        values (v_task, left(btrim(item ->> 'label'), 200), coalesce((item ->> 'done')::boolean, false),
          now() + v_item_position * interval '1 millisecond');
        v_item_position := v_item_position + 1;
      end loop;
      v_task_position := v_task_position + 1;
    end loop;
  end loop;
  return v_project;
end;
$$;

revoke execute on function public.apply_project_plan(uuid, jsonb) from public, anon;
grant execute on function public.apply_project_plan(uuid, jsonb) to authenticated;
