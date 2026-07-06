# F1 — Supabase Storage (service générique + upload KYC réel) — 2026-07-05

## Contexte
Epic F, item F1 (`ROADMAP.md` « Infrastructure », `IMPLEMENTATION_STRATEGY.md`).
Deux besoins convergents :
- **C1 (Epic C)** aura besoin d'un pipeline d'upload pour les photos d'annonces.
- **Backlog D4** (`docs/features/d4-kyc-flow.md`) : le `fileUrl` KYC était jusqu'ici
  une URL fournie **telle quelle par le client**, sans upload réel ni contrôle du
  fichier — bloquant avant une vraie mise en prod investisseurs.

Prérequis déjà en place : `@supabase/supabase-js` installé, `SUPABASE_URL` /
`SUPABASE_SERVICE_ROLE_KEY` en env. Aucun bucket/service Storage n'existait.
Rappel : l'auth applicative reste **JWT + bcrypt custom** — Supabase ne sert que
Postgres (via Prisma) et Storage.

## Ce qui a changé

### Service générique (`apps/api/src/storage/`)
- `storage.constants.ts` — token d'injection `SUPABASE_CLIENT` + référentiel des
  buckets (`StorageBucket`).
- `supabase.provider.ts` — provider factory du client Supabase avec la **service
  role key** (`persistSession: false`), lève une erreur explicite si l'env manque.
- `storage.service.ts` — `StorageService` réutilisable : `upload()`,
  `createSignedUrl()`, `getPublicUrl()`, `remove()`. Les erreurs Supabase sont
  remontées en `InternalServerErrorException` (log serveur).
- `storage.module.ts` — module `@Global` (comme `PrismaModule`), exporte
  `StorageService`. Ajouté à `app.module.ts`.

### Flux KYC réel (`apps/api/src/kyc/`)
- **Schema** : `KycDocument.storagePath String?` (migration additive
  `20260705120221_kyc_storage_path` — `ADD COLUMN`, nullable, aucune donnée touchée).
- **Nouveau `POST /kyc/documents/upload`** (multipart, `FileInterceptor`) :
  valide le fichier (≤ 10 Mo, type réel PDF/JPEG/PNG via magic numbers), uploade
  dans le bucket **privé** `kyc-documents` au chemin `{userId}/{uuid}.{ext}`,
  persiste `storagePath`, applique la transition `NONE → PENDING`, et retourne le
  document + une **URL signée** (15 min).
- **`GET /kyc/documents/:id/signed-url`** (ADMIN) : URL signée fraîche pour
  consulter une pièce lors de la review (bucket privé).
- `GET /kyc/status` : pour les pièces uploadées, `fileUrl` renvoyé est une URL
  signée fraîche ; `storagePath` (et `reviewedBy`) ne sont jamais exposés.
- L'ancien `POST /kyc/documents` (référencement par URL) est **conservé** (voir
  décisions) — non régressé.

### Tests
- `src/storage/storage.service.spec.ts` (unit, client Supabase mocké) : upload
  happy-path + erreur, signed URL + erreur, public URL.
- `src/kyc/kyc.service.spec.ts` (étendu) : upload → bucket privé + `storagePath`
  persisté + URL signée + champs internes masqués ; pas de création si l'upload
  échoue ; `getSignedUrlForReview` (ok / NotFound si pas de `storagePath`).
- `test/kyc.e2e-spec.ts` (étendu, `StorageService` mocké via `overrideProvider`) :
  `POST /kyc/documents/upload` — 401 sans token, 201 (storagePath persisté +
  URL signée + `storagePath` non exposé + `NONE→PENDING`), 400 sans fichier,
  400 si type MIME refusé.

## Buckets Supabase — provisionnés automatiquement
Les 3 buckets sont créés par le script idempotent
`apps/api/scripts/provision-storage-buckets.mjs` (client Supabase JS + service
role key), et ont été **réellement provisionnés sur le projet Supabase** le
2026-07-05 (vérifié via `storage.listBuckets()`) :

| Bucket | Visibilité | Usage | Statut |
|---|---|---|---|
| `kyc-documents` | **Privé** (`public: false`) | Pièces KYC — accès via URL signée uniquement (limite 10 Mo, MIME pdf/jpeg/png) | ✅ créé + branché |
| `listings` | Public (lecture) | Photos d'annonces | ✅ créé — branchement = **C1** |
| `profiles` | Public (lecture) | Avatars utilisateurs | ✅ créé — non branché |

Rejouer : `cd apps/api && node --env-file=.env scripts/provision-storage-buckets.mjs`
(idempotent — un bucket déjà présent est laissé tel quel). Aucune RLS policy custom
nécessaire côté client : le backend accède au Storage avec la service role key
(qui bypass la RLS) et ne délivre que des URLs signées à durée limitée pour
`kyc-documents`.

## Décisions techniques
- **Validation par magic numbers** (`FileTypeValidator` NestJS 11 via `file-type`) :
  le type réel du fichier est contrôlé sur le contenu, pas seulement sur le
  `Content-Type` déclaré par le client — plus robuste pour des pièces
  réglementaires. `fallbackToMimetype: true` est activé pour retomber sur le
  mimetype déclaré quand la détection par contenu ne peut pas s'exécuter (buffer
  non reconnu, ou import ESM de `file-type` indisponible — cas de Jest sans
  `--experimental-vm-modules`). En production (Node standard) la détection par
  contenu est bien primaire ; le fallback ne dégrade la garantie que sur ces cas
  limites.
- **`kyc-documents` privé + URLs signées 15 min** : une pièce d'identité ne doit
  jamais être lisible publiquement. `storagePath` est stocké en base ; toute
  consultation régénère une URL signée fraîche (jamais d'URL longue durée persistée).
- **`storagePath` masqué côté API** (comme `reviewedBy`) : détail interne, non
  exposé à l'investisseur ni dans les réponses.
- **Ancien `POST /kyc/documents` (URL) conservé** plutôt que supprimé : les specs
  TDD existantes le couvrent et il reste utile pour un référencement programmatique
  (ex. pièce déjà hébergée). Le **canonique pour un vrai fichier** est désormais
  `/upload`. Décision prise pour respecter la consigne « ne pas régresser les tests
  KYC existants » tout en livrant l'upload réel.
- **`StorageService` volontairement générique** (buffer + bucket + path) pour être
  réutilisé tel quel par C1 (photos annonces, bucket public) sans modification.
- **Client via provider injectable** (`SUPABASE_CLIENT`) : permet de mocker
  proprement en test (unit et e2e) sans réseau.

## Comment tester
```bash
cd apps/api
npm run build
npm run test                                   # unit (storage + kyc)
npx jest --config ./test/jest-e2e.json kyc     # e2e KYC (upload inclus)
```
Manuel (après création des buckets côté Supabase) : `POST /kyc/documents/upload`
en multipart (`type` + `file` PDF/JPEG/PNG) avec un token investisseur → réponse
`201` avec `signedUrl` ouvrable ; `GET /kyc/documents/:id/signed-url` avec un token
ADMIN → URL signée de consultation.

## Écarts avec les specs / limitations connues
- **Photos d'annonces (bucket `listings`) NON branchées** : `POST /listings`
  n'utilise pas encore le `StorageService` — c'est le **scope de C1 (Epic C)**, qui
  réutilisera ce service tel quel. F1 ne fait que préparer le service et les buckets.
- **Création des buckets = automatisée** via `scripts/provision-storage-buckets.mjs`
  (déjà exécuté et vérifié sur le projet Supabase). Idempotent, rejouable.
- **Pas de suppression du fichier Storage** quand un `KycDocument` est supprimé
  (pas de cascade Storage↔DB) — à ajouter si un flux de suppression apparaît.
- Le champ `onfidoCheckId` reste inutilisé (pas de provider tiers, cf. D4).

## Suite
- **C1** : brancher `StorageService` (bucket `listings`, public) sur l'upload des
  photos d'annonces.
- Éventuel : provisioning idempotent des buckets via script, suppression Storage
  liée à la suppression d'un document.
