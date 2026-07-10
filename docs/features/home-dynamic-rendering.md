# Home — rendu dynamique des listings/deals (fix régression mock)

## Contexte
Régression du fix précédent (SSR `localhost` → `INTERNAL_API_URL`). Les Server Components
`FeaturedListings` et `PETeaser` fetchent l'API avec `{ next: { revalidate: 60 } }`. Au build
Docker (`apps/web/Dockerfile`, `RUN npm run build`), l'API n'est pas joignable → le fetch échoue
→ Next pré-rend **statiquement** la home avec les données mock (`LISTINGS`/`DEALS`, ids `'1'`..`'6'`).
En self-hosted `output: standalone` (sans CDN / on-demand revalidation), l'ISR `revalidate: 60`
ne se déclenche jamais : la page reste figée sur ce rendu statique mock. Conséquence : clic sur
une annonce → `/listings/1` → 404 (les vrais ids sont des UUID).

## Ce qui a changé
- `apps/web/src/components/home/FeaturedListings.tsx` : `{ next: { revalidate: 60 } }` → `{ cache: 'no-store' }`.
- `apps/web/src/components/home/PETeaser.tsx` : idem.
- `apps/web/src/app/page.tsx` : ajout de `export const dynamic = 'force-dynamic';`.
Le fallback mock dans le `catch` est conservé (dégradation si l'API est injoignable au runtime).

## Décisions techniques
- `cache: 'no-store'` force un rendu dynamique par requête, sans cache statique/ISR possible.
- `dynamic = 'force-dynamic'` sur la route : ceinture + bretelles, garantit qu'aucun prerender
  statique n'a lieu au build même si le comportement du `catch` changeait.
- Alternative écartée : garder l'ISR et déclencher une on-demand revalidation — inadapté au
  setup standalone self-hosted sans infra de revalidation.

## Comment tester
1. `docker compose up -d --build web`
2. `curl -s http://localhost:3000/ | grep -o 'listings/[a-zA-Z0-9-]*' | sort -u` → UUID réels, plus aucun `listings/1`..`6`.
3. `docker compose restart web` puis re-curl immédiat → bon dès la 1ère requête (aucune fenêtre de staleness).
4. Deals de la home = titres réels de l'API (`/deals`), plus les mocks (`Résidence Émeraude`, `Hôtel Boutique`).

## Résultat vérifié (2026-07-09)
- Rebuild frais : listings = `11111111-...`, `77777777-...` (réels). Deals = titres API réels.
- Post-`restart` immédiat : identique dès la 1ère requête.

## Écarts / limitations
- Rendu dynamique = léger surcoût par requête (pas de cache statique). Acceptable pour une home
  pilotée par des données API fraîches. Si besoin de cache plus tard : envisager une stratégie
  time-based côté data layer plutôt que l'ISR de route.
