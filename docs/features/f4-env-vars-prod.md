# F4 — Variables d'environnement de production

## Contexte
Epic F4 (`IMPLEMENTATION_STRATEGY.md`) : établir la liste canonique des variables
d'environnement / secrets réellement utilisés par les 3 apps, corriger la dette
sécurité du fallback `JWT_SECRET`, et fournir des `.env.example` à jour par app.

## Fix sécurité 🔴 — `JWT_SECRET`
`ROADMAP.md` signalait un fallback `'fallback-secret'` (secret JWT par défaut si
la variable est absente → tokens forgeables en prod si mal configuré).

Corrigé dans les 3 points d'usage (remplacement de
`config.get('JWT_SECRET', 'fallback-secret')` par `config.getOrThrow('JWT_SECRET')`) :
- `apps/api/src/auth/auth.module.ts` (factory `JwtModule`)
- `apps/api/src/auth/strategies/jwt.strategy.ts` (`secretOrKey`)
- `apps/api/src/common/guards/user-throttler.guard.ts` (vérif token pour le tracker)

Effet : l'API **refuse de démarrer** (throw à l'instanciation des modules Auth au
boot) si `JWT_SECRET` est absent — plus aucun secret par défaut silencieux.
Vérifié : `getOrThrow` lève `Configuration key "JWT_SECRET" does not exist`.
Non-régression : build OK, 66/66 tests unitaires, e2e auth 15/15 (env fournit
`JWT_SECRET`).

## Inventaire des variables (grep `process.env` / `config.get*` + schema Prisma)

### apps/api (NestJS)
| Variable | Rôle | Obligatoire |
|----------|------|-------------|
| `DATABASE_URL` | Postgres (pooler, runtime) via Prisma | ✅ |
| `DIRECT_URL` | Postgres (connexion directe, migrations) | ✅ (migrations) |
| `JWT_SECRET` | Signature JWT — **throw au boot si absent** | ✅ |
| `SUPABASE_URL` | Storage Supabase | ✅ (storage) |
| `SUPABASE_SERVICE_ROLE_KEY` | Storage (service role) | ✅ (storage) |
| `SUPABASE_ANON_KEY` | Non utilisé côté API (réf. seule) | ⬜ |
| `OLLAMA_URL` | Serveur Ollama (défaut `http://localhost:11434`) | ⬜ (défaut) |
| `OLLAMA_MODEL` | Modèle Ollama (défaut `qwen2:latest`) | ⬜ (défaut) |
| `SENTRY_DSN` | Sentry (F3) — no-op si absent | ⬜ |
| `SENTRY_TRACES_SAMPLE_RATE` | Échantillonnage traces (F3) | ⬜ |
| `LOG_LEVEL` | Niveau de log Pino (F3) | ⬜ |
| `FRONTEND_URL` | CORS / liens (défaut `http://localhost:3000`) | ⬜ |
| `PORT` | Port d'écoute (défaut 3001) | ⬜ |
| `NODE_ENV` | Environnement | ⬜ |

### apps/web (Next.js)
| Variable | Rôle | Obligatoire |
|----------|------|-------------|
| `NEXT_PUBLIC_API_URL` | URL de l'API | ✅ |
| `NEXT_PUBLIC_MAPBOX_TOKEN` | Carte Mapbox | ✅ (carte) |
| `NEXT_PUBLIC_TOUR360_URL` | Base URL apps/360 (CTA visite virtuelle) | ✅ |
| `NEXT_PUBLIC_SENTRY_DSN` | Sentry front (F3) — no-op si absent | ⬜ |

### apps/360 (Next.js)
| Variable | Rôle | Obligatoire |
|----------|------|-------------|
| `NEXT_PUBLIC_API_URL` | URL de l'API (port 3001 en dev) | ✅ |

## Variables obsolètes — vérifié absent ✅
Aucune référence à `ANTHROPIC_API_KEY` ni `NEXTAUTH_SECRET` dans le code source
des 3 apps (grep). Cohérent avec l'archi réelle : IA self-hosted Ollama (pas
Anthropic), auth JWT custom (pas NextAuth/Supabase Auth).

## `.env.example` mis à jour / créés
- `apps/api/.env.example` — complété (DIRECT_URL, OLLAMA_*, SENTRY_*, LOG_LEVEL,
  commentaires ; note « obligatoire » sur JWT_SECRET).
- `apps/web/.env.local.example` — ajout `NEXT_PUBLIC_SENTRY_DSN`.
- `apps/360/.env.local.example` — **créé** (`NEXT_PUBLIC_API_URL`).

## Secrets à configurer en prod (par Jonathan)
- **Railway (apps/api)** : `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET` (fort,
  `openssl rand -base64 48`), `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
  `OLLAMA_URL`, `OLLAMA_MODEL`, `FRONTEND_URL`, `NODE_ENV=production`, +
  `SENTRY_DSN`/`SENTRY_TRACES_SAMPLE_RATE`/`LOG_LEVEL` (F3, optionnels).
- **Vercel (apps/web)** : `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_MAPBOX_TOKEN`,
  `NEXT_PUBLIC_TOUR360_URL`, `NEXT_PUBLIC_SENTRY_DSN` (opt).
- **Vercel (apps/360)** : `NEXT_PUBLIC_API_URL`.
- **GitHub Actions (deploy)** : voir `docs/features/f2-cicd-github-actions.md`.

## Limitations connues / suite
- `SUPABASE_ANON_KEY` conservé dans l'exemple mais non utilisé — à retirer si
  aucun usage client direct n'émerge.
- L'obligation de `JWT_SECRET` au boot est locale aux modules Auth ; une
  validation centralisée (schéma de config au démarrage) pourrait couvrir
  d'autres variables critiques d'un coup — amélioration future.
