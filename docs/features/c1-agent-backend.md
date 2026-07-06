# C1 — Backend agent (GET /agent/listings + upload photos) — 2026-07-05

## Contexte
Epic C, item C1 (`IMPLEMENTATION_STRATEGY.md`, `ROADMAP.md`). Deux manques :
- Aucun endpoint pour qu'un agent liste **ses** biens (dashboard agent C2 en dépend).
- `POST /listings` ne gérait pas l'upload de photos (`ROADMAP` « POST /listings (images) » ⚠️ Partiel) et son `create()` passait le DTO brut à Prisma (mapping cassé : `surface`, `agentId`, équipements n'existent pas tels quels sur le modèle `Listing`). Aucun `ownerId` n'était dérivé de l'utilisateur.

Dépend de F1 (StorageService, bucket `listings` public — déjà provisionné).

## Contrat API (pour l'agent frontend C2/C3)

### `GET /agent/listings` — AGENT (ou ADMIN)
Auth : `Bearer` requis. Rôle : `AGENT`/`ADMIN` (sinon 403). Renvoie **tous** les biens
dont `ownerId` = utilisateur connecté, **tous statuts** (DRAFT inclus — vue de gestion),
triés par `createdAt` desc.
```
200 → { "data": Listing[] }
401 (pas de token) · 403 (rôle non AGENT)
```

### `POST /listings/photos` — AGENT (ou ADMIN)
Auth : `Bearer`. `multipart/form-data`, champ répété **`files`** (max 20).
Types acceptés : `image/jpeg`, `image/png`, `image/webp`. Max 5 Mo/photo.
Upload vers le bucket **public** `listings` (`{userId}/{uuid}.{ext}`).
```
201 → { "urls": string[] }   // URLs publiques, à mettre dans images[] de POST /listings
401 · 403 · 400 (aucun fichier / type non-image / trop lourd)
```

### `POST /listings` — AGENT (ou ADMIN)
Auth : `Bearer`. JSON (`CreateListingDto`). `ownerId` est **toujours** dérivé du JWT
(l'`agentId` du body est ignoré — anti-spoofing). `images` = tableau d'URLs (typiquement
issues de `POST /listings/photos`).
```
201 → Listing (avec ownerId, surfaceM2, features, images)
401 · 403 (rôle non AGENT) · 400 (validation DTO)
```
Mapping DTO→modèle : `surface`→`surfaceM2` ; `priceM2` + `parking`/`cellar`/`balcony`/
`terrace`/`pool`/`elevator` → `features` (JSON) ; `dpe` validé enum `DpeRating` ;
`images` défaut `[]`. `status` respecte le body sinon défaut modèle (`DRAFT`).

## Ce qui a changé
- **`src/agent/`** (nouveau module) : `AgentController` (`@Controller('agent')`,
  `GET listings`, guards `JwtAuthGuard`+`RolesGuard`+`@Roles(AGENT, ADMIN)`) réutilisant
  `ListingsService`. `AgentModule` importe `ListingsModule`, enregistré dans `app.module`.
- **`ListingsService`** : `findByAgent(ownerId)`, `uploadPhotos(ownerId, files)` (bucket
  `listings`, validation type/taille, URLs publiques), `create(ownerId, dto)` réécrit avec
  mapping explicite (fin du cast `as unknown`).
- **`ListingsController`** : `POST /listings/photos` (FilesInterceptor), `POST /listings`
  reçoit `@CurrentUser()` + RBAC AGENT.
- **`CreateListingDto`** : `dpe` typé `DpeRating` (`@IsEnum`) au lieu de `string`.

## Décisions techniques
- **Upload découplé de la création** (`POST /listings/photos` séparé plutôt que POST
  /listings multipart) : le formulaire de publication multi-étapes (C3) uploade les photos
  au fur et à mesure et n'envoie que des URLs au submit final. Plus simple pour le front,
  garde `POST /listings` en JSON, réutilise le `StorageService` de F1 tel quel.
- **`ownerId` forcé depuis le JWT** : même invariant anti-spoofing que le reste du projet
  (userId dérivé du token, pas du body).
- **`GET /agent/listings` inclut les DRAFT** : c'est une vue de gestion (l'agent doit voir
  ses brouillons), contrairement au `GET /listings` public qui les exclut.
- **`AGENT` et `ADMIN` autorisés** sur les 3 endpoints (un admin peut gérer/poster).
- **Équipements dans `features` (JSON)** plutôt que colonnes dédiées : le modèle `Listing`
  a déjà un champ `features Json`, pas de colonnes `parking`/`balcony`/etc. — évite une
  migration et reste cohérent avec le schéma existant.

## Comment tester
```bash
cd apps/api
npm run test                                                   # unit (dont ListingsService C1)
npx jest --config ./test/jest-e2e.json agent-listings listings # e2e agent + non-régression listings
```
Manuel : avec un token AGENT, `POST /listings/photos` (multipart, `files`) → URLs ;
`POST /listings` avec ces URLs dans `images[]` → 201 ; `GET /agent/listings` → le bien créé
apparaît. Un token BUYER sur ces endpoints → 403.

## Écarts / limitations connues
- **Pas de suppression Storage** des photos quand un bien est supprimé (soft-delete) ou
  qu'une photo est retirée — orphelins possibles dans le bucket `listings` (à traiter plus
  tard, cf. limitation similaire côté KYC en F1).
- **`POST /listings` ne vérifie pas que les URLs `images` pointent bien vers le bucket**
  `listings` (un agent pourrait fournir une URL arbitraire) — acceptable au même titre que
  les autres champs fournis par l'agent ; à durcir si besoin.
- **Pas de pagination** sur `GET /agent/listings` (un agent a peu de biens) — à ajouter si
  volumétrie.
- L'ancien `create()` cassé (cast brut) est corrigé : tout appel programmatique doit passer
  `ownerId` désormais.

## Suite
- **C2** : dashboard agent `/agent` (front) consommant `GET /agent/listings`.
- **C3** : formulaire de publication `/agent/new` (front) utilisant `POST /listings/photos`
  puis `POST /listings`.
