# ImmoVision — Claude Code Project Config

## Projet
SaaS immobilier premium propulsé par IA. Stack : NestJS (API) + Next.js 15 (Web) + PostgreSQL via Supabase/Prisma.

## Architecture
```
immovision/
├── apps/
│   ├── api/          # NestJS backend — port 3001 (auth, listings, search, deals, investments, tours, ai)
│   ├── web/          # Next.js 15 marketplace — port 3000
│   └── 360/           # ImmoVision360 — éditeur/visite virtuelle autonome — port 3002
├── packages/
│   └── shared/       # Types partagés (à créer si besoin)
├── CLAUDE.md
├── ROADMAP.md        # Écarts code vs specs — à tenir à jour à chaque feature (voir "Documentation des features")
├── IMPLEMENTATION_STRATEGY.md  # Découpage Epics → Features → micro-tâches, mappé sur les pipelines ADA
└── package.json      # Workspace root
```

**ImmoVision360 (`apps/360`) est un service à part entière**, pas un module de la marketplace. Il embarque son propre éditeur de tours (hotspots, floor plan), une vue mobile, et consomme l'IA via `apps/api/src/ai` (Ollama). `apps/web` ne contient plus de viewer 360° (le viewer dupliqué et ses dépendances Three.js/R3F ont été retirés le 2026-07-03) : le CTA "visite virtuelle" des annonces (`apps/web/src/app/listings/[id]/page.tsx`) pointe désormais vers `apps/360/src/app/tour/[listingId]` (vue de consultation publique, lecture seule) via `NEXT_PUBLIC_TOUR360_URL`.

**IA : self-hosted via Ollama**, pas d'API Anthropic/OpenAI en production. `apps/api/src/ai/ai.service.ts` appelle un serveur Ollama local (`OLLAMA_URL`, `OLLAMA_MODEL` — défaut `qwen2:latest`). Le reliquat `apps/web/src/app/api/virtual-tour/chat/route.ts` (SDK Anthropic) a été supprimé le 2026-07-03 avec le viewer dupliqué.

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
- `apps/api/.env` — DATABASE_URL, JWT_SECRET, SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (storage uniquement, pas d'auth), OLLAMA_URL (défaut `http://localhost:11434`), OLLAMA_MODEL (défaut `qwen2:latest`)
- `apps/web/.env.local` — NEXT_PUBLIC_API_URL, NEXT_PUBLIC_MAPBOX_TOKEN, NEXT_PUBLIC_TOUR360_URL (défaut dev `http://localhost:3002` — base URL de `apps/360` pour le CTA "visite virtuelle") — **Mapbox est la cible confirmée** (correction du 2026-07-03) ; `LeafletMap.tsx`/`ListingsMap.tsx` (non trackés) sont à considérer comme à migrer/remplacer, pas comme le choix définitif
- `apps/360/.env.local` — NEXT_PUBLIC_API_URL (pointe vers apps/api port 3001)

**Auth réelle = JWT + bcrypt custom (register/login), pas Supabase Auth.** Supabase ne sert ici que pour Postgres/Storage.

**À compléter par Jonathan après création des projets Supabase.**

## Design System
- Accent: `#2C2B5E` (dark) / `#7B79D4` (dark mode)
- Gold: `#A07840` (light) / `#C4964E` (dark mode)
- Fonts: Playfair Display (display), Inter (sans), JetBrains Mono (mono)
- Tokens CSS dans `apps/web/src/app/globals.css`
- Dark mode via `data-theme="dark"` sur `<html>`

## Pages
`apps/web` (marketplace) :
- `/` — Home : hero parallax, NLP search, listings, PE teaser
- `/search` — Recherche avec filtres + carte
- `/listings/[id]` — Détail annonce
- `/pe` — Liste des deals PE (⚠️ pas encore de `/pe/[id]` détail)

Manquantes (voir `ROADMAP.md`) : `/agent` (dashboard agent), `/agent/new` (publication annonce), `/pe/[id]` (détail deal).

`apps/360` (ImmoVision360, port 3002) :
- `/` — landing
- `/editor/[listingId]` — éditeur de tour (hotspots, floor plan, suggestions IA) — usage interne/agent, pas public
- `/tour/[listingId]` — vue de consultation publique, lecture seule (cible du CTA "visite virtuelle" de `apps/web`)
- `/mobile` — vue mobile de la visite

## API Endpoints (NestJS port 3001)
- `POST /auth/register`, `POST /auth/login` — JWT + bcrypt custom (pas Supabase Auth)
- `GET /auth/me` — profil
- `GET /listings`, `GET /listings/:id`, `POST /listings/:id/save` — CRUD + favoris
- `GET /deals`, `GET /deals/:id`, `POST /deals` (admin) — deal flow PE
- `POST /investments`, `GET /investments/my`, `GET /investments/portfolio-summary` — investissements PE
- `GET /search?q=` — recherche full-text (substring, pas encore de vrai NLP parsing)
- `POST /tours`, CRUD Room/Hotspot/TourSession/AIMessage — backend d'ImmoVision360
- `POST /ai/chat`, `POST /ai/suggest-hotspots`, `POST /ai/suggest-floorplan` — Ollama (guide "ARIA", suggestions IA pour l'éditeur 360°)

Manquants (voir `ROADMAP.md`) : `GET /listings/saved`, `GET /listings/:id/similar`, `GET /agent/listings`, RBAC par rôle. (Rate limiting sur `/ai/chat` fait le 2026-07-03.)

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

## Documentation des features (obligatoire à chaque commit de fin de feature)
Quand une feature est terminée, avant de committer :
1. Créer/mettre à jour `docs/features/<slug>.md` (kebab-case, ex. `docs/features/hotspot-detail-panel.md`) avec :
   - **Contexte** — pourquoi cette feature, quel écart de spec/roadmap elle comble (référencer `ROADMAP.md` ou le doc de spec concerné)
   - **Ce qui a changé** — liste des fichiers touchés/créés, comportement avant/après
   - **Décisions techniques** — choix faits et pourquoi, alternatives écartées si pertinent
   - **Comment tester** — étapes manuelles ou commande de test
   - **Écarts avec les specs / limitations connues** — s'il y en a
   - **Suite** — ce qui reste à faire si la feature n'est pas 100% finie
2. Mettre à jour `ROADMAP.md` : cocher l'item concerné (✅), corriger son statut si le travail réel diffère de ce qui était prévu.
3. Le commit peut renvoyer vers `docs/features/<slug>.md` dans son message, mais le fichier de doc doit exister indépendamment du message de commit.

Objectif : que `ROADMAP.md` + `docs/features/` restent la source de vérité à jour sur l'état réel du produit, sans dérive comme celle constatée le 2026-07-03 (specs mentionnant Anthropic/Mapbox/Supabase Auth alors que le code utilise Ollama/Leaflet/JWT custom).
