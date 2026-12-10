-- Dépense marquée « payée » : repère visuel dans la liste du mois, sans effet sur les calculs (ADR-035).
-- La politique RLS existante de fin_expenses (propriétaire administrateur) couvre la nouvelle colonne.
alter table public.fin_expenses add column paid boolean not null default false;
