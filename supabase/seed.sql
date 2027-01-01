-- Données de DÉMONSTRATION fictives — base locale uniquement (`supabase db reset`).
-- Ne jamais appliquer en production. Comptes de démo :
--   propriétaire   : demo.owner@kelenix.test  / KelenixDemo2026!
--   collaborateur  : demo.collab@kelenix.test / KelenixDemo2026!
--   chef de projet : demo.lead@kelenix.test   / KelenixDemo2026! (chef du projet « Site e-commerce »)
--   espace personnel : demo.perso@kelenix.test / KelenixDemo2026! (agenda personnel, sans accès à Kelenix)

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new
) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated',
   'demo.owner@kelenix.test', extensions.crypt('KelenixDemo2026!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"],"role":"owner"}', '{"full_name":"Alex Martin (démo)"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated',
   'demo.collab@kelenix.test', extensions.crypt('KelenixDemo2026!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"],"role":"collaborator"}', '{"full_name":"Sam Leroy (démo)"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '55555555-5555-5555-5555-555555555555', 'authenticated', 'authenticated',
   'demo.lead@kelenix.test', extensions.crypt('KelenixDemo2026!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"],"role":"collaborator"}', '{"full_name":"Nora Diallo (démo)"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '77777777-7777-7777-7777-777777777777', 'authenticated', 'authenticated',
   'demo.perso@kelenix.test', extensions.crypt('KelenixDemo2026!', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"],"role":"personal"}', '{"full_name":"Paola Démo"}', now(), now(), '', '', '', '');

insert into auth.identities (id, user_id, provider_id, identity_data, provider, created_at, updated_at, last_sign_in_at)
select gen_random_uuid(), id, id::text,
       jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true),
       'email', now(), now(), now()
from auth.users
where id in ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', '55555555-5555-5555-5555-555555555555',
             '77777777-7777-7777-7777-777777777777');

insert into public.clients (id, name, company, email, notes) values
  ('c0000000-0000-0000-0000-000000000001', 'Julie Bernard (démo)', 'Atelier Fictif', 'julie@exemple.test', 'Client de démonstration.'),
  ('c0000000-0000-0000-0000-000000000002', 'Marc Petit (démo)', null, null, null);

insert into public.projects (id, name, description, client_id, due_date, status) values
  ('a0000000-0000-0000-0000-000000000001', 'Site e-commerce (démo)', 'Boutique en ligne de démonstration.',
   'c0000000-0000-0000-0000-000000000001', current_date + 30, 'in_progress'),
  ('a0000000-0000-0000-0000-000000000002', 'Application mobile (démo)', null,
   'c0000000-0000-0000-0000-000000000002', current_date + 60, 'planned');

insert into public.project_members (project_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', '11111111-1111-1111-1111-111111111111', 'member'),
  ('a0000000-0000-0000-0000-000000000001', '22222222-2222-2222-2222-222222222222', 'member'),
  ('a0000000-0000-0000-0000-000000000001', '55555555-5555-5555-5555-555555555555', 'manager'),
  ('a0000000-0000-0000-0000-000000000002', '11111111-1111-1111-1111-111111111111', 'member');

insert into public.tasks (project_id, title, status, priority, assignee_id, due_date, is_blocked, blocked_reason, created_by, completed_at) values
  ('a0000000-0000-0000-0000-000000000001', 'Maquettes des pages produit', 'done', 'normal', '11111111-1111-1111-1111-111111111111', current_date - 5, false, null, '11111111-1111-1111-1111-111111111111', now() - interval '12 days'),
  ('a0000000-0000-0000-0000-000000000001', 'Intégration du paiement', 'in_progress', 'high', '22222222-2222-2222-2222-222222222222', current_date + 3, true, 'En attente des accès du client.', '11111111-1111-1111-1111-111111111111', null),
  ('a0000000-0000-0000-0000-000000000001', 'Rédiger les mentions légales', 'todo', 'low', null, current_date - 1, false, null, '11111111-1111-1111-1111-111111111111', null),
  ('a0000000-0000-0000-0000-000000000002', 'Atelier de cadrage', 'todo', 'normal', '11111111-1111-1111-1111-111111111111', current_date + 7, false, null, '11111111-1111-1111-1111-111111111111', null);

insert into public.task_checklist_items (task_id, label, done)
select id, item.label, item.done
from public.tasks,
     (values ('Créer le compte marchand', true), ('Configurer les clés de test', false), ('Tester un paiement complet', false))
       as item (label, done)
where title = 'Intégration du paiement';


-- Plusieurs collaborateurs sur la même tâche, avec leur temps estimé.
insert into public.task_assignees (task_id, user_id, estimated_minutes)
select id, u.user_id, u.minutes
from public.tasks,
     (values ('22222222-2222-2222-2222-222222222222'::uuid, 480), ('55555555-5555-5555-5555-555555555555'::uuid, 120)) as u (user_id, minutes)
where title = 'Intégration du paiement'
on conflict (task_id, user_id) do update set estimated_minutes = excluded.estimated_minutes;

-- Suivi : budget d'heures et jalons.
update public.projects set budget_minutes = 40 * 60 where id = 'a0000000-0000-0000-0000-000000000001';
insert into public.project_milestones (project_id, title, due_date, done_at) values
  ('a0000000-0000-0000-0000-000000000001', 'Maquettes validées', current_date - 10, now() - interval '9 days'),
  ('a0000000-0000-0000-0000-000000000001', 'Mise en ligne', current_date + 30, null);

-- Projets clients : type, dates, phases, estimations, facturation, échéancier et paiements.
update public.projects set kind = 'site', start_date = current_date - 30 where id = 'a0000000-0000-0000-0000-000000000001';
update public.projects set kind = 'app', start_date = current_date + 5 where id = 'a0000000-0000-0000-0000-000000000002';
update public.clients set phone = '+237 6 99 00 00 00' where id = 'c0000000-0000-0000-0000-000000000002';

insert into public.project_phases (id, project_id, name, position) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Conception', 0),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Développement', 1);
update public.tasks set phase_id = 'b0000000-0000-0000-0000-000000000001', estimated_minutes = 6 * 60, position = 0
  where title = 'Maquettes des pages produit';
update public.tasks set phase_id = 'b0000000-0000-0000-0000-000000000002', estimated_minutes = 10 * 60, position = 0
  where title = 'Intégration du paiement';
update public.tasks set phase_id = 'b0000000-0000-0000-0000-000000000002', estimated_minutes = 90, position = 1
  where title = 'Rédiger les mentions légales';

update public.project_billing set currency = 'EUR', budget_cents = 480000, notes = 'Accès hébergeur : voir le coffre-fort.'
  where project_id = 'a0000000-0000-0000-0000-000000000001';
update public.project_billing set currency = 'XAF', budget_cents = 250000000
  where project_id = 'a0000000-0000-0000-0000-000000000002';

insert into public.project_installments (id, project_id, label, due_date, amount_cents, position) values
  ('d0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Acompte au démarrage (30 %)', current_date - 30, 144000, 0),
  ('d0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Étape intermédiaire (40 %)', current_date + 3, 192000, 1),
  ('d0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', 'Solde à la livraison (30 %)', current_date + 30, 144000, 2);
insert into public.project_payments (project_id, installment_id, amount_cents, paid_on, method) values
  ('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 144000, current_date - 28, 'transfer');
