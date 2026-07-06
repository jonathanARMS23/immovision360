# C2 — Dashboard agent `/agent`

## Contexte
Item #11 de `ROADMAP.md` / Épic C2 de `IMPLEMENTATION_STRATEGY.md`. Page réservée aux agents
certifiés (DesignSpecs §5) : liste de leurs annonces (tous statuts), KPIs, et CTA de publication.
Débloqué par C1 (backend agent) livré juste avant. Contrat API C1 :
- `GET /agent/listings` (Bearer, rôle `AGENT|ADMIN`) → `{ data: Listing[] }` (tous statuts, DRAFT
  inclus, triés `createdAt` desc) — implémenté par `ListingsService.findByAgent` (lignes Prisma
  brutes).
- `POST /listings/photos` (multipart `files`, ≤20, jpeg/png/webp ≤5 Mo) → `{ urls: string[] }`.
- `POST /listings` (JSON, `ownerId` dérivé du JWT) → crée l'annonce.

## Ce qui a changé
- **`apps/web/src/lib/api.ts`** — nouveau bloc `agentApi` + types :
  - `AgentListingStatus` (`DRAFT|ACTIVE|UNDER_OFFER|SOLD|RENTED`), `AgentListing` (vue de gestion,
    distincte de `Listing` public), `CreateListingInput` (miroir de `CreateListingDto`, pour C3).
  - `adaptAgentListing` (Decimal `price` → number, `type` SALE/RENT → Vente/Location, `viewCount`,
    `status`, `createdAt`).
  - `agentApi.getMyListings()` / `uploadPhotos(files)` (FormData multipart) / `createListing(input)`.
- **`apps/web/src/app/agent/page.tsx`** (nouveau) — page cliente :
  - **Guard de rôle** : lit le token `iv_token` puis le `user` du store (hydraté par `AuthProvider`
    via `/auth/me`). Pas de token → `router.replace('/')`. `user` non encore hydraté → état
    « Vérification… ». Rôle ∉ `{AGENT, ADMIN}` → redirect `/`. `AGENT`/`ADMIN` → accès + chargement.
  - **KPIs** (données réelles uniquement) : Annonces actives (`status ACTIVE`), Brouillons
    (`DRAFT`), Vues cumulées (somme des `viewCount`).
  - **Table** branchée sur `GET /agent/listings` : miniature, titre+ville, type, prix, badge de
    statut (DRAFT inclus), vues, date de publication. Skeletons pendant le chargement, `EmptyState`
    si aucune annonce.
  - **CTA « Publier une annonce »** → `Link` vers `/agent/new` (page C3, à venir — le lien est sûr).
  - Design system (tokens, dark mode), aucun `any`.
- **`apps/web/src/app/agent/__tests__/page.test.tsx`** (nouveau) — 9 tests Vitest+RTL.

## Décisions techniques
- **Type `AgentListing` dédié** plutôt que réutiliser `Listing` + `adaptListing` : la vue de gestion
  a besoin de `status`/`viewCount` réels et n'a pas d'`owner`/`aiScore` ; un adapter séparé évite les
  casts et reste typé strict.
- **Guard côté client basé sur le store `user`** (pattern déjà utilisé, ex. `favorites/page.tsx`),
  avec gate token pour ne pas rediriger un agent pendant l'hydratation `/auth/me`. La sécurité réelle
  reste côté serveur (`@Roles(AGENT, ADMIN)` sur l'endpoint) ; le guard front n'est qu'UX.
- **ADMIN autorisé en plus d'AGENT** : cohérent avec l'endpoint (`@Roles(AGENT, ADMIN)`), ADMIN étant
  un superset.
- **Aucune donnée factice** (règle D1/B8) : les métriques sans backing sont **omises**, pas inventées.

## Branché vs. manquant (données)
| Métrique | État | Détail |
|---|---|---|
| Annonces actives / brouillons | ✅ Branché | Dérivé de `status` des annonces (`GET /agent/listings`). |
| Vues cumulées | ✅ Branché | Somme de `Listing.viewCount` (champ réel en base, renvoyé par l'endpoint). |
| Leads reçus | ✅ Branché (#21, 2026-07-06) | `GET /agent/leads` agrège les `ContactRequest` des annonces de l'agent (`groupBy`). KPI = `stats.total`. Voir `docs/features/agent-leads.md`. |
| Taux de réponse | ✅ Branché (#21, 2026-07-06) | `stats.responseRatePct` = part des leads non-NEW / total. |
| Vues par annonce (série temporelle) | ⚪️ Non requis | `ListingView` existe mais non exposé ; seul le cumul `viewCount` est utilisé. |

**KPIs leads débloqués (#21)** : `GET /agent/leads` fournit `stats` (total, par statut,
par source, taux de réponse) + la liste paginée des leads. Le dashboard affiche les 2 KPIs
et une table des leads (EmptyState si aucun).

## Comment tester
- Automatique : `cd apps/web && npm run test` (suite complète — 77 tests ; 9 pour `/agent`).
- Manuel :
  1. Se connecter avec un compte `role = AGENT` (ou `ADMIN`), aller sur `/agent`.
  2. Vérifier KPIs (actives/brouillons/vues) et la table (DRAFT avec badge « Brouillon »).
  3. Cliquer « Publier une annonce » → navigue vers `/agent/new` (404 tant que C3 n'est pas livrée).
  4. Se connecter en `BUYER` / non connecté → redirection vers `/`.

## Écarts avec les specs / limitations connues
- « Stats de vues » de la spec = cumul `viewCount` (pas de graphe temporel).
- « Leads reçus » / taux de réponse : ✅ affichés depuis #21 (`GET /agent/leads`).
- Guard front informatif seulement ; l'autorisation fait foi côté serveur.

## Suite
- C3 : `/agent/new` (assistant de publication multi-étapes) consommera `agentApi.uploadPhotos` +
  `agentApi.createListing` déjà posés ici.
- ✅ Backend leads agent livré (#21) : les 2 KPIs et la table des leads sont branchés.
