-- Nouveau type de compte « Espace personnel » (ADR-037) : une personne qui se connecte au même site
-- mais n'utilise que son agenda personnel. La valeur est ajoutée seule : Postgres n'autorise son
-- emploi qu'une fois cette transaction validée (voir la migration suivante).
alter type public.app_role add value 'personal';
