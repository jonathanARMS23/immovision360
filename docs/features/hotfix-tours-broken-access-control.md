# Hotfix — Broken Access Control sur les mutations de tours (OWASP A01) — 2026-07-03

## Contexte
Trouvé lors de la revue de l'Epic A1 : `apps/api/src/tours/tours.controller.ts` n'avait aucun guard d'authentification sur ses mutations. N'importe quel visiteur anonyme pouvait créer, modifier ou supprimer les hotspots de n'importe quel tour ImmoVision360.

## Ce qui a changé
- `apps/api/src/tours/tours.controller.ts` — `@UseGuards(JwtAuthGuard)` ajouté sur `createHotspot`, `updateHotspot`, `deleteHotspot`. `createSession` reste public (sert au tracking de sessions de visiteurs anonymes, aucun frontend actuel ne l'appelle). Les `GET` (dont l'endpoint public créé pour A1) restent inchangés.
- `apps/api/src/auth/auth.service.ts` — remplacement d'un spread `{ ...safeUser }` par une whitelist explicite de champs (`id, email, fullName, role`), détecté et corrigé au passage par la revue (réduit le risque de fuite de champs sensibles ajoutés au modèle plus tard).
- `apps/360/src/app/editor/[listingId]/page.tsx` — envoie désormais un header `Authorization: Bearer <token>` (lu depuis `localStorage['iv_token']`, même convention qu'`apps/web`) sur les 3 mutations concernées, avec garde explicite (bannière "Authentification requise") si le token est absent ou si l'API renvoie 401/403 — corrige au passage un bug de mise à jour optimiste qui appliquait la mutation localement même en cas d'échec.
- Nouveau test : `apps/api/test/jwt-auth-hotfix.e2e-spec.ts`.

## Décisions techniques
- **Token en `localStorage`, jamais en variable `NEXT_PUBLIC_*`** : une variable `NEXT_PUBLIC_` finit dans le bundle JS public — y mettre un token y exposerait un secret à quiconque inspecte le code source.
- **`createSession` laissé public** : ce n'est pas un oubli — il sert à tracer des visites anonymes (`visitorToken`), l'authentifier serait un contresens métier.
- **Pas de système de login créé dans `apps/360`** : hors scope d'un hotfix. La limite est assumée et documentée plutôt que contournée par un token en dur ou une variable d'env.

## Comment tester
```bash
cd apps/api && npx jest --config ./test/jest-e2e.json jwt-auth-hotfix
# 15/15 attendu
```
Manuel : ouvrir `apps/360/editor/[listingId]` sans `iv_token` en `localStorage` → toute tentative de créer/modifier/supprimer un hotspot doit afficher "Authentification requise", pas échouer silencieusement.

## Écarts avec les specs / limitations connues
- **Limite assumée, pas une régression** : ce hotfix corrige "non authentifié → authentifié" mais pas "authentifié → autorisé" (IDOR). N'importe quel utilisateur avec un JWT valide peut encore modifier les hotspots de n'importe quel tour, pas seulement les siens — `@CurrentUser()` est injecté mais pas encore utilisé pour vérifier la propriété. Ajouté au backlog.
- **`apps/360` et `apps/web` n'ont pas de session partagée** (origines différentes, `localStorage` non partagé). L'éditeur affichera "authentification requise" tant qu'aucun flux ne permet à un utilisateur d'obtenir son token sur l'origine `apps/360` (SSO, domaine commun, ou lien de transfert de session). Nécessaire pour rendre l'éditeur réellement utilisable en prod — pas juste un détail cosmétique.
- Fallback `http://localhost:3001` en dev pour `NEXT_PUBLIC_API_URL` — à vérifier HTTPS en prod.
- Découverte hors scope : `dangerouslySetInnerHTML` potentiellement risqué (XSS) dans `apps/360/src/app/page.tsx:430`, préexistant, sans lien avec ce hotfix.

## Suite
- Ajouter la vérification de propriété (ownership) dans `ToursService` — IDOR.
- Concevoir un mécanisme d'auth partagée entre `apps/web` et `apps/360` (SSO ou domaine commun) pour que l'éditeur soit réellement utilisable.
- Auditer `dangerouslySetInnerHTML` dans `apps/360/src/app/page.tsx:430`.
- Continuer Epic A (`IMPLEMENTATION_STRATEGY.md`) : A2 (Mapbox), A3 (RBAC), A5 (extensions.sql), A6 (endpoints manquants).
