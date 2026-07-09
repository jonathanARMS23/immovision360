# Docker-compose complet (web + api + 360 + Ollama)

## Contexte
Le projet disposait d'un `docker-compose.yml` partiel et de Dockerfiles pour `apps/api` et `apps/360`, mais pas d'une stack complète et fonctionnelle couvrant les trois applications plus l'IA self-hosted. Objectif : pouvoir lancer toute la plateforme ImmoVision (marketplace `web`, API NestJS, ImmoVision360, serveur Ollama) d'une seule commande `docker compose up`, avec des builds reproductibles.

Blocage principal identifié en amont : les Dockerfiles `apps/api` et `apps/web` utilisaient `RUN npm install` (au lieu de `npm ci`) parce que leurs `package-lock.json` étaient désynchronisés de leur `package.json` — un vrai `npm ci` échouait (`EUSAGE : ... can only install packages when your package.json and package-lock.json ... are in sync`). Cause : ajout de dépendances lors de sprints antérieurs sans re-lock (Pino côté api via commit `4d3471d` ; Sentry / testing-library / mapbox-gl / vitest / OpenTelemetry côté web).

Comble l'item « Docker-compose complet » de la section **Infrastructure** de `ROADMAP.md`.

## Ce qui a changé
Fichiers **modifiés** :
- `apps/api/package-lock.json` — régénéré et de nouveau en sync avec `package.json` (ajout des deps transitives Pino manquantes : `split2`, `colorette`, `dateformat`, `fast-copy`, `help-me`, `joycon`, `pump`, `secure-json-parse`, `strip-json-comments`, `end-of-stream`, `real-require`, etc.). lockfileVersion 3 conservée, `package.json` **non modifié**.
- `apps/web/package-lock.json` — régénéré et en sync (ajout de `@sentry/nextjs`, `@testing-library/*`, `mapbox-gl`, `@types/mapbox-gl`, `vitest`, `@vitejs/plugin-react`, `jsdom`, `@opentelemetry/api`, `estraverse`, etc.). lockfileVersion 3, `package.json` non modifié.
- `apps/api/Dockerfile` — `RUN npm install --ignore-scripts` → `RUN npm ci --ignore-scripts` ; commentaire de workaround supprimé, remplacé par une note expliquant que `--ignore-scripts` évite le postinstall Prisma (exécuté explicitement via `npx prisma generate` après le COPY du schéma).
- `apps/web/Dockerfile` — `RUN npm install` → `RUN npm ci` ; commentaire de workaround supprimé.
- `apps/360/Dockerfile` — reste sur `RUN npm install`, mais un commentaire explicatif a été ajouté (voir Décisions techniques).

Fichiers déjà en place lors des sessions précédentes (non modifiés cette session, listés pour contexte) : `docker-compose.yml` (5 services), `apps/web/Dockerfile` (création), `apps/web/.dockerignore`, `apps/web/next.config.ts` (`output: "standalone"`), `apps/api/src/main.ts` (CORS multi-origines via `FRONTEND_URL`), `.env.example` (racine), `docker/ollama-init.sh`.

`ROADMAP.md` — ligne ajoutée dans le tableau Infrastructure.

**Comportement avant → après :** avant, `npm ci` échouait dans un build Docker « propre » (les Dockerfiles contournaient via `npm install`, donc builds non reproductibles). Après, `apps/api` et `apps/web` se construisent avec `npm ci` depuis un lockfile fidèle → builds déterministes.

## Décisions techniques
- **Régénération des lockfiles en contexte isolé (pas `npm install` à la racine).** `apps/api` et `apps/web` possèdent chacun un `package-lock.json` **standalone tracké**, indépendant du lock racine du workspace npm (`workspaces: ["apps/*","packages/*"]`). C'est volontaire : chaque Dockerfile ne copie que le `package.json`/`package-lock.json` de son app et lance `npm ci` en autonomie. Or `npm install` lancé dans `apps/api/` remonterait au `package.json` racine (workspaces) et mettrait à jour le **lock racine**, pas le lock local. Pour préserver cette topologie, les locks ont été régénérés dans des copies isolées (`/tmp`, hors contexte workspace) via `npm install --package-lock-only`, puis recopiés — reproduisant exactement l'environnement standalone du build Docker. `package.json` non touché (aucun bump de version forcé).
- **Validation réelle vs `--dry-run`.** `npm ci --dry-run` renvoyait `exit 0` de façon trompeuse (il résout depuis le réseau et masque la désync). Le vrai `npm ci` (exécuté en dossier isolé) était le seul à révéler l'`EUSAGE`. La validation finale a donc été faite avec un vrai `npm ci` sur les lockfiles régénérés → succès.
- **`apps/360` reste sur `npm install` (choix assumé).** Contrairement à api/web, `apps/360` n'a **pas** de `package-lock.json` local tracké : c'est un vrai membre du workspace npm qui s'appuie sur le lock racine. Lui générer un lock standalone créerait une **troisième source de vérité** susceptible de dériver du lock racine — exactement le problème corrigé ici pour api/web, et une charge de re-lock manuel à chaque changement de dépendance de 360. Le gain de reproductibilité ne justifie pas ce risque pour une app dont le Dockerfile n'était pas dans le scope de ce sprint. Un commentaire explicite a été ajouté dans `apps/360/Dockerfile`. Si l'on veut plus tard un `npm ci` partout, la bonne approche serait de sortir les 3 apps du workspace ou d'aligner explicitement chaque lock standalone dans la CI, pas de bricoler un lock isolé pour la seule 360.
- **`--ignore-scripts` côté api** : évite d'exécuter le postinstall Prisma avant que `prisma/schema.prisma` ne soit copié ; `npx prisma generate` est lancé explicitement après `COPY . .`.

## Comment tester
Pré-requis : Docker Desktop démarré et `apps/api/.env` présent (contient `DATABASE_URL` Supabase, `JWT_SECRET`, clés Supabase Storage — non commité, fourni par Jonathan).

1. Vérifier que les lockfiles sont sains (contexte standalone identique au build Docker) :
   ```bash
   # dans une copie isolée hors workspace (sinon npm remonte au lock racine)
   tmp=$(mktemp -d) && cp apps/api/package.json apps/api/package-lock.json "$tmp"/ \
     && (cd "$tmp" && npm ci --ignore-scripts) && echo "API lock OK"
   tmp=$(mktemp -d) && cp apps/web/package.json apps/web/package-lock.json "$tmp"/ \
     && (cd "$tmp" && npm ci) && echo "WEB lock OK"
   ```
2. Build + up :
   ```bash
   docker compose build          # api + web + tour360 (Ollama = image pull)
   docker compose up -d           # démarre tout ; ollama-init pull/skip les modèles
   docker compose ps              # web(3000) & ollama healthy, api(3001) & tour360(3002) Up
   ```
3. Vérifier les endpoints :
   ```bash
   curl -o /dev/null -w "%{http_code}\n" http://localhost:3000/            # web  → 200
   curl -o /dev/null -w "%{http_code}\n" http://localhost:3001/listings    # api  → 200
   curl -o /dev/null -w "%{http_code}\n" http://localhost:3002/            # 360  → 200
   # CORS multi-origines (web + 360)
   curl -s -D - -o /dev/null -H "Origin: http://localhost:3002" http://localhost:3001/listings | grep -i access-control-allow-origin
   ```
4. Modèles Ollama : `docker compose logs ollama-init` → « already present, skipping » (si le volume `immovision-ollama-models` est déjà peuplé) ou « Pulling … done » sinon ; puis « All models ready ».

### Résultat de la vérification (2026-07-09)
- `docker compose build api web tour360` → **exit 0**, 3 images (`immovision-api` 946 MB, `immovision-web` 315 MB, `immovision-tour360` 336 MB).
- `docker compose up -d ollama api web tour360` → tous démarrés, `ollama` **healthy**, `web` **healthy**.
- HTTP : `web` = **200**, `tour360` = **200**, `api` `/` = 404 (normal, pas de route racine NestJS), `api` `/listings` = **200** (données réelles depuis Supabase, ~2,7 s au premier appel), `api` `/search?q=paris` = **200**.
- CORS : préflight `OPTIONS /listings` = **204** ; header `Access-Control-Allow-Origin: http://localhost:3002` renvoyé pour l'origine 360 → liste multi-origines opérationnelle.
- Logs api : « Nest application successfully started », toutes les routes mappées, DB atteinte, `Sentry: disabled (no SENTRY_DSN)`.
- `ollama-init` : exit 0, les 3 modèles (`qwen2:latest` 4,4 GB, `llama3:latest` 4,7 GB, `deepseek-r1:7b` 4,7 GB) déjà présents dans le volume → **skip** correct, « All models ready » → logique skip-if-present validée.

## Écarts avec les specs / limitations connues
- **Pas de service PostgreSQL dans le compose** : l'`api` consomme la base **Supabase distante** (`aws-0-eu-west-1.pooler.supabase.com`) via `DATABASE_URL`. La stack n'est donc pas 100 % hermétique — elle exige `apps/api/.env` valide et une connectivité Internet. C'est cohérent avec l'architecture du projet (Postgres = Supabase managé), mais un `postgres` local optionnel pourrait être ajouté plus tard pour un dev offline.
- **Variables `NEXT_PUBLIC_*` inlinées au build** de `web`/`360` (Next.js) : changer `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_MAPBOX_TOKEN`, etc. exige un **rebuild** de l'image, pas seulement un redémarrage. Les valeurs par défaut (`pk.placeholder` pour Mapbox) permettent un build sans secret ; passer un vrai token via un `.env` racine (interpolation `${…}` dans `docker-compose.yml`).
- **Dockerfiles `api` et `360` : pas de `USER` non-root ni `HEALTHCHECK`** (seul `web` en a). Hors scope de ce sprint (Dockerfiles préexistants, non touchés au-delà de la ligne `npm`), mais à durcir pour la prod : ajouter `USER node` + healthcheck sur `api` (ex. `/` ou un `/health`) et `360`.
- **`apps/360` sur `npm install`** (non reproductible strict) — voir Décisions techniques ; assumé.
- Le `package-lock.json` **racine** apparaît `M` dans le working tree, mais c'est un changement d'une session antérieure (ajout `dompurify` pour `apps/360`), **non lié** à ce sprint.

## Suite
- (Optionnel) Ajouter un service `postgres` local au compose pour un dev entièrement offline, avec `DATABASE_URL` basculable.
- (Prod) Durcir `apps/api/Dockerfile` et `apps/360/Dockerfile` : `USER` non-root + `HEALTHCHECK` obligatoires, comme `apps/web`.
- (Prod) Optimiser l'image `api` (946 MB) : stage runner avec `npm ci --omit=dev` au lieu de copier tout `node_modules` (devDeps incluses) depuis le builder.
- Aucun commit effectué : changements laissés dans le working tree pour validation et commit par Jonathan.
</content>
</invoke>
