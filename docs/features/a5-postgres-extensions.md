# A5 — Application des extensions PostgreSQL — 2026-07-03

## Contexte
`IMPLEMENTATION_STRATEGY.md` Epic A. `apps/api/prisma/extensions.sql` existait mais n'était pas tracké par git et son statut d'application sur la base réelle n'était pas confirmé.

## Ce qui a changé
- Exécuté `npx prisma db execute --schema prisma/schema.prisma --file prisma/extensions.sql` sur la base Supabase distante (configurée dans `apps/api/.env`).
- `apps/api/prisma/extensions.sql` ajouté au suivi git (n'était qu'untracked jusqu'ici).

## Décisions techniques
- **Exécution directe sur la base distante confirmée avec Jonathan avant action** : c'est la première action de la session touchant une infrastructure partagée plutôt que des fichiers locaux — jugé nécessaire de demander confirmation malgré le faible risque (extensions additives, `IF NOT EXISTS`, aucune perte de données possible).

## Comment tester
```bash
psql "$DIRECT_URL" -c "SELECT extname, extversion FROM pg_extension ORDER BY extname;"
```
Confirmé présentes : `uuid-ossp` (1.1), `pg_trgm` (1.6), `unaccent` (1.1), `postgis` (3.3.7), `vector` (0.8.0). Déjà présentes indépendamment (Supabase par défaut) : `pgcrypto`, `pg_stat_statements`, `supabase_vault`, `plpgsql`.

## Écarts avec les specs / limitations connues
Aucun — les 5 extensions demandées sont actives. Le schema Prisma ne les exploite pas encore activement partout où elles pourraient l'être (ex: `pgvector` pour la recherche sémantique de listings — le modèle `ai.ListingEmbedding` existe mais son usage réel dépend d'un travail applicatif séparé, pas de ce ticket infra).

## Suite
- Continuer Epic A (`IMPLEMENTATION_STRATEGY.md`) : A6 (endpoints manquants).
