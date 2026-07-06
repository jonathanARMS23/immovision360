# B8 — Card agent enrichie

## Contexte
Epic **B8** (`IMPLEMENTATION_STRATEGY.md`), issu du mockup Claude Design. La
sidebar de la fiche annonce (`/listings/[id]`) affichait un bloc agent
**hardcodé** (« Marie Aubert — Agent certifié ImmoVision »). B8 le remplace par
une **card agent enrichie** alimentée par de vraies données : badge « vérifié »,
note moyenne, nombre de ventes, délai de réponse moyen.

## Ce qui a changé

### Backend (`apps/api`)
- **`prisma/schema.prisma`** — 2 champs ajoutés au modèle `AgentProfile` existant :
  - `salesCount Int @default(0)` — nombre de ventes réalisées (distinct de
    `listingCount`, qui compte les biens publiés).
  - `avgResponseMinutes Int?` — délai de réponse moyen en minutes. `null` = pas
    encore de donnée (jamais affiché comme une valeur factice).
- **`prisma/migrations/20260705130000_agent_profile_sales_response/`** — migration
  additive (appliquée en base via `prisma migrate deploy`).
- **`src/listings/listings.service.ts`** — `findOne(id)` inclut désormais
  `owner` (id, fullName, avatarUrl, isVerified) + son `agentProfile` (agencyName,
  rating, reviewCount, salesCount, avgResponseMinutes, isVerifiedPro), via un
  `select` restreint aux champs publics (pas de `passwordHash`, `email`, etc.).
- **`prisma/seed.ts`** — `salesCount` + `avgResponseMinutes` renseignés pour les
  2 agents de démo (données cohérentes en dev).

### Frontend (`apps/web`)
- **`src/types/index.ts`** — nouveau type `AgentInfo` + champ optionnel `agent?`
  sur `Listing`.
- **`src/lib/api.ts`** — `adaptAgent(owner)` mappe `owner`+`agentProfile` de l'API
  vers `AgentInfo` ; branché dans `adaptListing`. Aucune valeur factice : `rating`
  et `avgResponseMinutes` restent `undefined` si `null` côté API.
- **`src/components/listings/AgentCard.tsx`** — **composant dédié** rendant
  l'identité de l'agent + une grille de métriques conditionnelles. Exporte aussi
  les helpers `initials()` et `formatResponseTime()`.
- **`src/app/listings/[id]/page.tsx`** — le bloc agent hardcodé est remplacé par
  `<AgentCard agent={listing.agent} />`.

**Avant/après :** avant, nom + agence fictifs en dur. Après, données réelles de
l'agent propriétaire du bien, avec dégradation propre si une métrique manque.

## Décisions techniques

- **Réutilisation de `AgentProfile` plutôt que colonnes sur `User`.** Le modèle
  `AgentProfile` (schema `public`, relation 1-1 avec `User`) existait déjà avec
  `rating? Decimal`, `reviewCount`, `listingCount`, `isVerifiedPro`. C'est
  l'emplacement naturel des métriques agent ; ajouter ces champs sur `User`
  (partagé par tous les rôles : BUYER, PE_INVESTOR…) aurait pollué le modèle.
  Seuls **2 champs réellement manquants** ont été ajoutés.
- **`salesCount` ≠ `listingCount`.** La consigne demande le « nombre de ventes » ;
  `listingCount` compte les biens publiés (≠ vendus). Nouveau champ dédié plutôt
  que réinterpréter un champ existant.
- **Enrichissement de `findOne` plutôt qu'endpoint séparé.** La fiche annonce
  charge déjà le détail via `GET /listings/:id` ; y inclure l'agent évite un
  aller-retour réseau supplémentaire. `select` restreint pour ne pas fuiter de
  données sensibles de l'owner.
- **Aucune fausse donnée (règle projet, cf. D1).** Côté UI :
  - note + étoile **masquées** si `rating == null` (« pas encore de note ») ;
  - ventes **masquées** si `salesCount === 0` ;
  - délai de réponse **masqué** si `avgResponseMinutes == null` ;
  - si aucun agent (ex. liste paginée sans relation, ou fallback dev), fallback
    générique « Agent ImmoVision / Agent certifié ImmoVision » sans métrique.
- **Composant autonome** (`AgentCard.tsx`) pour limiter les conflits sur
  `page.tsx`, fichier partagé avec B5/B6/B7.
- **Pas de `any`** : `adaptAgent` type ses accès via `Record<string, unknown>`.

## Comment tester

### Automatique
```bash
# Backend e2e (nécessite DATABASE_URL ; migration appliquée au préalable)
cd apps/api && npx prisma migrate deploy && npm run test:e2e -- listings-agent
# Frontend Vitest + RTL
cd apps/web && npx vitest run src/components/listings/__tests__/AgentCard.test.tsx
```
Résultats : e2e 2/2, front 9/9. Non-régression : web 68/68 + `tsc` clean, api
unit 4/4 (`listings.service.spec`), e2e `listings-similar`/`listings-offer` OK.

### Manuel
1. `cd apps/api && npx prisma db seed` (données agent), `npm run start:dev`.
2. `cd apps/web && npm run dev`, ouvrir une annonce.
3. Sidebar : la card agent affiche nom + agence, badge vérifié, note (★ 4,9 · 87
   avis), ventes, délai de réponse.
4. Pour vérifier la dégradation : mettre `rating`/`avgResponseMinutes` à `null`
   ou `salesCount` à 0 (via `prisma studio`) → les métriques concernées
   disparaissent sans casser la mise en page.

## Écarts avec les specs / limitations connues
- **`salesCount` / `avgResponseMinutes` ne sont pas encore calculés
  automatiquement** : alimentés par le seed / saisie. Un calcul dérivé (ventes =
  listings passés en `SOLD` ; délai = moyenne réelle des réponses aux
  `ContactRequest`) serait la suite naturelle côté C1 (backend agent).
- **`reviewCount` sans détail des avis** : pas de liste d'avis affichée (hors
  scope B8).
- Le bouton « Contacter l'agent » de la sidebar reste non fonctionnel (hors
  périmètre B8).

## Suite
- C1/C2 (backend + dashboard agent) : dériver `salesCount` et
  `avgResponseMinutes` de données réelles plutôt que du seed.
- Réutiliser `AgentCard` sur d'éventuelles pages profil agent publiques.
