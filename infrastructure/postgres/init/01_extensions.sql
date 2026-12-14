-- PostgreSQL init script — SmartMatch Nexus
-- Exécuté une seule fois lors de la première initialisation du conteneur

-- Extensions nécessaires
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "unaccent";

-- Vérification de la version pgvector
DO $$
BEGIN
  RAISE NOTICE 'Extensions initialisées : uuid-ossp, pgcrypto, vector (pgvector), pg_trgm, unaccent';
END $$;
