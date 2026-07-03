-- Extensions PostgreSQL requises pour ImmoVision
-- À exécuter une seule fois via : npx prisma db execute --file prisma/extensions.sql

-- Core
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";
CREATE EXTENSION IF NOT EXISTS "unaccent";

-- Geo
CREATE EXTENSION IF NOT EXISTS "postgis";

-- Vector embeddings (Ollama nomic-embed-text)
CREATE EXTENSION IF NOT EXISTS "vector";
