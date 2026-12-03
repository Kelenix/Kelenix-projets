-- Statut « Clos » (projet livré et soldé), qui remplace l'archivage. Dans un fichier à part :
-- une nouvelle valeur d'énumération n'est utilisable qu'une fois sa transaction validée.
alter type public.project_status add value 'closed';
