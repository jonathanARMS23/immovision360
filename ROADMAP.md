# ImmoVision — Roadmap des travaux restants

Analyse d'écart entre le codebase actuel et les specs (ImmoVision_VirtualTour_NLP.pdf + ImmoVision_DesignSpecs.pdf).
Mis à jour le 2026-05-03 — après Sprint 1 terminé.
Synthèse architecture mise à jour le 2026-07-03 (voir section suivante) — audit complet des 3 apps du monorepo.

---

## Synthèse architecture réelle (2026-07-03)

Le monorepo contient en réalité **3 apps**, pas 2 — `apps/360` (ImmoVision360) est un produit Next.js autonome (port 3002), distinct de la marketplace. Ceci confirme et précise les ajustements actés avec Jonathan (voir mémoire `project-immovision-adjustments`) :

| App | Rôle | Port | Statut |
|---|---|---|---|
| `apps/web` | Marketplace grand public (recherche, annonces, PE list, viewer de tour) | 3000 | Sprint 1 fait, Sprints 2-4 partiels (voir plus bas) |
| `apps/api` | Backend NestJS — auth, listings, search, deals, investments, tours, ai | 3001 | Modules CRUD posés, RBAC non enforced, pas de rate limiting |
| `apps/360` | Éditeur/visite 360° autonome (hotspots, floor plan, suggestions IA, vue mobile) | 3002 | Scaffold fonctionnel avancé — éditeur + mobile + AI suggestions branchés |

**IA — confirmé en code, pas juste déclaratif :** `apps/api/src/ai/ai.service.ts` appelle Ollama en local (`OLLAMA_URL` défaut `http://localhost:11434`, `OLLAMA_MODEL` défaut `qwen2:latest`, système "ARIA" guide IA de luxe). C'est le backend IA réel pour ImmoVision360 (chat, suggestion de hotspots, génération de floor plan) — pas un stub.

**⚠️ Code mort détecté :** `apps/web/src/app/api/virtual-tour/chat/route.ts` utilise encore le SDK Anthropic (`claude-sonnet-4-6`). C'est vraisemblablement un reliquat de l'ancienne implémentation du guide NLP embarquée dans la marketplace, avant que ImmoVision360 (Ollama, `apps/360` + `apps/api/ai`) ne devienne le produit de référence pour la visite virtuelle. `apps/web/src/components/virtual-tour/` (NLPGuidePanel, HotspotDetailPanel, PanoramaScene, RoomNav, MiniMap) reste un **viewer** de tours créés dans `apps/360` — à vérifier s'il faut le faire pointer vers `apps/api/ai` (Ollama) ou le retirer si `apps/360` couvre déjà ce rôle.

**Auth réelle :** JWT + bcrypt custom (register/login), payload `{ sub, email }`, guard `JwtAuthGuard`, décorateur `@CurrentUser()`. **Pas de Supabase Auth** malgré ce que supposait la doc d'origine — le rôle (`User.role`) existe en base mais n'est pas encore enforced par middleware/guard par rôle.

**Schéma DB :** une seule migration `20260627170758_init` (649 lignes, remplace l'ancienne `20260503063408_init` supprimée) — pas de désynchronisation schema/migration. 4 schémas Postgres : `public`, `marketplace`, `pe`, `ai`, `tours`. Extensions prévues dans `prisma/extensions.sql` (non trackée) : `uuid-ossp`, `pg_trgm`, `unaccent`, `postgis`, `vector` (pgvector) — à appliquer manuellement via `npx prisma db execute --file prisma/extensions.sql` si pas déjà fait.

**Module PE plus avancé que ce tableau ne l'indiquait :** `deals` (lecture + création admin) et `investments` (création + portfolio summary + endpoints par rôle) existent côté API — voir correction dans le tableau backend ci-dessous. Il manque surtout le branchement front (`/pe/[id]`, modal "Investir").

**Voir aussi `IMPLEMENTATION_STRATEGY.md`** (2026-07-03) : découpage complet en Epics/Features/micro-tâches pour la version complète d'ImmoVision, incluant les apports du bundle Claude Design (dashboard PE enrichi, espace agent, recherche NLP, etc.), chaque feature taggée avec la commande `ada run` correspondante.

**⚠️ Correction du 2026-07-03 (Jonathan) — Cartes : cible = Mapbox, pas Leaflet.** L'audit avait trouvé `LeafletMap.tsx`/`ListingsMap.tsx` (non trackés git) dans `apps/web/src/components/map/` et les avait présentés comme le choix confirmé. Ce n'est pas le cas : Mapbox reste la cible, conformément aux specs d'origine (`ImmoVision_DesignSpecs.pdf` — Mapbox GL JS, clustering, heatmap prix, polygon search). Item ajouté au backlog ci-dessous.

---

## Sprint 1 — Terminé ✓

| # | Chantier | Fichiers touchés |
|---|----------|-----------------|
| ✅ 1 | Streaming NLP (`anthropic.messages.stream()`) | `api/virtual-tour/chat/route.ts`, `virtual-tour/[id]/page.tsx`, `NLPGuidePanel.tsx` |
| ✅ 2 | `HotspotDetailPanel` — panel 300px gauche, contenu type-spécifique (prix, travaux, score IA) | `components/virtual-tour/HotspotDetailPanel.tsx` |
| ✅ 3 | CTA Visite Virtuelle hero sur la page annonce (overlay 1ère photo, badge, ping animé, CTA) | `app/listings/[id]/page.tsx` |
| ✅ 4 | `POST /listings/:id/save` + `DELETE` wirés côté front (optimistic update + rollback) | `lib/api.ts`, `store/app.store.ts` |
| ✅ 5 | Bottom navigation mobile 5 tabs (Accueil, Recherche, Carte, Investir, Profil) | `components/layout/BottomNav.tsx`, `app/layout.tsx` |

---

## Sprint 2 — UX critique

### 6. Lightbox galerie photos — ✅ Fait (2026-07-05)
**Page :** `/listings/[id]`
**Spec :** DesignSpecs §4.3 — clic sur une miniature ou le compteur "1/N" → overlay plein écran avec navigation clavier (←/→), swipe mobile, zoom, fermeture Échap.
**Effort :** ~3h
**Fichiers :** `app/listings/[id]/page.tsx`, nouveau `components/listings/PhotoLightbox.tsx`
**Livré :** overlay plein écran (miniatures + compteur cliquables), nav clavier ←/→ + boutons, swipe mobile, zoom 1×–3× (boutons/`+`/`-`/double-tap) + pan, fermeture Échap/backdrop/✕, `prefers-reduced-motion` respecté, 12 tests. Voir `docs/features/b1-photo-lightbox.md`.

---

> **⚠️ Items 7, 8, 9, 14 — cible d'origine supprimée.** Ces 4 items ciblaient le viewer `apps/web/app/virtual-tour/[id]/page.tsx` + `components/virtual-tour/*`, **supprimés le 2026-07-03** (viewer 360° dupliqué retiré de la marketplace). Le viewer public de référence est désormais `apps/360/src/app/tour/[listingId]/TourViewer.tsx` (lié depuis chaque annonce via `NEXT_PUBLIC_TOUR360_URL`). Ces items sont donc à lire comme portés sur `apps/360`.

### 7. Panel ARIA → responsive mobile
**Page (nouvelle cible) :** `apps/360` — `/tour/[listingId]` + `/mobile`
**Spec :** VT §6.2 — sur petit écran, le panel latéral 380px doit laisser place à une vue mobile.
**État :** partiellement couvert — `globals.css` masque `#ai-panel` (`--panel-w: 0`) sous 1024px, et `apps/360` fournit une vue dédiée `/mobile`. Le bottom sheet draggable spécifique n'est pas fait (reste à décider si nécessaire vu la route `/mobile`).

---

### 8. Skeletons généralisés
**Pages :** PE dashboard, profil — (le viewer tour a son propre loader `PanoCanvas` + `TourUnavailable`)
**Spec :** DesignSpecs §2.8 — chaque zone async a son propre skeleton cohérent avec la mise en page finale (pas de spinner générique).
**Effort :** ~2h
**Fichiers :** `app/pe/page.tsx` (partie virtual tour obsolète : viewer déplacé sur `apps/360`)

---

### 9. GuidedTourProgress bar — ✅ Fait (2026-07-09)
**Page (nouvelle cible) :** `apps/360` — `/tour/[listingId]`
**Spec :** VT §5.1 — barre sticky en haut pendant le tour guidé : `Pièce X/N · [======   ] · [⏸ Pause] [⏭ Passer] [✕ Arrêter]`. Disparaît si le mode guidé est inactif.
**Livré :** nouveau composant `apps/360/src/components/tour/GuidedTourProgress.tsx` (barre sticky centrée : compteur `Pièce X/N` + nom de pièce, barre de progression proportionnelle, boutons Pause/Reprendre · Passer · Arrêter). Piloté par un état `guided`/`paused` dans `TourViewer.tsx` : auto-avance toutes les 8 s, présentation de chaque pièce par un **vrai appel `POST /ai/chat`** (pas de script codé en dur, générique pour les 7 biens). Vérifié navigateur sur 3 biens (2 / 5 / 5 pièces). Voir `docs/features/tour-viewer-feature-parity.md`.
**Fichiers :** `apps/360/src/components/tour/GuidedTourProgress.tsx` (nouveau), `apps/360/src/app/tour/[listingId]/TourViewer.tsx`

---

### 14. Adaptation profil dans le prompt NLP
**Page (nouvelle cible) :** backend `apps/api/src/ai/ai.service.ts` (`SYSTEM_PROMPT`)
**Spec :** VT §3.4 — le `systemPrompt` doit adapter le ton selon le rôle de l'utilisateur connecté : `INVESTOR` → focus rendement/IRR/fiscalité ; `BUYER` → focus confort/voisinage/écoles ; non connecté → généraliste.
**Grounding par bien — ✅ Fait (2026-07-09) :** le `SYSTEM_PROMPT` d'ARIA était codé en dur sur le Penthouse Trocadéro (ARIA répondait avec ses données même pour un autre bien). Corrigé : `chat()` construit désormais le bloc "Propriété actuelle" dynamiquement depuis le `Listing` chargé via `propertyId` (champ `ChatDto` désormais câblé par les deux viewers, `page.tsx` et `TourViewer.tsx`) ; dégrade vers un prompt générique sans donnée de bien si `propertyId` absent/introuvable. Vérifié sur 3 biens (Bordeaux, Cannes, Trocadéro), chacun répond avec ses propres chiffres.
**Reste à faire :** l'adaptation du ton selon le rôle connecté (`INVESTOR`/`BUYER`/anonyme) décrite dans la spec n'est pas câblée — seul le grounding par bien est fait.
**Fichiers :** `apps/api/src/ai/ai.service.ts`, `apps/api/src/ai/dto/chat.dto.ts`

---

## Sprint 3 — Features

### 10. NLP search parsing — ✅ Fait (2026-07-06, backend + frontend)
**Page :** `/search` + Home (`/`)
**Spec :** DesignSpecs §3.1 — la barre de recherche NLP (`"3 pièces Paris 75011 < 500k"`) doit parser la requête en filtres (`city`, `rooms`, `priceMax`) et les injecter dans `searchFilters` via le store. Endpoint `GET /search?q=` déjà présent côté API.
**Effort :** ~3h
**Livré (backend) :** `GET /search?q=` fait le parsing NLP (heuristique déterministe + Ollama additif si ville non trouvée), réponse enrichie d'un champ `filters`. Nouvel endpoint `GET /search/parse?q=` (parsing seul). Fallback substring intégral si aucun signal structuré. Voir `docs/features/b2-nlp-search-parsing-backend.md`.
**Livré (frontend) :** placeholder cyclique (home), badge « Recherche IA activée », chips des filtres détectés (via `GET /search/parse`) retirables individuellement, injection dans le store (`parsedFilters`). Correction d'un bug latent : le submit du home injecte désormais la query dans le store (avant, `/search` ignorait l'URL). Nouveau hook `useNlpParse`, helpers purs `lib/nlp-search.ts`, composant `DetectedFilterChips`. 20 tests Vitest ajoutés (136 au total). Voir `docs/features/b2-nlp-search-parsing-frontend.md`.
**Fichiers :** `types/index.ts`, `lib/api.ts`, `lib/nlp-search.ts`, `hooks/useNlpParse.ts`, `store/app.store.ts`, `components/search/DetectedFilterChips.tsx`, `app/search/page.tsx`, `components/home/HeroSection.tsx`.

---

### 11. Dashboard Agent (`/agent`) — ✅ Fait (2026-07-05)
**Page :** `/agent`
**Spec :** DesignSpecs §5 — page réservée aux agents certifiés (`role: AGENT`). Affiche : mes annonces publiées, stats de vues, leads reçus, bouton "Publier une annonce". Garde `role === 'AGENT'` sinon redirect `/`.
**Livré :** guard de rôle `AGENT|ADMIN` (redirect `/` sinon), KPIs **données réelles uniquement** (annonces actives, brouillons, vues cumulées = somme `viewCount`), table `GET /agent/listings` (tous statuts, DRAFT badgé), CTA « Publier une annonce » → `/agent/new` (C3). `agentApi` ajouté à `lib/api.ts` (getMyListings/uploadPhotos/createListing). 9 tests. Voir `docs/features/c2-agent-dashboard.md`.
**Écart données :** ✅ Résolu (2026-07-06, #21) — `GET /agent/leads` agrège les `ContactRequest` par annonce de l'agent (`groupBy` status/source + taux de réponse). Les 2 KPIs « Leads reçus » et « Taux de réponse » sont débloqués + table des leads (EmptyState si 0). Voir `docs/features/agent-leads.md`.
**Fichiers :** `app/agent/page.tsx`, `lib/api.ts`, tests `app/agent/__tests__/page.test.tsx`.

---

### 12. Publication annonce multi-step (6 étapes) — ✅ Fait (2026-07-06)
**Page :** `/agent/new`
**Spec :** DesignSpecs §5.2 — formulaire 6 étapes avec barre de progression :
1. Type de transaction (Vente / Location)
2. Localisation + carte
3. Caractéristiques (surface, pièces, DPE…)
4. Photos (drag & drop, ordre modifiable)
5. Prix + estimation IA
6. Récapitulatif + publication

**Livré :** wizard 6 étapes (`components/agent/ListingWizard/`), guard `AGENT|ADMIN` (`useAgentGuard`), barre de progression, validation par étape, autocomplétion adresse (Mapbox Geocoding, `lib/geocode.ts`) + pin carte, upload photos réordonnables (`agentApi.uploadPhotos`), brouillon/publication (`agentApi.createListing`). 17 tests. Voir `docs/features/c3-agent-listing-wizard.md`.
**✅ Écart estimation étape 5 — RÉSOLU (2026-07-06, via E1) :** `StepPrice` appelle désormais l'endpoint public réel `POST /ai/estimate` (même moteur que B5 : comparables ville+type, repli quartier, facteur d'état, Ollama borné) au lieu de l'heuristique client. Cas `insufficient` / échec API gérés honnêtement, aucun prix inventé. Voir `docs/features/e1-estimate-frontend.md`.
**Fichiers :** `app/agent/new/page.tsx`, `components/agent/ListingWizard/*`, `hooks/useAgentGuard.ts`, `lib/geocode.ts`, `lib/api.ts` (CreateListingInput étendu).

---

### 13. Page détail deal PE (`/pe/[id]`)
**Page :** `/pe/[id]` (à créer)
**Spec :** DesignSpecs §6.2 — affiche : hero image, IRR cible, durée, ticket min, progression de levée (gauge), description narrative, documents téléchargeables (stub), CTA "Investir" → modal avec champ montant (min 10 000€, multiples de 1 000).
**Effort :** ~4h
**Fichiers :** nouveau `app/pe/[id]/page.tsx`

---

### 15. Voice input (Web Speech API)
**Page :** `/virtual-tour/[id]`, optionnel `/search`
**Spec :** VT §7.3 — bouton micro dans l'input NLP → `SpeechRecognition` API → transcription en temps réel dans le champ → envoi automatique après 1.5s de silence.
**Effort :** ~3h
**Fichiers :** `components/virtual-tour/NLPGuidePanel.tsx`, nouveau hook `hooks/useSpeechInput.ts`

---

## Sprint 4 — Polish

### 16. Empty states illustrés ✅
**Pages :** `/search` (0 résultat), `/pe` (0 deals), favoris vides (`/favorites`, page créée), profil sans investissements (`/pe` onglet portefeuille)
**Spec :** DesignSpecs §2.9 — illustration SVG + titre + CTA contextuel. Pas de texte seul.
**Effort :** ~2h
**Fichiers :** `components/ui/EmptyState.tsx` (nouveau, 6 illustrations SVG inline), branché sur `app/search/page.tsx`, `app/pe/page.tsx` (deals + investissements), nouvelle `app/favorites/page.tsx`, lien "Mes favoris" ajouté au menu utilisateur `Navbar.tsx`.
**Statut :** Fait le 2026-07-05 — voir `docs/features/b10-empty-states.md`. Note : aucune vue favoris n'existait ; `/favorites` a été créée pour héberger cet empty state.

---

### 17. `prefers-reduced-motion` ✅
**Scope :** global
**Spec :** DesignSpecs §2.10 — toutes les animations (ping, pulse, slideIn, auto-rotate panorama, bounce dots) doivent respecter `@media (prefers-reduced-motion: reduce)`. Auto-rotate Three.js doit s'arrêter.
**Effort :** ~2h
**Livré :** règle globale `@media (prefers-reduced-motion: reduce)` dans `globals.css` (durées ~0, boucles à 1 itération, scroll instantané — les éléments atterrissent sur leur état final et restent utilisables). `PhotoLightbox` gérait déjà la préférence côté JS via `matchMedia`. **Aucun viewer Three.js/panorama dans `apps/web`** : le viewer 360° dupliqué a été retiré le 2026-07-03 (le CTA "visite virtuelle" pointe vers `apps/360`) — pas d'auto-rotate à couper côté web. 2 tests Vitest ajoutés (14 au total sur le lightbox). Voir `docs/features/b11-prefers-reduced-motion.md`.

---

### 17b. Micro-interactions homepage (B12) — ✅ Fait (2026-07-06)
**Scope :** homepage + `ListingCard` + transitions de page
**Spec :** parité mockup Claude Design — parallax hero, tilt 3D léger sur les cards, transitions de page fade+slide.
**Effort :** ~2h
**Livré :** hero parallax scroll (rAF-throttlé, `translate3d … scale(1.08)`) dans `HeroSection`, tilt 3D de `ListingCard` (déjà présent) désormais coupé sous reduced-motion côté JS, transitions de page fade+slide 220ms via nouveau `app/template.tsx` + Framer Motion (déjà dépendance, aucune lib ajoutée). Nouveau hook partagé `hooks/usePrefersReducedMotion.ts` (coupe la motion JS que le CSS global de B11 ne peut neutraliser). 8 tests Vitest ajoutés (85 au total). Voir `docs/features/b12-homepage-microinteractions.md`.

---

### 18. Analyse de marché IA (listing detail) — ✅ Fait (2026-07-06)
**Page :** `/listings/[id]`
**Spec :** DesignSpecs §4.5 — section "Analyse IA" sous la description : estimation vs prix affiché (gauge +/-), rendement locatif estimé, délai de vente moyen du quartier, comparaison avec 3 biens similaires.
**Livré :** ✅ Backend `GET /listings/:id/market-analysis` (`docs/features/b5-ai-market-analysis-backend.md`). ✅ Section frontend `components/listings/AIMarketAnalysis.tsx` sous la description : sparkline 12 mois (SVG, mention « Données indicatives » quand `syntheticPriceHistory`), rendement locatif brut, délai de vente moyen, prix/m² vs quartier, 3 comparables. Masquage silencieux si l'API échoue. 9 tests. Voir `docs/features/b5-frontend-market-analysis.md`. ✅ Partie fair-value en sidebar via widget B6 (#18b).
**Fichiers :** `app/listings/[id]/page.tsx`, `components/listings/AIMarketAnalysis.tsx`.

---

### 18b. Widget fair value (B6) — ✅ Fait (2026-07-06)
**Page :** `/listings/[id]` (sidebar)
Badge « Opportunité / Juste prix / Sur-évalué » (dérivé de `estimateVerdict`) + range slider positionnant le prix affiché dans la fourchette `[low, high]`, confiance. `components/listings/FairValueWidget.tsx` consommant `GET /listings/:id/market-analysis` (B5). Sparkline volontairement hors scope (bloc B5 complet). Masquage silencieux si l'API échoue. 12 tests. Voir `docs/features/b6-fair-value-widget.md`.

---

### 19. Migration cartes : Leaflet → Mapbox — ✅ Fait (2026-07-03)
`components/map/MapboxListingsMap.tsx` créé, `LeafletMap.tsx`/`ListingsMap.tsx` supprimés, branché sur `/search`. Rien à faire côté home (pas de module carte construit là). Voir `docs/features/a2-mapbox-migration.md`.

---

### 19b. Vue Liste / Split / Carte sur /search (B3) — ✅ Fait (2026-07-05)
**Page :** `/search`
3 modes : liste pleine largeur, split 54/46 (liste + carte Mapbox), carte plein écran (liste flottante). Toggle persisté en `localStorage` (`iv_view_mode`), transition inter-modes respectant `prefers-reduced-motion` (item B11), a11y (`role=group` + `aria-pressed`). `MapboxListingsMap` réutilisé tel quel.
**Fichiers :** `app/search/page.tsx`, `store/app.store.ts`, tests `app/search/__tests__/page.test.tsx`. Voir `docs/features/b3-search-view-modes.md`.

---

### 19c. Formulaire d'offre inline (B7) — ✅ Fait (2026-07-05)
**Page :** `/listings/[id]` (sidebar, biens en Vente)
« Faire une offre » déplie inline (pas de modale) un champ montant pré-rempli à **96 %** du prix + coordonnées, avec validation et états succès/erreur.
**Constat backend :** pas de `TransactionModule`/table `Offer` — l'offre est persistée comme un `ContactRequest` (lead) enrichi d'un champ `offerAmount Decimal?` (migration `20260705120000_contact_request_offer_amount`), via `POST /listings/:id/offer` (public).
**Fichiers :** `components/listings/InlineOfferForm.tsx` (nouveau), `app/listings/[id]/page.tsx`, `lib/api.ts` ; backend `listings.controller/service.ts`, `dto/create-offer.dto.ts`, `schema.prisma`. Tests : unit 4, e2e 5, front 6. Voir `docs/features/b7-inline-offer-form.md`.

---

### 19d. Card agent enrichie (B8) — ✅ Fait (2026-07-05)
**Page :** `/listings/[id]` (sidebar)
Remplace le bloc agent hardcodé par une card enrichie : badge « vérifié », note moyenne + nb d'avis, nombre de ventes, délai de réponse moyen.
**Décision schema :** `AgentProfile` (schema `public`) existait déjà (rating, reviewCount, listingCount, isVerifiedPro) → réutilisé plutôt que d'ajouter des colonnes sur `User`. Ajout additif de `salesCount` + `avgResponseMinutes?` (migration `20260705130000_agent_profile_sales_response`). `GET /listings/:id` inclut `owner`+`agentProfile` (select public). **Aucune fausse donnée** : note/ventes/délai masqués si absents.
**Fichiers :** `components/listings/AgentCard.tsx` (nouveau), `app/listings/[id]/page.tsx`, `lib/api.ts` (adaptAgent), `types/index.ts` ; backend `listings.service.ts` (findOne include), `schema.prisma`, `seed.ts`. Tests : e2e 2, front 9. Voir `docs/features/b8-agent-card-enriched.md`.

---

### 20. Heatmap prix sur la carte — ✅ Fait (2026-07-05)
**Page :** `/search` (vue carte + split)
**Spec :** DesignSpecs §3.5 — couche optionnelle sur la carte Mapbox montrant la densité de prix par zone géographique (rouge = cher, vert = accessible). Toggle bouton dans la barre de filtres.
**Livré :** couche native Mapbox `type: 'heatmap'` sur une source non clusterisée dédiée (`listings-heat`) pondérée par `price` (rampe vert→rouge), coexistant avec le clustering (A2). Prop `showHeatmap` sur `MapboxListingsMap`, toggle « Prix » (icône flamme) affiché uniquement en vue carte/split, visibilité via `setLayoutProperty` (pas de rebuild), légende gradient, dark mode. +6 tests (4 carte, 2 page). Voir `docs/features/b4-price-heatmap.md`.
**Fichiers :** `components/map/MapboxListingsMap.tsx`, `app/search/page.tsx`, tests associés (pas de `PriceHeatmap.tsx` séparé — couche intégrée au composant carte).
**Dépend de :** item 19 (fait, débloqué)

---

## Backend (NestJS) — travaux restants

Corrigé le 2026-07-03 après audit du code réel (voir synthèse en tête de document).

| Endpoint | Statut | Notes |
|----------|--------|-------|
| `GET /listings/saved` | ✅ Fait (2026-07-03) | Hydrate le store au login/après auth. Voir `docs/features/a6-saved-similar-listings.md` |
| `GET /listings/:id/similar` | ✅ Fait (2026-07-03) | Branché sur la section déjà maquettée de `/listings/[id]` |
| `POST /investments` | ✅ Fait | Existe déjà (`investments` module) — reste à brancher le modal CTA deal côté front (`/pe/[id]`) |
| `GET /agent/listings` | ✅ Fait (2026-07-05) | `AgentController` (RBAC AGENT/ADMIN), biens de l'agent connecté tous statuts. Voir `docs/features/c1-agent-backend.md` |
| `POST /listings` (images) | ✅ Fait (2026-07-05) | `POST /listings/photos` (upload multipart → bucket public `listings` → URLs) + `POST /listings` mappe proprement le DTO et force `ownerId` depuis le JWT. Voir `docs/features/c1-agent-backend.md` |
| Rate limiting NLP | ✅ Fait (2026-07-03) | `POST /ai/chat` 10 req/min/user + 60 req/min/IP global sur endpoints publics. Voir `docs/features/rate-limiting-ai-chat.md`. Réserves avant prod : trust proxy, SkipThrottle sur health check, fallback JWT_SECRET — ajoutées ci-dessous |
| RBAC par rôle | ✅ Fait (2026-07-03) | `RolesGuard` + `@Roles(...)` génériques, appliqué sur `POST /deals` (ADMIN). Voir `docs/features/a3-rbac-roles-guard.md` |
| ~~Webhook Supabase Auth~~ | ⚪️ Obsolète | Auth réelle = JWT + bcrypt custom, pas Supabase Auth — cet item n'a plus lieu d'être tel quel |
| Nettoyage `virtual-tour/chat` (web) | ⚠️ À trancher | Route Anthropic dans `apps/web` probablement dead code depuis qu'ImmoVision360 (Ollama) est le produit de référence — confirmer puis supprimer ou rebrancher sur `apps/api/ai` |
| `GET /search` renvoie 500 en continu | ✅ Fait (2026-07-03) | Corrigé via `ada run hotfix`, étendu à tout le DTO `CreateDealDto` (6 champs désynchronisés du schéma, pas juste `promoteur`) + adaptation frontend (`raisedPct`→`raisedAmount`). Voir `docs/features/hotfix-search-deals-field-mismatch.md` |
| `trust proxy` non configuré | ⚠️ À trancher avant prod | Réserve de la revue du 2026-07-03 sur le rate limiting — sans configuration, le tracker IP est soit inopérant (tout le trafic anonyme derrière un même proxy), soit contournable via `X-Forwarded-For`. Dépend de l'infra de déploiement retenue (Vercel/Railway) |
| Health check `GET /` non exempté du throttling | ❌ Manquant | Ajouter `@SkipThrottle()` sur `app.controller.ts` — sinon un load balancer qui sonde `/` peut se prendre des 429 |
| Fallback `JWT_SECRET` en dur (`'fallback-secret'`) | ✅ Corrigé (2026-07-06, F4) | Remplacé par `config.getOrThrow('JWT_SECRET')` dans `auth.module`, `jwt.strategy`, `user-throttler.guard` → l'API refuse de démarrer si absent (plus de secret public devinable). Voir `docs/features/f4-env-vars-prod.md` |
| `GET /` renvoie 404 au lieu de "Hello World!" | ⚪️ Mineur | `app.e2e-spec.ts` (boilerplate Nest) échoue — endpoint racine jamais implémenté. À corriger ou à retirer le test si non pertinent |
| Double cast `as unknown as` dans `deals.service.ts:34` | ⚠️ À nettoyer | Cause racine ayant permis au DTO `CreateDealDto` de diverger du schéma sans erreur `tsc` (trouvé lors de la revue du hotfix search/deals du 2026-07-03). Maintenant que les noms concordent, `data: dto` devrait typer correctement sans cast |
| Isolation des tests e2e (rate limiter partagé) | ⚠️ Dette test infra | `throttling.e2e-spec.ts` timeout quand toute la suite e2e tourne ensemble — les nouveaux specs `search-hotfix`/`deals-hotfix` consomment une partie du quota du rate limiter global (60 req/min/IP, process Jest partagé). Pas une régression fonctionnelle. Pistes : limite de rate plus permissive en env de test, ou isoler `throttling.e2e-spec.ts` dans son propre run Jest |
| 2 erreurs TS préexistantes dans `apps/web` | ⚪️ Mineur | `src/app/pe/page.tsx:131` et `src/components/virtual-tour/HotspotDetailPanel.tsx:100` (`TS2322 ... not assignable to 'never'`) — détectées en vérifiant le hotfix du 2026-07-03, sans rapport avec celui-ci |
| Recherche de deals par nom de promoteur | ⚪️ Backlog produit | Jamais fonctionnelle (crashait). Si besoin confirmé, nécessite d'ajouter une relation Prisma `Deal.promoter → User`/`Promoter` et de l'inclure dans le `where.OR` de `search.service.ts` |
| Mutations `tours.controller.ts` non authentifiées | ✅ Fait (2026-07-03) | `JwtAuthGuard` posé sur les 3 mutations d'édition, `createSession` laissé public à raison. Voir `docs/features/hotfix-tours-broken-access-control.md`. Suivis créés ci-dessous (IDOR, auth partagée web/360) |
| IDOR sur les hotspots (authentifié ≠ autorisé) | ✅ Fait (2026-07-06) | `tours.service.ts` vérifie désormais la chaîne de propriété Room → VirtualTour → Listing → `ownerId` avant chaque mutation (`createHotspot`/`updateHotspot`/`deleteHotspot`) ; un non-propriétaire non-ADMIN reçoit 403. Couvert par `test/tours-idor.e2e-spec.ts`. Voir `docs/features/security-fix-tours-idor-360-xss.md` |
| Pas de session partagée `apps/web` ↔ `apps/360` | ⚠️ Architecture à concevoir | Origines différentes, `localStorage` non partagé — l'éditeur `apps/360` ne peut pas obtenir de JWT sans qu'un utilisateur le pose manuellement. Nécessite un SSO ou domaine commun pour être utilisable en prod |
| `dangerouslySetInnerHTML` potentiellement XSS | ✅ Fait (2026-07-06) | Le contenu du guide ARIA (réponses Ollama + saisie utilisateur) est désormais sanitisé via `apps/360/src/lib/sanitize.ts` (DOMPurify, allowlist `span/b/strong/em/i/br` + `class`) avant injection dans `page.tsx` et `mobile/page.tsx`. Voir `docs/features/security-fix-tours-idor-360-xss.md` |
| Exposition `address`/`features` sur la route publique de tour | ⚠️ À valider produit | `TourResponseDto.listing` renvoie l'adresse exacte et un champ `features` fourre-tout à un visiteur anonyme sur `GET /tours/listing/:id/public`. Décision produit à prendre : champs à restreindre ou non |
| `apps/web/src/app/pe/page.tsx:131` erreur TS | ✅ Fait (2026-07-03) | Cause : `NAV_ITEMS` typait `icon: React.ElementType` (union trop large), TS réduisait `className` à `never` sur le JSX. Fix : interface `NavEntry` dédiée avec `icon: LucideIcon`. `npm run build` passe désormais |

---

## Infrastructure

| Tâche | Priorité | Notes |
|-------|----------|-------|
| Supabase Storage pour les images | ✅ Fait (2026-07-05) | `StorageService` générique + buckets (`kyc-documents` privé, `listings`/`profiles` publics à créer côté dashboard) ; branché sur l'upload KYC. Photos d'annonces = C1 (réutilisera le service). Voir `docs/features/f1-supabase-storage.md` |
| Appliquer `prisma/extensions.sql` | ✅ Fait (2026-07-03) | Exécuté sur la base Supabase distante, vérifié via `psql` (`pg_extension`). Fichier désormais tracké. Voir `docs/features/a5-postgres-extensions.md` |
| CI/CD GitHub Actions | ✅ Fait (2026-07-06) | `ci.yml` (paths-filter par app → lint/build/test, gate `ci-ok`) + `deploy.yml` (Vercel web+360, Railway api, skippable si secrets absents). Lint **bloquant** sur les 3 apps (dette résorbée, voir `docs/features/lint-debt-cleanup.md`), e2e non lancés en CI (Supabase distante). Voir `docs/features/f2-cicd-github-actions.md` |
| Dette lint globale (api/web/360) | ✅ Fait (2026-07-06) | `npm run lint` = 0 erreur sur les 3 apps ; refactors sans désactivation de règles (useSyncExternalStore, statut/valeur dérivés, config `_`/tests). `continue-on-error` retirés de la CI. Voir `docs/features/lint-debt-cleanup.md` |
| Variables d'env production | ✅ Fait (2026-07-06) | Inventaire canonique des 3 apps + `.env.example` par app (360 créé). **Fix sécurité `JWT_SECRET`** ci-dessous. Aucune réf obsolète `ANTHROPIC_API_KEY`/`NEXTAUTH_SECRET`. Voir `docs/features/f4-env-vars-prod.md` |
| Rate limiting API (NestJS Throttler) | Moyenne | `@nestjs/throttler` sur les endpoints publics, notamment `POST /ai/chat` |
| ~~RBAC par rôle~~ | ✅ Fait | Doublon — voir tableau ci-dessus |
| Logs structurés (Pino) | ✅ Fait (2026-07-06, F3) | `nestjs-pino` sur apps/api : logs JSON par requête (méthode/url/statut/durée + userId si authentifié, redact auth/cookie, silent en test). Plus aucun `console.*`. Voir `docs/features/f3-monitoring-sentry-pino.md` |
| Monitoring (Sentry) | ✅ Fait (2026-07-06, F3) | Sentry sur les 3 apps, init **conditionnelle sur DSN** (dégradation propre) : apps/api (`instrument.ts` + `SentryGlobalFilter`), apps/web + apps/360 (`@sentry/nextjs` : instrumentation client/serveur + `onRequestError`). `withSentryConfig` (source maps) = étape prod optionnelle. Voir `docs/features/f3-monitoring-sentry-pino.md` |
| Docker-compose complet (web+api+360+Ollama) | ✅ Fait (2026-07-09) | 5 services (`ollama` + `ollama-init` pull/skip qwen2/llama3/deepseek-r1, `api` 3001, `web` 3000, `tour360` 3002). Lockfiles `apps/api` + `apps/web` régénérés (désync Pino/estraverse corrigée) → Dockerfiles repassés sur `npm ci` ; `apps/360` reste sur `npm install` (membre workspace sans lock local). `docker compose build` + `up` OK : web/api/360 répondent, CORS multi-origines (3000+3002) validé, DB Supabase atteinte. Voir `docs/features/docker-compose-full-stack.md` |

---

## Récapitulatif

Mis à jour le 2026-07-03 après audit du code réel + correction cartes (Mapbox, pas Leaflet) — `apps/360` n'était pas compté dans les sprints d'origine (il vit dans son propre repo/app, hors scope de ce roadmap marketplace).

| Sprint | Items | Effort estimé |
|--------|-------|---------------|
| ✅ Sprint 1 | 5/5 terminés | — |
| Sprint 2 | 5 items | ~12h |
| Sprint 3 | 5 items | ~23h |
| Sprint 4 | 5 items (+ migration Mapbox) | ~17h |
| Backend | 6 items restants (1 fait, 1 obsolète retirés, 2 ajoutés : RBAC + nettoyage chat) | ~12h |
| Infra | 8 tâches | ~11h |
| **Total restant** | **29 items** | **~75h** |

**Hors scope de ce chiffrage :** `apps/360` (éditeur ImmoVision360) — scaffold avancé et fonctionnel (hotspots, floor plan, suggestions IA Ollama, vue mobile), pas encore audité item par item vis-à-vis de `ImmoVision_VirtualTour_NLP.pdf`. À faire dans un roadmap dédié si besoin.

---

## Epic D — en cours (2026-07-03/04)

| Tâche | Statut | Notes |
|---|---|---|
| D1 — Dashboard PE complet | ✅ Fait | Voir `docs/features/d1-pe-dashboard.md` |
| Snapshot portfolio idempotent/à delta | ⚪️ Backlog | Actuellement un `PortfolioSnapshot` est inséré à chaque appel de `GET /investments/portfolio-summary` — borné par le rate limiter (60/min/user) mais pas idéal à grande échelle |
| D2 — Page détail deal `/pe/[id]` | ✅ Fait | Voir `docs/features/d2-deal-detail-page.md` |
| Peupler le breakdown score IA (locationScore/valuationScore/promoterScore/marketRiskScore) | ⚪️ Backlog | Colonnes ajoutées en D2, jamais peuplées (ni seed ni DTO création deal) — la section breakdown de `/pe/[id]` est dormante tant que ces données n'existent pas |
| D3 — Modal souscription "Investir" | ✅ Fait | Voir `docs/features/d3-investment-subscription.md` — correctif overfunding critique inclus |
| Idempotence serveur sur POST /investments | ⚪️ Backlog | Pas de header Idempotency-Key — un retry réseau peut créer un double engagement. À traiter avant intégration paiement réelle |
| D4 — Flow KYC investisseur | ✅ Fait | Voir `docs/features/d4-kyc-flow.md` — correctif REJECTED-vs-PENDING inclus |
| Traçabilité admin sur review KYC (`reviewedBy`) | ✅ Fait | `KycDocument.reviewedBy` (FK `User`) renseigné à chaque review, exposé côté admin et masqué côté investisseur — voir `docs/features/d4-kyc-reviewed-by.md` |
| Upload fichier KYC réel (Supabase Storage) | ✅ Fait (2026-07-05) | `POST /kyc/documents/upload` → bucket privé `kyc-documents`, URL signée 15 min, `storagePath` persisté. Voir `docs/features/f1-supabase-storage.md` |
| D5 — Documents deal | ✅ Déjà satisfaite par D2 | Aucun code nécessaire — voir `IMPLEMENTATION_STRATEGY.md` |

## Epic E — Estimation gratuite (P2)

| Tâche | Statut | Notes |
|---|---|---|
| E1 — Backend `POST /ai/estimate` + `/ai/estimate/lead` | ✅ Fait (2026-07-06) | Estimation ad hoc (ville/type/surface/pièces/état) + capture lead `ContactRequest` source=ESTIMATE. Voir `docs/features/e1-estimate-backend.md` |
| E1 — Frontend page publique `/estimate` | ✅ Fait (2026-07-06) | Form (autocomplete Mapbox), fourchette + disclaimer, cas `insufficient` honnête, capture lead, lien Navbar « Estimer ». `EstimateForm` + `estimateApi`. 6 tests. Voir `docs/features/e1-estimate-frontend.md` |
| E1 — Rebranch C3 étape 5 sur `POST /ai/estimate` | ✅ Fait (2026-07-06) | `StepPrice` remplace l'heuristique client par l'endpoint réel. 6 tests. Voir `docs/features/e1-estimate-frontend.md` + `c3-agent-listing-wizard.md` |
