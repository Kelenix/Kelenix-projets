-- Tests RLS (pgTAP) : `pnpm test:db`. S'appuie sur les comptes de démo de seed.sql.
begin;
select plan(135);

create temp table projects_all_for_test on commit drop as select id from public.projects;
grant select on projects_all_for_test to authenticated;
create temp table foreign_task_for_test on commit drop as
  select id from public.tasks where project_id = 'a0000000-0000-0000-0000-000000000002' limit 1;
grant select on foreign_task_for_test to authenticated;

-- Projet a0…02 : réservé au propriétaire (le collaborateur n'en est pas membre).
-- Collaborateur : demo.collab, membre du seul projet a0…01.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

select is(
  (select count(*) from public.projects where id in ('a0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002'))::int, 1,
  'collaborateur : ne voit que ses projets'
);
select is_empty(
  $$select id from public.tasks where project_id = 'a0000000-0000-0000-0000-000000000002'$$,
  'collaborateur : ne voit pas les tâches des autres projets'
);
select is_empty(
  $$select id from public.clients where id = 'c0000000-0000-0000-0000-000000000002'$$,
  'collaborateur : ne voit pas les clients des autres projets'
);
select throws_ok(
  $$insert into public.clients (name) values ('Intrus')$$,
  '42501', null, 'collaborateur : ne peut pas créer de client'
);
select throws_ok(
  $$insert into public.projects (name) values ('Intrus')$$,
  '42501', null, 'collaborateur : ne peut pas créer de projet'
);
select is_empty(
  $$update public.projects set name = 'Renommé' where id = 'a0000000-0000-0000-0000-000000000001' returning id$$,
  'collaborateur : ne peut pas modifier un projet'
);
select lives_ok(
  $$insert into public.tasks (project_id, title, assignee_id, created_by)
    values ('a0000000-0000-0000-0000-000000000001', 'Tâche collab', '22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111')$$,
  'collaborateur : crée une tâche sur son projet'
);
select throws_ok(
  $$insert into public.tasks (project_id, title) values ('a0000000-0000-0000-0000-000000000002', 'Intrus')$$,
  '42501', null, 'collaborateur : ne peut pas créer de tâche hors de ses projets'
);
select is_empty(
  $$update public.tasks set title = 'x' where project_id = 'a0000000-0000-0000-0000-000000000002' returning id$$,
  'collaborateur : ne peut pas modifier une tâche hors de ses projets'
);
select throws_ok(
  $$update public.profiles set role = 'owner' where id = '22222222-2222-2222-2222-222222222222'$$,
  'P0001', null, 'collaborateur : ne peut pas s''attribuer le rôle propriétaire'
);
select throws_ok(
  $$insert into public.project_members (project_id, user_id)
    values ('a0000000-0000-0000-0000-000000000002', '22222222-2222-2222-2222-222222222222')$$,
  '42501', null, 'collaborateur : ne peut pas s''ajouter à un projet'
);

-- Temps passé : chronomètre sur ses projets uniquement, un seul en cours à la fois.
select lives_ok(
  $$select public.start_timer((select id from public.tasks where project_id = 'a0000000-0000-0000-0000-000000000001' order by created_at limit 1))$$,
  'collaborateur : démarre un chronomètre sur son projet'
);
select lives_ok(
  $$select public.start_timer((select id from public.tasks where project_id = 'a0000000-0000-0000-0000-000000000001' order by created_at desc limit 1))$$,
  'collaborateur : démarrer ailleurs met en pause le chronomètre précédent'
);
select is(
  (select count(*)::int from public.time_entries where user_id = auth.uid() and ended_at is null), 1,
  'un seul chronomètre en cours par personne'
);
select throws_ok(
  $$select public.pause_timer('sieste')$$,
  'P0001', null, 'pause : motif inconnu refusé'
);
select public.pause_timer('meal');
select is(
  (select kind || '/' || pause_reason from public.time_entries where user_id = auth.uid() and ended_at is null), 'pause/meal',
  'pause : le travail s''arrête et une pause « repas » est comptée à part'
);
select lives_ok(
  $$select public.set_pause_reason((select id from public.time_entries where user_id = auth.uid() and ended_at is null), 'meeting')$$,
  'pause : motif corrigeable par son auteur'
);
select public.resume_timer();
select is(
  (select kind from public.time_entries where user_id = auth.uid() and ended_at is null), 'work',
  'reprise : la pause se termine et le travail reprend sur la même tâche'
);
select public.stop_timer();
select is(
  (select count(*)::int from public.time_entries where user_id = auth.uid() and ended_at is null), 0,
  'fin : plus aucune session ouverte'
);

-- Heures oubliées, modification justifiée, description.
create temp table own_task_for_test on commit drop as
  select id from public.tasks where project_id = 'a0000000-0000-0000-0000-000000000001' order by created_at limit 1;
select lives_ok(
  $$select public.log_time((select id from own_task_for_test), date_trunc('day', now()) - interval '400 days' + interval '3 hours',
    date_trunc('day', now()) - interval '400 days' + interval '5 hours', 'Intégration du menu')$$,
  'saisie manuelle : heures oubliées enregistrées'
);
select is(
  (select source || '/' || description from public.time_entries where user_id = auth.uid() and source = 'manual'),
  'manual/Intégration du menu', 'saisie manuelle : marquée « manuelle » avec sa description'
);
select throws_ok(
  $$select public.log_time((select id from own_task_for_test), now() + interval '1 hour', now() + interval '2 hours', null)$$,
  'P0001', null, 'saisie manuelle : pas de temps dans le futur'
);
select throws_ok(
  $$select public.log_time((select id from own_task_for_test), date_trunc('day', now()) - interval '400 days' + interval '4 hours',
    date_trunc('day', now()) - interval '400 days' + interval '6 hours', null)$$,
  'P0001', null, 'saisie manuelle : pas de chevauchement avec une autre session'
);
select throws_ok(
  $$select public.log_time((select id from foreign_task_for_test), now() - interval '3 hours', now() - interval '2 hours', null)$$,
  '42501', null, 'saisie manuelle : uniquement sur ses projets'
);
select throws_ok(
  $$select public.edit_time_entry((select id from public.time_entries where user_id = auth.uid() and source = 'manual'),
    date_trunc('day', now()) - interval '400 days' + interval '3 hours', date_trunc('day', now()) - interval '400 days' + interval '6 hours', '')$$,
  'P0001', null, 'modification : justification obligatoire'
);
select lives_ok(
  $$select public.edit_time_entry((select id from public.time_entries where user_id = auth.uid() and source = 'manual'),
    date_trunc('day', now()) - interval '400 days' + interval '3 hours', date_trunc('day', now()) - interval '400 days' + interval '6 hours', 'Oubli de la dernière heure')$$,
  'modification : acceptée avec justification'
);
select is(
  (select reason from public.time_entry_changes where changed_by = auth.uid()), 'Oubli de la dernière heure',
  'modification : ancienne plage et justification conservées'
);
select throws_ok(
  $$select public.edit_time_entry((select id from public.time_entries where user_id <> auth.uid() limit 1), now() - interval '2 hours', now() - interval '1 hour', 'Tentative')$$,
  '42501', null, 'modification : impossible sur la session d''une autre personne'
);
select lives_ok(
  $$select public.set_time_entry_description((select id from public.time_entries where user_id = auth.uid() and source = 'manual'), 'Menu et pied de page')$$,
  'description : modifiable par l''auteur de la session'
);
select throws_ok(
  $$select public.start_timer((select id from foreign_task_for_test))$$,
  '42501', null, 'collaborateur : ne chronomètre pas une tâche hors de ses projets'
);
select throws_ok(
  $$insert into public.time_entries (task_id) select id from public.tasks where project_id = 'a0000000-0000-0000-0000-000000000001' limit 1$$,
  '42501', null, 'temps passé : aucune insertion directe (horodatage serveur uniquement)'
);
select is_empty(
  $$update public.time_entries set started_at = started_at - interval '10 hours' where user_id = auth.uid() returning id$$,
  'temps passé : impossible de gonfler une session'
);
select is(
  (select created_by from public.tasks where title = 'Tâche collab' limit 1), auth.uid(),
  'auteur d''une tâche : toujours l''utilisateur connecté'
);
update public.tasks set completed_at = now() - interval '1 year' where title = 'Tâche collab';
select is(
  (select completed_at from public.tasks where title = 'Tâche collab' limit 1), null,
  'date de fin : non falsifiable depuis le navigateur'
);

-- Chef de projet : demo.lead, chef du projet a0…01 (rôle « manager » sur ce seul projet).
select set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}', true);
select public.start_timer((select id from own_task_for_test));
select public.pause_timer('rest');
select public.stop_timer();
select ok(
  (select count(*) from public.time_entries where user_id = '22222222-2222-2222-2222-222222222222' and kind = 'pause') > 0,
  'chef de projet : voit les pauses de son équipe'
);
select isnt_empty(
  $$update public.projects set description = 'Piloté par le chef de projet' where id = 'a0000000-0000-0000-0000-000000000001' returning id$$,
  'chef de projet : modifie son projet'
);
select is_empty(
  $$update public.projects set description = 'x' where id = 'a0000000-0000-0000-0000-000000000002' returning id$$,
  'chef de projet : ne modifie pas un autre projet'
);
select throws_ok(
  $$insert into public.project_members (project_id, user_id, role)
    values ('a0000000-0000-0000-0000-000000000001', '44444444-4444-4444-4444-444444444444', 'manager')$$,
  '42501', null, 'chef de projet : ne nomme pas un autre chef'
);
select lives_ok(
  $$insert into public.project_members (project_id, user_id)
    values ('a0000000-0000-0000-0000-000000000001', '44444444-4444-4444-4444-444444444444')$$,
  'chef de projet : ajoute un collaborateur à son projet'
);
select is_empty(
  $$update public.project_members set role = 'manager'
    where project_id = 'a0000000-0000-0000-0000-000000000001' and user_id = '44444444-4444-4444-4444-444444444444' returning user_id$$,
  'chef de projet : ne promeut personne'
);
select lives_ok(
  $$select public.set_pause_reason((select id from public.time_entries
    where user_id = '22222222-2222-2222-2222-222222222222' and kind = 'pause' limit 1), 'rest')$$,
  'chef de projet : corrige le motif d''une pause de son équipe'
);
select throws_ok(
  $$update public.profiles set can_view_reports = true where id = auth.uid()$$,
  'P0001', null, 'chef de projet : ne s''accorde pas l''accès aux rapports'
);
select lives_ok(
  $$insert into public.task_assignees (task_id, user_id, estimated_minutes)
    values ((select id from own_task_for_test), '44444444-4444-4444-4444-444444444444', 90)$$,
  'affectation multiple : un second collaborateur sur la même tâche, avec son temps estimé'
);
select throws_ok(
  $$insert into public.task_assignees (task_id, user_id)
    values ((select id from own_task_for_test), '33333333-3333-3333-3333-333333333333')$$,
  'P0001', null, 'affectation multiple : uniquement des membres du projet'
);

select lives_ok(
  $$insert into public.project_milestones (project_id, title, due_date)
    values ('a0000000-0000-0000-0000-000000000001', 'Jalon du chef', current_date + 7)$$,
  'chef de projet : ajoute un jalon à son projet'
);
select isnt_empty(
  $$update public.projects set budget_minutes = 3000 where id = 'a0000000-0000-0000-0000-000000000001' returning id$$,
  'chef de projet : fixe le budget d''heures de son projet'
);

-- Validation des heures par le chef de projet.
select ok(
  public.approve_time_entries(array(select id from public.time_entries where user_id = '22222222-2222-2222-2222-222222222222' and kind = 'work' and ended_at is not null), true) > 0,
  'chef de projet : valide les heures de son équipe'
);
select isnt_empty(
  $$select id from public.time_entry_audit where action = 'approve'$$,
  'audit : la validation est journalisée et visible du chef de projet'
);

-- Le chef de projet repart en pause « repas », sans la terminer.
select public.start_timer((select id from own_task_for_test));
select public.pause_timer('meal');

-- Retour au collaborateur : la pause en cours est visible, l'historique des pauses reste privé.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select is_empty(
  $$select id from public.time_entries where user_id = '55555555-5555-5555-5555-555555555555' and kind = 'pause' and ended_at is not null$$,
  'collaborateur : ne voit pas l''historique des pauses des autres'
);
select is(
  (select pause_reason from public.time_entries where user_id = '55555555-5555-5555-5555-555555555555' and kind = 'pause' and ended_at is null),
  'meal', 'collaborateur : voit la pause en cours d''un membre du projet et son motif'
);
select throws_ok(
  $$select public.approve_time_entries(array(select id from public.time_entries where user_id = auth.uid() and ended_at is not null), true)$$,
  '42501', null, 'collaborateur : ne valide pas ses propres heures'
);
select throws_ok(
  $$select public.edit_time_entry((select id from public.time_entries where user_id = auth.uid() and source = 'manual'),
    date_trunc('day', now()) - interval '400 days' + interval '2 hours', date_trunc('day', now()) - interval '400 days' + interval '6 hours', 'Après validation')$$,
  'P0001', null, 'heures validées : plus modifiables par leur auteur'
);
select throws_ok(
  $$select public.set_time_entry_billable((select id from public.time_entries where user_id = auth.uid() and source = 'manual'), false)$$,
  '42501', null, 'heures validées : facturation figée pour leur auteur'
);
select isnt_empty(
  $$select id from public.time_entry_audit where entry_user_id = auth.uid() and action in ('manual_add', 'edit', 'approve')$$,
  'audit : chacun voit l''historique de ses propres heures'
);
select lives_ok($$insert into public.tags (name, color) values ('Urgent client', 'red')$$, 'tags : un membre crée un tag');
select is_empty($$delete from public.tags where name = 'Urgent client' returning id$$, 'tags : seul un administrateur supprime un tag');
select lives_ok(
  $$insert into public.absences (kind, start_date, end_date) values ('leave', current_date + 10, current_date + 14)$$,
  'absences : chacun déclare ses congés'
);
select throws_ok(
  $$insert into public.absences (user_id, kind, start_date, end_date) values ('55555555-5555-5555-5555-555555555555', 'sick', current_date, current_date)$$,
  '42501', null, 'absences : pas au nom d''un autre'
);
select throws_ok(
  $$insert into public.holidays (day, name) values (current_date + 3, 'Intrus')$$,
  '42501', null, 'jours fériés : gérés par un administrateur'
);
select public.start_timer((select id from own_task_for_test));
select throws_ok(
  $$select public.stop_timer_at(now() + interval '1 hour')$$,
  'P0001', null, 'session oubliée : heure de fin jamais dans le futur'
);
select public.stop_timer();
select isnt_empty(
  $$select id from public.time_entries where user_id = '55555555-5555-5555-5555-555555555555' and kind = 'work'$$,
  'collaborateur : voit le temps de travail de l''équipe'
);
select throws_ok(
  $$update public.profiles set can_view_reports = true where id = auth.uid()$$,
  'P0001', null, 'collaborateur : ne s''accorde pas l''accès aux rapports'
);
select isnt_empty(
  $$select id from public.project_milestones where project_id = 'a0000000-0000-0000-0000-000000000001'$$,
  'collaborateur : voit les jalons de ses projets'
);
select throws_ok(
  $$insert into public.project_milestones (project_id, title, due_date)
    values ('a0000000-0000-0000-0000-000000000001', 'Intrus', current_date)$$,
  '42501', null, 'collaborateur : ne crée pas de jalon'
);
select is_empty(
  $$update public.projects set budget_minutes = 1 where id = 'a0000000-0000-0000-0000-000000000001' returning id$$,
  'collaborateur : ne modifie pas le budget d''heures'
);

-- Propriétaire : voit et gère tout.
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select is(
  (select count(*) from public.projects)::int, (select count(*)::int from projects_all_for_test),
  'propriétaire : voit tous les projets'
);
select lives_ok(
  $$insert into public.clients (name) values ('Nouveau client')$$,
  'propriétaire : crée un client'
);
select throws_ok(
  $$insert into public.tasks (project_id, title, assignee_id)
    values ('a0000000-0000-0000-0000-000000000002', 'Assignation invalide', '22222222-2222-2222-2222-222222222222')$$,
  'P0001', null, 'le responsable doit être membre du projet'
);
select isnt_empty(
  $$update public.profiles set can_view_reports = true where id = '22222222-2222-2222-2222-222222222222' returning id$$,
  'administrateur : accorde l''accès aux rapports'
);
delete from public.task_assignees
where user_id = '22222222-2222-2222-2222-222222222222' and task_id = (select id from public.tasks where title = 'Intégration du paiement');
select is(
  (select assignee_id from public.tasks where title = 'Intégration du paiement'), null,
  'désaffecter le responsable principal libère la responsabilité'
);
select throws_ok(
  $$insert into public.tasks (project_id, title, is_blocked) values ('a0000000-0000-0000-0000-000000000001', 'Bloquée', true)$$,
  '23514', null, 'une tâche bloquée exige une explication'
);

-- Date de fin : posée au passage à « Terminé », effacée à la réouverture.
update public.tasks set status = 'done' where title = 'Rédiger les mentions légales';
select isnt((select completed_at from public.tasks where title = 'Rédiger les mentions légales'), null, 'terminer une tâche renseigne sa date de fin');
update public.tasks set status = 'todo' where title = 'Rédiger les mentions légales';
select is((select completed_at from public.tasks where title = 'Rédiger les mentions légales'), null, 'rouvrir une tâche efface sa date de fin');

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
update public.projects set billable_default = false where id = 'a0000000-0000-0000-0000-000000000002';
select public.log_time(
  (select id from public.tasks where project_id = 'a0000000-0000-0000-0000-000000000002' limit 1),
  date_trunc('day', now()) - interval '500 days' + interval '9 hours', date_trunc('day', now()) - interval '500 days' + interval '10 hours', 'Interne'
);
select is(
  (select billable from public.time_entries where description = 'Interne' and user_id = auth.uid()), false,
  'facturable : une session prend le réglage de son projet'
);

-- Finances personnelles : propres à chaque administrateur.
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select lives_ok(
  $$insert into public.fin_incomes (amount_cents, received_on, source) values (140000, current_date, 'Salaire')$$,
  'finances : l''administrateur enregistre un revenu'
);
select throws_ok(
  $$insert into public.fin_allocation_rules (month, scope, growth, stability, essentials, reward)
    values (date_trunc('month', current_date), 'from', 30, 15, 50, 10)$$,
  '23514', null, 'finances : une répartition doit totaliser 100 %'
);
select throws_ok(
  $$insert into public.fin_investment_movements (asset_id, kind, amount_cents, occurred_on)
    values (gen_random_uuid(), 'contribution', 1000, current_date)$$,
  '23503', null, 'finances : un versement doit viser un de ses propres actifs'
);
select throws_ok(
  $$insert into public.fin_incomes (user_id, amount_cents, received_on, source)
    values ('22222222-2222-2222-2222-222222222222', 100, current_date, 'Intrus')$$,
  '42501', null, 'finances : impossible d''écrire au nom d''un autre utilisateur'
);
-- Projets de l'année : privés, comme les finances.
select lives_ok(
  $$insert into public.personal_projects (year, title, duration_value, duration_unit) values (2027, 'Projet test RLS', 3, 'weeks')$$,
  'projets de l''année : l''administrateur ajoute un projet'
);
select throws_ok(
  $$insert into public.personal_projects (year, title, duration_value) values (2027, 'Sans unité', 3)$$,
  '23514', null, 'projets de l''année : le temps prévu exige une unité'
);
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select is_empty($$select id from public.fin_incomes$$, 'finances : un collaborateur ne voit aucune donnée financière');
select throws_ok(
  $$insert into public.fin_incomes (amount_cents, received_on, source) values (100, current_date, 'Test')$$,
  '42501', null, 'finances : espace réservé aux administrateurs'
);

select throws_ok(
  $$insert into public.personal_projects (year, title) values (2027, 'Intrus')$$,
  '42501', null, 'projets de l''année : espace réservé aux administrateurs'
);
select is_empty($$select id from public.personal_projects$$, 'projets de l''année : un collaborateur ne voit aucun projet');

-- Projets clients : l'argent du client et les notes internes sont réservés aux administrateurs.
select is_empty($$select project_id from public.project_billing$$, 'projets clients : un collaborateur ne voit ni budget ni notes');
select is_empty($$select id from public.project_payments$$, 'projets clients : un collaborateur ne voit pas les paiements');
select throws_ok(
  $$insert into public.project_payments (project_id, amount_cents, paid_on) values ('a0000000-0000-0000-0000-000000000001', 100, current_date)$$,
  '42501', null, 'projets clients : un collaborateur n''enregistre pas de paiement'
);
select is(
  (select count(*)::int from public.project_phases where project_id = 'a0000000-0000-0000-0000-000000000001'), 2,
  'projets clients : un collaborateur voit les phases de son projet'
);
select throws_ok(
  $$insert into public.project_phases (project_id, name) values ('a0000000-0000-0000-0000-000000000001', 'Intrus')$$,
  '42501', null, 'projets clients : un collaborateur ne crée pas de phase'
);
select throws_ok(
  $$select public.apply_project_plan('a0000000-0000-0000-0000-000000000001', '{"phases": []}')$$,
  'P0001', null, 'projets clients : un collaborateur ne remplace pas le découpage d''un projet'
);
select set_config('request.jwt.claims', '{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}', true);
select is_empty($$select id from public.project_installments$$, 'projets clients : un chef de projet ne voit pas l''échéancier');
select lives_ok(
  $$insert into public.project_phases (project_id, name, position) values ('a0000000-0000-0000-0000-000000000001', 'Recette', 2)$$,
  'projets clients : un chef de projet ajoute une phase à son projet'
);
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select throws_ok(
  $$insert into public.project_payments (project_id, installment_id, amount_cents, paid_on)
    values ('a0000000-0000-0000-0000-000000000002', 'd0000000-0000-0000-0000-000000000001', 100, current_date)$$,
  'P0001', null, 'projets clients : un paiement ne règle qu''une échéance de son projet'
);
select throws_ok(
  $$update public.tasks set phase_id = 'b0000000-0000-0000-0000-000000000001' where title = 'Atelier de cadrage'$$,
  'P0001', null, 'projets clients : la phase d''une tâche appartient à son projet'
);
create temp table imported_for_test on commit drop as
  select public.apply_project_plan(null, '{"client": "julie bernard (démo)", "title": "Import test", "kind": "saas",
    "phases": [{"name": "Cadrage", "tasks": [{"title": "Valider le périmètre", "detail": "Atelier.", "hours": 2.5, "done": true},
                                             {"title": "Rédiger le devis", "hours": 1, "checklist": [
                                               {"label": "Lister les postes", "done": true}, {"label": " ", "done": true},
                                               {"label": "Chiffrer", "done": false}, {"label": "Envoyer au client", "done": false}]}]},
               {"name": "Développement", "tasks": [{"title": "Créer la base", "hours": 4}]}]}') as id;
select is(
  (select count(*)::int from public.tasks where project_id = (select id from imported_for_test)), 3,
  'import : crée le projet avec ses phases et ses tâches'
);
select is(
  (select client_id from public.projects where id = (select id from imported_for_test)), 'c0000000-0000-0000-0000-000000000001'::uuid,
  'import : retrouve le client existant par son nom, sans tenir compte de la casse'
);
select is(
  (select count(*)::int from public.project_billing where project_id = (select id from imported_for_test)), 1,
  'projets clients : la ligne de facturation est créée avec le projet'
);
select is((select estimated_minutes from public.tasks where title = 'Valider le périmètre'), 150, 'import : heures estimées converties en minutes');
select is((select status::text from public.tasks where title = 'Valider le périmètre'), 'done', 'import : une tâche marquée faite est terminée');
select is(
  (select string_agg(c.label || case when c.done then ' (fait)' else '' end, ', ' order by c.created_at)
    from public.task_checklist_items c join public.tasks t on t.id = c.task_id where t.title = 'Rédiger le devis'),
  'Lister les postes (fait), Chiffrer, Envoyer au client',
  'import : la checklist de la tâche est reprise dans l''ordre, étapes faites cochées, étape vide ignorée'
);
select is(
  (select count(*)::int from public.task_assignees a join public.tasks t on t.id = a.task_id
    where t.project_id = (select id from imported_for_test) and a.user_id = '11111111-1111-1111-1111-111111111111'), 3,
  'import : les tâches sont affectées à l''auteur de l''import (« Mes tâches »)'
);
create temp table detailed_for_test on commit drop as
  select public.apply_project_plan(null, '{"client": "Le Jardin du Wouri SARL", "client_email": "clarisse@jardin-du-wouri.test",
    "client_phone": "+237 690 00 00 00", "title": "Site du restaurant", "kind": "site", "start_date": "2026-11-12",
    "due_date": "2027-02-15", "currency": "XAF", "budget": 2400000,
    "installments": [{"label": "Acompte (30 %)", "amount": 720000, "due_date": "2026-11-15"},
                     {"label": "Date impossible", "amount": 10, "due_date": "2026-02-30"},
                     {"label": "Livraison (30 %)", "amount": 720000, "due_date": "2027-02-15"}],
    "payments": [{"amount": 720000, "paid_on": "2026-11-18", "method": "mobile_money", "installment": 0, "note": "MP261118"}],
    "notes": "Moyens acceptés : Mobile Money, virement, espèces.", "phases": []}') as id;
select is(
  (select notes from public.project_billing where project_id = (select id from detailed_for_test)),
  'Moyens acceptés : Mobile Money, virement, espèces.',
  'import : les conditions sans autre place vont dans les notes internes'
);
select is(
  (select row(c.name, c.email, c.phone)::text from public.clients c join public.projects p on p.client_id = c.id
    where p.id = (select id from detailed_for_test)),
  row('Le Jardin du Wouri SARL', 'clarisse@jardin-du-wouri.test', '+237 690 00 00 00')::text,
  'import : le client est créé avec son e-mail et son téléphone'
);
select is(
  (select row(p.start_date, p.due_date, b.currency, b.budget_cents)::text from public.projects p
    join public.project_billing b on b.project_id = p.id where p.id = (select id from detailed_for_test)),
  row('2026-11-12'::date, '2027-02-15'::date, 'XAF', 240000000::bigint)::text,
  'import : dates, devise et budget repris du document'
);
select is(
  (select array_agg(label order by position) from public.project_installments where project_id = (select id from detailed_for_test)),
  array['Acompte (30 %)', 'Livraison (30 %)'],
  'import : échéancier repris, une échéance à la date impossible est ignorée'
);
select is(
  (select i.label from public.project_payments pay join public.project_installments i on i.id = pay.installment_id
    where pay.project_id = (select id from detailed_for_test) and pay.amount_cents = 72000000 and pay.note = 'MP261118'),
  'Acompte (30 %)',
  'import : le paiement reçu règle la bonne échéance'
);
select public.apply_project_plan((select id from imported_for_test), '{"phases": [{"name": "Unique", "tasks": [{"title": "Tout refaire", "hours": 3}]}]}');
select is(
  (select array_agg(title) from public.tasks where project_id = (select id from imported_for_test)), array['Tout refaire'],
  'redécoupage : remplace toutes les tâches du projet'
);
select is(
  (select assignee_id from public.tasks where title = 'Tout refaire'), '11111111-1111-1111-1111-111111111111'::uuid,
  'redécoupage : les nouvelles tâches sont affectées à son auteur'
);

-- Synchronisation entre navigateurs : la version avance à chaque modification.
create temp table version_for_test on commit drop as select public.data_version() as v;
update public.tasks set title = title where title = 'Rédiger les mentions légales';
select cmp_ok(public.data_version(), '>', (select v from version_for_test), 'synchronisation : une modification fait avancer la version des données');

-- ─── Comptes « Espace personnel » (ADR-037) : demo.perso n'a que son agenda ────────────────
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"77777777-7777-7777-7777-777777777777","role":"authenticated"}', true);
select is_empty($$select id from public.projects$$, 'compte personnel : aucun projet visible');
select is_empty($$select id from public.tasks$$, 'compte personnel : aucune tâche visible');
select is_empty($$select id from public.clients$$, 'compte personnel : aucun client visible');
select is_empty($$select id from public.time_entries$$, 'compte personnel : aucune session de temps visible');
select is_empty($$select id from public.tags$$, 'compte personnel : aucune étiquette visible');
select is_empty($$select id from public.personal_projects$$, 'compte personnel : aucun projet personnel de l''administrateur visible');
select is(
  (select array_agg(email order by email) from public.profiles), array['demo.perso@kelenix.test'],
  'compte personnel : ne voit que son propre profil'
);
select throws_ok(
  $$insert into public.tags (name, created_by) values ('Intrus', auth.uid())$$,
  '42501', null, 'compte personnel : ne peut rien écrire dans Kelenix'
);
select throws_ok(
  $$select public.start_timer((select id from foreign_task_for_test))$$,
  '42501', null, 'compte personnel : ne peut pas chronométrer une tâche'
);
select throws_ok(
  $$update public.profiles set role = 'owner' where id = auth.uid()$$,
  null, null, 'compte personnel : ne peut pas changer son rôle'
);
select lives_ok(
  $$insert into public.planner_items (id, kind, data) values ('99999999-0000-4000-8000-000000000001', 'task', '{"title": "Réviser", "status": "todo"}')$$,
  'compte personnel : ajoute un élément à son agenda'
);
select is(
  (select data ->> 'title' from public.planner_items where id = '99999999-0000-4000-8000-000000000001'), 'Réviser',
  'compte personnel : relit son agenda'
);
select throws_ok(
  $$insert into public.planner_items (kind, data) values ('Pas valide', '{}')$$,
  '23514', null, 'agenda : type d''élément invalide refusé'
);
select throws_ok(
  $$insert into public.planner_items (kind, data, user_id) values ('task', '{}', '11111111-1111-1111-1111-111111111111')$$,
  '42501', null, 'compte personnel : ne peut pas écrire dans l''agenda de quelqu''un d''autre'
);

-- Personne d'autre ne lit l'agenda, pas même l'administrateur ; les collaborateurs ignorent ce compte.
select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
select is_empty($$select id from public.planner_items$$, 'administrateur : ne voit pas l''agenda d''un compte personnel');
select lives_ok(
  $$insert into public.planner_items (kind, data) values ('task', '{"title": "Agenda de l''administrateur"}')$$,
  'administrateur : a son propre agenda (ADR-038)'
);
select is(
  (select count(*) from public.planner_items)::int, 1,
  'administrateur : ne relit que son propre agenda'
);
select is(
  (select count(*) from public.profiles where role = 'personal')::int, 1,
  'administrateur : voit le compte personnel pour le gérer'
);
select throws_ok(
  $$insert into public.project_members (project_id, user_id) values ('a0000000-0000-0000-0000-000000000001', '77777777-7777-7777-7777-777777777777')$$,
  'P0001', null, 'administrateur : ne peut pas rattacher un compte personnel à un projet'
);
select throws_ok(
  $$update public.profiles set role = 'collaborator' where id = '77777777-7777-7777-7777-777777777777'$$,
  null, null, 'administrateur : un compte personnel ne change pas de type'
);
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select is_empty($$select id from public.profiles where role = 'personal'$$, 'collaborateur : ne voit pas les comptes personnels');

-- Agenda dans l'espace Kelenix (ADR-038) : réservé aux administrateurs, privé à chacun.
select set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);
select throws_ok(
  $$insert into public.planner_items (kind, data) values ('task', '{}')$$,
  '42501', null, 'collaborateur : n''a pas d''agenda'
);
select is_empty($$select id from public.planner_items$$, 'collaborateur : ne voit aucun agenda');
select set_config('request.jwt.claims', '{"sub":"77777777-7777-7777-7777-777777777777","role":"authenticated"}', true);
select is_empty(
  $$select id from public.planner_items where user_id <> '77777777-7777-7777-7777-777777777777'$$,
  'compte personnel : ne voit pas l''agenda de l''administrateur'
);

-- Anonyme : aucun accès.
reset role;
set local role anon;
select is_empty($$select id from public.projects$$, 'anonyme : aucun projet visible');
select throws_ok($$select public.data_version()$$, '42501', null, 'anonyme : version des données inaccessible');

select * from finish();
rollback;
