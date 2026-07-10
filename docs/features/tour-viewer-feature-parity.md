# Feature — Parité du viewer public de visite virtuelle (`apps/360`)

## Contexte

`apps/360` avait deux visionneuses 360° au niveau de features très inégal :

- **`apps/360/src/app/page.tsx`** (route `/`) : démo « vitrine » **codée en dur** pour le seul Penthouse Trocadéro (`LISTING_360_ID`). Complète : rendu panorama R3F, chat IA **ARIA** branché sur `POST /ai/chat`, plan du bien en SVG, toggle « Tour auto » avec script de messages par pièce.
- **`apps/360/src/app/tour/[listingId]/TourViewer.tsx`** (route publique `/tour/[listingId]`, celle réellement liée depuis chaque annonce de `apps/web` via `NEXT_PUBLIC_TOUR360_URL`) : **générique** pour n'importe quel `listingId` (`GET /tours/listing/:id/public`), mais beaucoup plus pauvre — panorama + liste de pièces + popup hotspot, **sans chat ARIA**, plan réduit à une liste textuelle, et **aucune** visite guidée.

Objectif : porter les 3 features manquantes dans `TourViewer.tsx` **de façon générique** (aucune donnée codée en dur par bien), pour atteindre la parité avec la démo `/`. Comble l'écart `ROADMAP.md` item 9 (« GuidedTourProgress bar », jamais construit ; sa cible d'origine `apps/web/app/virtual-tour/[id]/page.tsx` a été supprimée le 2026-07-03).

## Ce qui a changé

### Fichiers
- **`apps/360/src/components/tour/GuidedTourProgress.tsx`** (nouveau) — barre de progression sticky de la visite guidée. Composant présentationnel pur (props : index courant, total, nom de pièce, `paused`, callbacks pause/skip/stop). Styles inline (thème luxe via variables CSS), aucune nouvelle règle CSS globale requise.
- **`apps/360/src/app/tour/[listingId]/TourViewer.tsx`** (réécrit) — ajout des 3 features ci-dessous. Le composant reste `'use client'`, `PanoCanvas` reste en import dynamique `ssr:false`.

### 1. Chat IA ARIA (avant/après : absent → présent)
- Panel `#ai-panel` porté depuis `page.tsx` (réutilise les styles existants de `globals.css` : `#ai-panel`, `#chat`, `.msg`, `.sugg`, `.tog`, `.stats-bar`…).
- Message d'accueil **généralisé** avec `tourData.listing.title` et le nombre réel de pièces (plus de « Penthouse Trocadéro » en dur).
- `sendMsg` appelle `POST /ai/chat` avec `{ message, roomContext }` où `roomContext` = nom + surface de la pièce courante. Gestion de `data.navigateTo` (mot-clé renvoyé par l'API) via un matcher par nom de pièce (`findRoomIdxByNav`), robuste aux UUID.
- **Pas de messages « canned » Trocadéro** (les `ARIA_RULES` / `roomMsgs` de `page.tsx` ne sont pas recopiés). Suggestions rapides génériques : « Parlez-moi de cette pièce », « Quels sont les atouts de ce bien ? », « Démarrer la visite guidée ».
- Tout rendu `dangerouslySetInnerHTML` du contenu ARIA passe par `sanitizeAriaHtml` (`apps/360/src/lib/sanitize.ts`, fix XSS existant) — conservé tel quel.
- Bandeau de stats footer généralisé : prix (M€/k€ selon montant), €/m² calculé, score IA (`—` si absent).

### 2. Plan visuel du bien (avant/après : liste texte → plan SVG)
- Le `#fp-modal` affiche désormais un **vrai plan SVG** généré dynamiquement depuis `tourData.rooms` (2 à 5+ pièces), plus la sidebar liste conservée.
- Placement en grille repris de l'algorithme de l'éditeur (`FloorPlanEditor.buildInitialRooms`) : `x = MARGIN + col*(ROOM_W+GAP)`, `y = MARGIN + row*(ROOM_H+GAP)`, en **lecture seule** (pas de drag/édition). `viewBox` calculé selon le nombre de lignes/colonnes (colonnes = `min(3, nbPièces)`). **Aucun nouveau champ en base** : purement géométrique à partir de l'ordre des pièces.
- Chaque rectangle est cliquable (navigue + ferme la modale) et la pièce active est surlignée (même esthétique que le SVG de `page.tsx`).

### 3. Visite guidée + barre de progression (avant/après : absent → présent)
- Toggle « Visite guidée » (réutilise l'esthétique `.auto-toggle`/`.tog` de la démo) démarre/arrête le mode.
- Auto-avance de pièce en pièce toutes les **8 s** via un `setTimeout` replanifié à chaque changement de pièce (respecte pause). À chaque arrivée, `presentRoom` appelle **réellement** `POST /ai/chat` avec un prompt générique « Présente brièvement cette pièce… » + `roomContext` — **pas de script par bien**.
- `GuidedTourProgress` affiche `Pièce {curIdx+1}/{rooms.length}` + barre proportionnelle + boutons **Pause/Reprendre**, **Passer** (pièce suivante immédiate, désactivé sur la dernière), **Arrêter**. La barre disparaît hors mode guidé.
- Fin de parcours (dépassement de la dernière pièce) → arrêt automatique + message ARIA de clôture.

## Décisions techniques
- **Grounding IA par bien (ajouté le 2026-07-09).** `POST /ai/chat` construit désormais dynamiquement le bloc « Propriété actuelle » du prompt système d'ARIA à partir du `Listing` réel chargé via `dto.propertyId` (cf. `AiService.buildSystemPrompt`/`formatPropertyBlock`). Les deux appelants (`TourViewer.tsx` → `tourData.listing.id`, démo `page.tsx` → `tourData?.listing.id ?? LISTING_360_ID`) envoient désormais `propertyId`. La visite guidée réutilise cet endpoint plutôt que du texte statique.
- **Navigation auto désactivée pendant la visite guidée** (`askAria(..., handleNav=false)`) pour éviter que la réponse ARIA ne fasse sauter de pièce en concurrence avec l'auto-avance ; activée uniquement pour les questions utilisateur.
- **Timer piloté par effet + `curIdx`** plutôt qu'un `setInterval` global : le délai se replanifie proprement à chaque pièce et se nettoie sur pause/arrêt/démontage, sans ref de timer à gérer manuellement.
- **Suppression de l'override `--panel-w: 0px`** qui masquait la place du panel : le canvas passe à `right: var(--panel-w)` comme dans `page.tsx`, et le média query < 1024px de `globals.css` gère déjà le masquage mobile.
- **Plan SVG** : `colonnes = min(3, nbPièces)` (mieux centré pour 2 pièces que la grille 3-colonnes fixe de l'éditeur, même algorithme sinon).

## Comment tester
Prérequis : `docker compose up -d --build tour360` (et `api` + `ollama` up).

Ouvrir dans le navigateur, tester plusieurs biens avec des nombres de pièces différents :
- `http://localhost:3002/tour/11111111-0000-0000-0000-000000000004` — Studio Bordeaux (2 pièces)
- `http://localhost:3002/tour/11111111-0000-0000-0000-000000000003` — Villa Cannes (5 pièces)
- `http://localhost:3002/tour/77777777-0000-0000-0000-000000000001` — Penthouse Trocadéro (5 pièces)

Pour chacun :
1. Le panel ARIA s'affiche, le message d'accueil cite le vrai titre + le bon nombre de pièces.
2. Poser une question dans le chat → une bulle ARIA répond (round-trip Ollama réel).
3. Touche `F` (ou bouton plan) → plan SVG avec un rectangle par pièce ; cliquer un rectangle navigue et ferme la modale.
4. Toggle « Visite guidée » → barre sticky `Pièce X/N`, avance auto toutes les 8 s ; Pause/Reprendre, Passer, Arrêter fonctionnent.

Vérification automatisée effectuée (Playwright headless, 2026-07-09) sur les 3 biens : panel visible, plan SVG = nombre de pièces (2/5/5), navigation par le plan OK, barre guidée + pause/skip/stop OK, chat ARIA end-to-end OK, **0 erreur JS**.

Qualité : `npx tsc --noEmit` et `npx eslint` passent sur les 2 fichiers (aucun `any`).

## Écarts avec les specs / limitations connues
- **Grounding IA par bien — CORRIGÉ le 2026-07-09.** Le `SYSTEM_PROMPT` d'ARIA n'est plus codé en dur sur le Penthouse Trocadéro. `AiService.chat()` charge le `Listing` via `dto.propertyId` et injecte un bloc « Propriété actuelle » factuel (titre, ville/quartier, surface, prix en € ou €/mois selon `type`, €/m², DPE, pièces/chambres/SDB, année de construction/rénovation, score IA si ≥ 7,5, descriptif). Sans `propertyId` ou bien introuvable, ARIA dégrade sur un prompt générique **sans données de bien** (ne ment plus). Vérifié par curl sur 3 biens (voir doc de fix). Débloque ROADMAP item 14.
- **`navigateTo`** : la logique d'extraction backend (`extractNavigation`) est basée sur des mots-clés orientés Trocadéro (salon/cuisine/suite/terrasse/lobby). Le matcher côté client tolère les autres biens (match par nom de pièce) mais ne déclenchera de navigation que si un nom de pièce correspond au mot-clé.
- **Bottom sheet mobile** (ROADMAP item 7) non traité ici : le panel est masqué < 1024px et `apps/360` a une route `/mobile` dédiée.

## Suite
- ~~Câbler `propertyId` dans `POST /ai/chat` + construire un `SYSTEM_PROMPT` par bien~~ ✅ fait le 2026-07-09 (bénéficie aussi à la démo `/`).
- Optionnel : enrichir le bloc « Propriété actuelle » avec des données de marché (rendement, comparables) via `MarketAnalysisService`, et exposer les hotspots/pièces au prompt pour des réponses de navigation plus fines.
- Optionnel : factoriser le panel ARIA + le plan SVG en composants partagés réutilisés par `page.tsx`, `mobile/page.tsx` et `TourViewer.tsx` (la démo `/` n'a volontairement pas été modifiée dans cette itération).
