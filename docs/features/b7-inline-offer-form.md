# B7 — Formulaire d'offre inline

## Contexte
Epic **B7** (`IMPLEMENTATION_STRATEGY.md`), issu du mockup Claude Design. Sur la
sidebar de la fiche annonce (`/listings/[id]`), le bouton d'action « Faire une
offre » doit **déplier un champ montant inline** (pas de modale séparée),
pré-rempli à **96 % du prix affiché**, et soumettre l'offre au backend.

La consigne mentionnait une soumission « vers `TransactionModule` ». **Ce module
n'existe pas** (voir décisions techniques ci-dessous).

## Ce qui a changé

### Backend (`apps/api`)
- **`prisma/schema.prisma`** — ajout d'un champ `offerAmount Decimal? @db.Decimal(15,2)`
  au modèle `ContactRequest`. Null pour un simple contact, renseigné pour une offre.
- **`prisma/migrations/20260705120000_contact_request_offer_amount/`** — migration
  SQL correspondante (appliquée en base via `prisma migrate deploy`).
- **`src/listings/dto/create-offer.dto.ts`** — nouveau DTO `CreateOfferDto`
  (`offerAmount` > 0, `name`, `email` valide, `phone?`, `message?`), validé par
  `class-validator`.
- **`src/listings/listings.service.ts`** — méthode `createOffer(listingId, dto, userId?)` :
  vérifie l'existence du bien (`NotFoundException` sinon), génère un message
  lisible par défaut si l'acheteur n'en fournit pas, persiste un `ContactRequest`
  avec `offerAmount`.
- **`src/listings/listings.controller.ts`** — endpoint public `POST /listings/:id/offer`.

### Frontend (`apps/web`)
- **`src/lib/api.ts`** — `listingsApi.makeOffer(listingId, payload)` + type `OfferPayload`.
- **`src/components/listings/InlineOfferForm.tsx`** — **composant dédié** (pas de
  logique inline dans `page.tsx`). Au repos : bouton « Faire une offre ». Au clic :
  dépliage inline avec champ montant (pré-rempli 96 %), nom, email, téléphone
  (optionnel), validation en direct, bouton d'envoi désactivé tant que le
  formulaire est invalide, états `submitting` / `success` / `error`.
- **`src/app/listings/[id]/page.tsx`** — intégration dans la sidebar, **au-dessus**
  de « Contacter l'agent », **uniquement pour les biens en Vente**
  (`listing.type === 'Vente'`).

**Avant/après :** avant, la sidebar n'exposait qu'« Contacter l'agent » et
« Visite virtuelle ». Après, un dépliage inline permet de soumettre une offre
chiffrée sans quitter la page ni ouvrir de modale.

## Décisions techniques

- **Pas de `TransactionModule` / table `Offer` / `Transaction` dans le schema.**
  Exploration faite (`apps/api/src`, `schema.prisma`) : le seul mécanisme de lead
  existant est `ContactRequest` (schema `marketplace`, enum `LeadStatus`
  NEW/CONTACTED/CONVERTED/CLOSED), sans champ montant. Conformément à la consigne
  (« réutilise plutôt que dupliquer »), l'offre est modélisée comme un
  `ContactRequest` enrichi d'un `offerAmount` optionnel, plutôt que d'introduire
  une nouvelle table transactionnelle non justifiée à ce stade (pas de workflow
  d'acceptation/contre-offre/signature spécifié).
- **Endpoint public** (pas de `JwtAuthGuard`) : cohérent avec `ContactRequest.userId`
  nullable et avec un formulaire de contact classique de marketplace — une offre
  peut être déposée sans compte. `createOffer` accepte un `userId?` optionnel pour
  rattacher l'auteur si un mécanisme d'auth optionnelle est ajouté plus tard.
- **Montant en `Prisma.Decimal(15,2)`** : cohérent avec `Listing.price`, évite les
  imprécisions flottantes sur des montants immobiliers.
- **Vente uniquement** côté UI : faire une offre chiffrée sur une location n'a pas
  de sens métier ; le CTA reste donc réservé aux biens `Vente`.
- **Ratio par défaut** exporté (`DEFAULT_OFFER_RATIO = 0.96`) pour être testable et
  ajustable en un point unique.
- **State contrôlé (useState)** plutôt que React Hook Form + Zod : ni `react-hook-form`
  ni `zod` ne sont installés dans `apps/web`, et le formulaire (4 champs) ne
  justifie pas l'ajout d'une dépendance. Validation légère inline (email regex,
  montant > 0, nom requis).

## Comment tester

### Automatique
```bash
# Backend — unit
cd apps/api && npm run test -- listings.service.spec
# Backend — e2e (nécessite DATABASE_URL ; migration appliquée au préalable)
cd apps/api && npx prisma migrate deploy && npm run test:e2e -- listings-offer
# Frontend — Vitest + RTL
cd apps/web && npx vitest run src/components/listings/__tests__/InlineOfferForm.test.tsx
```
Résultats obtenus : unit 4/4, e2e 5/5, front 6/6. Suites globales non régressées
(web 53/53, api unit 9/9).

### Manuel
1. `cd apps/api && npm run start:dev` puis `cd apps/web && npm run dev`.
2. Ouvrir une annonce en Vente (`/listings/[id]`).
3. Cliquer « Faire une offre » → le formulaire se déplie, montant pré-rempli à
   96 % du prix.
4. Remplir nom + email, envoyer → message de succès. Vérifier en base
   (`prisma studio` → `contact_requests`) la ligne avec `offerAmount` renseigné.

## Écarts avec les specs / limitations connues
- **Pas d'authentification requise** : les offres anonymes sont acceptées
  (userId null). Si l'on veut forcer un compte, ajouter un guard optionnel et
  passer `user.id` à `createOffer`.
- **Pas de workflow post-offre** (acceptation / contre-offre / notification agent /
  statut dédié). L'offre atterrit dans la boîte de leads (`ContactRequest`, statut
  `NEW`). Un vrai `LeadStatus.OFFER` ou une table dédiée pourra être introduit si
  un flux transactionnel complet est spécifié plus tard.
- **Pas de contrôle métier sur le montant** (ex. offre trop basse) au-delà de
  `> 0` : volontairement non sur-ingénieré.

## Suite
- Épics voisins touchant le même `page.tsx` (B5 analyse marché, B6 widget
  estimation, B8 card agent) : l'ajout B7 est isolé dans `InlineOfferForm.tsx`
  pour limiter les conflits.
- Côté agent (C1/C2), exposer les offres reçues (`offerAmount != null`) dans le
  dashboard agent serait la suite naturelle.
