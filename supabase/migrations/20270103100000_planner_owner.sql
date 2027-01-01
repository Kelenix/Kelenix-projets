-- Agenda dans l'espace Kelenix (ADR-038) : un administrateur a lui aussi son agenda (« Aujourd'hui »,
-- « Calendrier »), dans la même table. Chaque ligne reste strictement privée à la personne qui l'a
-- créée : un administrateur ne lit toujours pas l'agenda d'un compte personnel, ni l'inverse, et
-- les collaborateurs n'ont pas d'agenda.
drop policy planner_items_owner on public.planner_items;
create policy planner_items_owner on public.planner_items for all to authenticated
  using (user_id = auth.uid() and (public.is_personal() or public.is_owner()))
  with check (user_id = auth.uid() and (public.is_personal() or public.is_owner()));
