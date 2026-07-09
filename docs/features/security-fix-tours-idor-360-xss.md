# Security fix — IDOR hotspots de tours + XSS guide ARIA (apps/360)

## Contexte
Deux failles confirmées lors de la revue de sécurité globale du **2026-07-06**
(suivi des items résiduels de `ROADMAP.md`, section « Suivis sécurité tours ») :

1. **IDOR sur les hotspots de tours (CRITIQUE, OWASP A01 — Broken Access
   Control).** Le hotfix du 2026-07-03 avait ajouté `JwtAuthGuard` sur les
   mutations de hotspots (`POST/PATCH/DELETE /tours/hotspots`), mais le service
   `tours.service.ts` **ignorait totalement la propriété** : n'importe quel
   compte authentifié pouvait créer/modifier/supprimer les hotspots d'un tour
   appartenant à un autre agent.

2. **XSS via `dangerouslySetInnerHTML` (apps/360).** Les réponses du guide IA
   « ARIA » (générées par Ollama) et le texte saisi par l'utilisateur étaient
   injectés dans le DOM via `dangerouslySetInnerHTML` **sans sanitisation**
   (`apps/360/src/app/page.tsx` et `apps/360/src/app/mobile/page.tsx`).

## Ce qui a changé

### 1. IDOR — vérification de propriété côté service
Chaîne de propriété vérifiée : `Hotspot → Room → VirtualTour → Listing.ownerId`,
comparée à l'`id` de l'utilisateur courant (`@CurrentUser()`).

- **`apps/api/src/tours/tours.service.ts`**
  - Nouveau type `TourActor` (`{ id: string; role: UserRole }`) — dérivé de
    `req.user` peuplé par `JwtStrategy`.
  - `assertOwner(ownerId, user)` : lève `ForbiddenException` (403) si l'utilisateur
    n'est ni propriétaire ni `ADMIN`. Choix du **403** (et non 404) pour rester
    cohérent avec le pattern `RolesGuard`/`@Roles` déjà en place dans le projet.
  - `assertRoomOwnership(roomId, user)` : résout la chaîne de propriété depuis une
    room et délègue à `assertOwner`.
  - `createHotspot(dto, user)` : vérifie la propriété de la room cible avant création.
  - `updateHotspot(id, dto, user)` : vérifie la propriété du hotspot existant ; si
    `roomId` change, vérifie **aussi** la propriété de la room de destination
    (empêche de déplacer un hotspot vers la room d'un autre agent).
  - `deleteHotspot(id, user)` : vérifie la propriété avant suppression.
- **`apps/api/src/tours/tours.controller.ts`**
  - Les 3 handlers passent désormais `@CurrentUser()` au service (avant : `_user`
    ignoré). `AuthUser.role` typé `UserRole` (au lieu de `string`).

Comportement avant/après :

| Acteur | Avant | Après |
|--------|-------|-------|
| Agent propriétaire | ✅ mute | ✅ mute |
| ADMIN | ✅ mute | ✅ mute (bypass légitime) |
| Agent authentifié non-propriétaire | ✅ **mute (faille)** | ❌ **403 Forbidden** |
| Non authentifié | ❌ 401 | ❌ 401 |

### 2. XSS — sanitisation DOMPurify
- **`apps/360/src/lib/sanitize.ts`** (nouveau) : `sanitizeAriaHtml()` basé sur
  `dompurify`, allowlist stricte `ALLOWED_TAGS = [span, b, strong, em, i, br]`,
  `ALLOWED_ATTR = [class]`. Tout le reste (scripts, handlers `on*`, iframes,
  `href`/`src`, styles inline…) est supprimé.
- **`apps/360/src/app/page.tsx`** et **`apps/360/src/app/mobile/page.tsx`** :
  `dangerouslySetInnerHTML={{ __html: m.html }}` →
  `{{ __html: sanitizeAriaHtml(m.html) }}`.

Dépendance : `dompurify@^3` ajouté à `apps/360` (build browser, sans jsdom).

## Décisions techniques
- **Vérification de propriété dans le service, pas un guard dédié.** Le service
  fait déjà les lookups Prisma nécessaires ; y intégrer la vérification est plus
  simple et lisible qu'un guard qui referait les mêmes requêtes. Le pattern
  `RolesGuard` générique (rôle, pas propriété individuelle) ne couvre pas ce cas.
- **403 plutôt que 404** — cohérence avec `RolesGuard`/`@Roles` du projet.
- **Bypass ADMIN** conservé (modération / support).
- **`dompurify` (browser) plutôt que `isomorphic-dompurify`.** Ce dernier embarque
  `jsdom`, qui casse le prerender Next 15 de `/mobile`
  (`ENOENT … default-stylesheet.css`). Les pages ARIA sont `"use client"` : la
  sanitisation s'exécute côté client, avant toute injection de contenu Ollama /
  utilisateur dans le DOM vivant — là où une charge XSS s'exécuterait. Le helper
  renvoie l'entrée telle quelle côté serveur (SSR ne rend que le message
  d'accueil statique de confiance), ce qui évite tout mismatch d'hydratation.
- **Allowlist minimale, pas de moteur markdown.** Le seul HTML réellement utilisé
  par le contenu de confiance est `<span class="hi">` ; inutile de sur-concevoir
  un pipeline markdown.

## Comment tester
### Backend (IDOR)
```bash
cd apps/api
npx jest --config ./test/jest-e2e.json tours-idor jwt-auth-hotfix
```
`test/tours-idor.e2e-spec.ts` prouve :
- Agent B (non-propriétaire) → **403** sur POST/PATCH/DELETE des hotspots d'un
  tour de l'agent A, et le hotspot reste intact ;
- Agent A (propriétaire) → pas de 401/403 ;
- ADMIN → pas de 401/403.

`test/jwt-auth-hotfix.e2e-spec.ts` (mis à jour : l'utilisateur de test est
désormais propriétaire du listing) continue de valider la présence des guards JWT.

### Frontend (XSS)
```bash
cd apps/360 && npm run lint && npm run build
```
Manuel : dans le chat ARIA, une réponse contenant `<img src=x onerror=alert(1)>`
ou `<script>…</script>` est neutralisée (aucun script exécuté) ; la mise en forme
`<span class="hi">…</span>` des réponses de confiance reste rendue.

## Résultats de tests
- `apps/api` : `npm run test` → **71/71** unit OK ; e2e ciblé tours →
  **24/24** (9 nouveaux `tours-idor` + 15 `jwt-auth-hotfix`).
- `apps/360` : `npm run lint` OK, `npm run build` OK (5 routes générées).

## Écarts / limitations connues
- La route publique de consultation (`GET /tours/listing/:id/public`, lecture
  seule) n'est pas concernée par l'IDOR (aucune mutation).
- L'item « Exposition `address`/`features` sur la route publique de tour »
  (`ROADMAP.md`) reste ouvert — décision produit, hors scope de ce fix.
- L'item « Pas de session partagée `apps/web` ↔ `apps/360` » reste ouvert
  (architecture SSO à concevoir).

## Suite
- Rien de bloquant. Éventuellement, factoriser la vérification de propriété en
  guard réutilisable si d'autres ressources de tours (rooms, tours) exposent des
  mutations à l'avenir.
