# ImmoVision — Claude Code Project Config

## Projet
SaaS immobilier premium propulsé par IA. Stack : NestJS (API) + Next.js 15 (Web) + PostgreSQL via Supabase/Prisma.

## Architecture
```
immovision/
├── apps/
│   ├── api/          # NestJS backend — port 3001
│   └── web/          # Next.js 15 frontend — port 3000
├── packages/
│   └── shared/       # Types partagés (à créer si besoin)
├── CLAUDE.md
└── package.json      # Workspace root
```

## Commandes
```bash
# Dev
cd apps/api && npm run start:dev     # Backend NestJS
cd apps/web && npm run dev           # Frontend Next.js

# Tests
cd apps/api && npm run test          # Unit tests NestJS
cd apps/api && npm run test:e2e      # E2E tests

# Build
cd apps/api && npm run build
cd apps/web && npm run build

# DB
cd apps/api && npx prisma migrate dev    # Migration
cd apps/api && npx prisma studio         # GUI Prisma
cd apps/api && npx prisma db seed       # Seed data
```

## Variables d'environnement
- `apps/api/.env` — DATABASE_URL, JWT_SECRET, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
- `apps/web/.env.local` — NEXT_PUBLIC_API_URL, NEXT_PUBLIC_MAPBOX_TOKEN

**À compléter par Jonathan après création des projets Supabase.**

## Design System
- Accent: `#2C2B5E` (dark) / `#7B79D4` (dark mode)
- Gold: `#A07840` (light) / `#C4964E` (dark mode)
- Fonts: Playfair Display (display), Inter (sans), JetBrains Mono (mono)
- Tokens CSS dans `apps/web/src/app/globals.css`
- Dark mode via `data-theme="dark"` sur `<html>`

## Pages
- `/` — Home : hero parallax, NLP search, listings, PE teaser
- `/search` — Recherche avec filtres + carte
- `/listings/[id]` — Détail annonce
- `/pe` — Dashboard Private Equity investisseur
- `/virtual-tour/[id]` — Tour virtuel 360° simulé

## API Endpoints (NestJS port 3001)
- `POST /auth/register` — inscription
- `POST /auth/login` — login → JWT
- `GET /auth/me` — profil
- `GET /listings` — liste avec filtres
- `GET /listings/:id` — détail
- `POST /listings/:id/save` — favoris
- `GET /deals` — deals PE
- `GET /search?q=` — NLP search
- `GET /investments/my` — mes investissements
- `GET /investments/portfolio-summary` — KPIs PE

## Règles métier
- Score IA entre 0 et 10 — affiché seulement si >= 7.5
- DPE : A(vert) B C D E F G(rouge)
- Listings "Vente" = price en euros, "Location" = price en €/mois
- PE : ticket min 10 000€, IRR cible 8–14%, durée 30–48 mois
- JWT expiry 7 jours

## Supabase
Jonathan configure manuellement les projets Supabase et passe les valeurs dans les .env.
Ne pas hardcoder de credentials. Utiliser les variables d'environnement.

## Conventions
- Conventional commits (EN) : feat/fix/refactor/chore/docs
- Feature branches → dev → staging → main
- TDD : specs avant implémentation
- Pas de any TypeScript
- Pas de secrets dans le code
