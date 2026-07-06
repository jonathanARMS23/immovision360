# ImmoVision — Stratégie d'implémentation (version complète)

Découpage senior IT : Epics → Features → micro-tâches, chacune taggée avec la commande `ada` à lancer ("notre AI engineering loop" — pipeline DAG multi-agents du profil ADA `claude-pro`).
Sources : audit code du 2026-07-03 (`ROADMAP.md`, `CLAUDE.md`), specs d'origine, bundle Claude Design (`/Users/jonathanarms/Documents/ARMS/ImmoVision/immovision/project/`, hors `iv-virtualtour.jsx` — couvert par ImmoVision360).

---

## 0. Méthode d'exécution

### Pipelines ADA disponibles et quand les utiliser
| Pipeline | Phases | Usage ici |
|---|---|---|
| `feature` | schema(db) → specs(tester) → backend(nestjs) → frontend(nextjs) → coverage → review → deploy | Feature full-stack avec impact DB. Flags : `--api-only` (skip frontend), `--no-deploy` (skip staging) |
| `bug-fix` | diagnostic → fix → régression → review | Corriger un comportement existant cassé |
| `hotfix` | diagnostic → fix → review → deploy direct | Urgent prod, pas de TDD complet |
| `db-migrate` / `data-migration` | generate → apply (avec rollback plan) | Migration schema seule, sans code applicatif |
| `api-design` | contrat → validation → doc | Avant d'implémenter un nouvel endpoint ambigu |
| `perf-audit` / `security-audit` | audit ciblé | Epic A (hygiène technique) |
| `mobile` | schema → backend → mobile → coverage → review | Si app React Native démarrée (hors scope actuel) |

Commande générique : `ada run feature "<description complète de la feature, contexte inclus>"` (ou `ada run "<description>"` qui route auto vers pipeline si détecté, sinon force avec `--pipeline feature`).

### ⚠️ Point de blocage à lever avant de lancer la boucle en masse
`ada status` signale **hooks non câblés** (Stop/PreToolUse/PostToolUse) pour le profil actif → le tracking des runs (`ada resume`, complétion) restera "figé". `ada doctor` ne détecte pas ce problème (checks fichiers OK), donc c'est probablement `settings.json` du profil qui n'a pas les hooks enregistrés.

**Décision (2026-07-03) : on procède en mode pilote.** Feature pilote choisie : **A4 (rate limiting)** — petite, sans ambiguïté, purement backend. On lance `ada run feature` dessus, on vérifie que `ada resume` reflète bien sa progression, puis on enchaîne sur le reste de l'Epic A si le tracking fonctionne (sinon on pilote manuellement via ce doc + `ROADMAP.md`, sans dépendre de `ada resume`).

### Décisions actées suite aux questions du 2026-07-03
- **A1 tranché : on retire le viewer web, pas de rebranchement Ollama.** Le CTA "Visite virtuelle" sur `/listings/[id]` redirige directement vers `apps/360` (port 3002) au lieu de garder un viewer dupliqué dans `apps/web`. Détail mis à jour dans la fiche A1 ci-dessous.
- **Epic E (`/estimate`) spécifié : outil grand public d'estimation gratuite, lead-gen, même moteur IA que B5/B6.** Détail dans la fiche E1 ci-dessous.

### Priorités
- **P0** — dette technique / sécurité / code mort. À faire avant d'empiler de nouvelles features dessus.
- **P1** — cœur de la "version complète" (déjà specifié, attendu par le business plan/design).
- **P2** — polish issu du mockup Claude Design, valeur perçue mais non bloquant.

### Documentation
Chaque feature terminée suit la convention déjà actée : `docs/features/<slug>.md` + case cochée dans `ROADMAP.md` (voir mémoire `feedback-immovision-feature-docs`).

---

## EPIC A — Hygiène technique & fondations (P0)

### A1. Retirer le viewer de visite virtuelle dupliqué dans apps/web — ✅ Fait (2026-07-03)
- [x] Viewer web supprimé (page, route Anthropic, composants, lib, types) + dépendances Anthropic/R3F/Three.js retirées
- [x] Nouvelle route publique `apps/360/tour/[listingId]` créée (lecture seule), CTA de `/listings/[id]` rebranché dessus via `NEXT_PUBLIC_TOUR360_URL`
- [x] Endpoint API dédié `GET /tours/listing/:listingId/public` (404 si tour non `PUBLISHED`), distinct de l'endpoint éditeur
- Run ADA : `bug-fix-retirer-le-viewer-de-visite-vi-20260703-1540` — COMPLETED, 4 phases. Détail : `docs/features/a1-remove-duplicated-tour-viewer.md`.
- Items ROADMAP #7/#8/#9/#14 (polish viewer web) abandonnés — responsabilité d'`apps/360` désormais, hors périmètre de ce document.
- Suivis ajoutés au `ROADMAP.md` : mutations `tours.controller.ts` non authentifiées (Broken Access Control A01), exposition `address`/`features` à valider produit.

### A2. Migration cartes Leaflet → Mapbox — ✅ Fait (2026-07-03)
- [x] `components/map/MapboxListingsMap.tsx` créé (remplace `LeafletMap.tsx`/`ListingsMap.tsx`, supprimés), branché sur `/search`. Rien à faire côté home (pas de module carte construit là pour l'instant).
- [x] Clustering dynamique, style light/dark, `NEXT_PUBLIC_MAPBOX_TOKEN`
- [x] Nouvelle infra de test Vitest+RTL pour `apps/web` (n'existait pas), 21 tests
- Run ADA : `feature-migrer-les-composants-carte-de-20260703-1642` — COMPLETED (deploy skippé, pas de CI/CD encore). Détail : `docs/features/a2-mapbox-migration.md`.
- **Découverte importante en cours de route** : `npm run build` d'`apps/web` échoue à cause d'une erreur TS préexistante (`pe/page.tsx:131`) — élevée en priorité dans `ROADMAP.md`, bloque tout déploiement de la marketplace.
- [ ] Heatmap prix (item #20 `ROADMAP.md`) reste à faire, dépend de cette migration désormais disponible.

### A3. RBAC par rôle — ✅ Fait (2026-07-03)
- [x] `RolesGuard` + décorateur `@Roles(...)` réutilisable, générique (documenté)
- [x] Appliqué sur `POST /deals` (ADMIN) — premier cas d'usage réel
- [ ] Futurs endpoints agent (`GET /agent/listings`, Epic C) et PE (KYC-vérifié) : à appliquer au fur et à mesure de leur création, pas rétroactivement
- Run ADA : `feature-ajouter-un-rolesguard-nestjs-g-20260703-2040` — COMPLETED. Détail : `docs/features/a3-rbac-roles-guard.md`.
- Effet de bord corrigé en route : 5 tests de validation `deals` cassés par l'ajout du guard (token de test sans rôle explicite) — réparés, pas laissés en échec.

### A4. Rate limiting — ✅ Fait (2026-07-03, feature pilote de la boucle ADA)
- [x] `@nestjs/throttler` sur `POST /ai/chat` (10 req/min/user) et endpoints publics (60 req/min/IP global)
- Run ADA : `feature-installer-nestjs-throttler-lim-20260703-1052` — COMPLETED, 5 phases (schema→specs→backend→coverage→review), revue finale APPROUVÉ AVEC RÉSERVES. Détail complet : `docs/features/rate-limiting-ai-chat.md`.
- **Validation de la boucle :** le tracking `run.js next/start/done` a fonctionné correctement de bout en bout malgré l'avertissement `ada status` sur les hooks non câblés (ce warning concerne un sous-système différent — l'interface ada-api/dashboard, pas le state-machine de pipeline). **On peut enchaîner sur le reste de l'Epic A avec ce même protocole.**
- Réserves issues de la revue → ajoutées comme items séparés dans `ROADMAP.md` (trust proxy, SkipThrottle health check, fallback JWT_SECRET) + bug annexe détecté (`promoteur`/`promoterId` dans `search.service.ts`, `GET /search` casse en 500).

### A5. Appliquer/vérifier `prisma/extensions.sql` — ✅ Fait (2026-07-03)
- [x] Exécuté sur la base Supabase distante (confirmé avec Jonathan avant action — première opération de la session sur infra partagée). Vérifié via `psql` : `uuid-ossp` (1.1), `pg_trgm` (1.6), `unaccent` (1.1), `postgis` (3.3.7), `vector` (0.8.0) tous actifs.
- [x] Fichier ajouté au suivi git.
- Détail : `docs/features/a5-postgres-extensions.md`.

### A6. Endpoints manquants identifiés en audit — ✅ Fait (2026-07-03)
- [x] `GET /listings/saved` (hydrate le store au login/après auth)
- [x] `GET /listings/:id/similar` (même ville, prix ±20%, branché sur la section déjà maquettée)
- Run ADA : `feature-ajouter-get-listings-saved-ret-20260703-2111` — COMPLETED. Détail : `docs/features/a6-saved-similar-listings.md`.

---

## Epic A — terminé (2026-07-03)

A1, A2, A3, A4, A5, A6 tous complétés via la boucle ADA, chacun documenté dans `docs/features/`. 3 hotfixes traités en route (crash `GET /search`, mutations tours non authentifiées, build `pe/page.tsx` cassé) + 1 tentative d'injection de prompt détectée et neutralisée (`apps/web/AGENTS.md`/`CLAUDE.md`). Voir `ROADMAP.md` pour le detail des items de suivi ouverts (IDOR sur les tours, session partagée web/360, fallback JWT_SECRET).

**Prochaine étape recommandée :** Epic D (Private Equity investisseur) — le plus gros apport du mockup Claude Design, cœur de la proposition de valeur différenciante. Epic C (espace agent) en parallèle si le rythme le permet.

---

## EPIC B — Marketplace grand public (P1)

### B1. Lightbox galerie photos — ✅ Fait (2026-07-05)
ROADMAP #6. Livré en agent solo frontend (pas de phase backend). `components/listings/PhotoLightbox.tsx` : nav clavier ←/→, swipe mobile, zoom 1×–3× + pan, fermeture Échap/backdrop/✕, `prefers-reduced-motion`, 12 tests Vitest+RTL. Doc : `docs/features/b1-photo-lightbox.md`.

### B2. Recherche NLP → filtres structurés ✅ (2026-07-06, backend + frontend)
ROADMAP #10, enrichi par le mockup (barre NLP sur home + search, cycling placeholder, badge "Recherche IA activée").
- [x] Backend : parsing NLP de la requête libre → `ParsedSearchQuery` (heuristique déterministe + Ollama additif si ville non trouvée). `GET /search?q=` enrichi d'un champ `filters` (fallback substring intégral si aucun signal) + nouvel endpoint `GET /search/parse?q=`. Voir `docs/features/b2-nlp-search-parsing-backend.md`.
- [x] Frontend : placeholder cyclique (home), badge « Recherche IA activée », chips des filtres détectés (via `GET /search/parse`) retirables individuellement, injection dans le store (`parsedFilters`). Correction d'un bug latent (le submit home injecte désormais la query dans le store — `/search` ignorait l'URL). Hook `useNlpParse`, helpers purs `lib/nlp-search.ts`, composant `DetectedFilterChips`. 20 tests Vitest (136 au total). Voir `docs/features/b2-nlp-search-parsing-frontend.md`.
- **Décision d'archi :** le backend reste le parseur unique ; le frontend affiche `ParsedSearchQuery` et, au retrait d'un chip, reconstruit une requête textuelle reparsée côté serveur (`stringifyParsed`). La `query` est l'état pilote, `parsedFilters` la couche d'affichage/édition.
- **Effort réel :** ~2h (frontend ; backend livré séparément).

### B3. Vue Liste/Split/Carte sur /search ✅ (2026-07-05)
3 modes sur `/search` : liste pleine largeur, split 54/46, carte plein écran (liste flottante en overlay). Toggle persisté en `localStorage` (`iv_view_mode`), transition inter-modes respectant `prefers-reduced-motion` (B11), a11y (`role=group` + `aria-pressed`). `MapboxListingsMap` réutilisé tel quel. Voir `docs/features/b3-search-view-modes.md`.
- **Effort :** ~5h · **Dépend de :** A2 (Mapbox) · **Commande :** `ada run feature "Ajouter un toggle de vue Liste / Split / Carte sur /search, réutilisant MapboxMap pour les modes split et carte" --api-only`

### B4. Heatmap carte ✅ (2026-07-05)
= ROADMAP #20. Couche native Mapbox `type: 'heatmap'` (source non clusterisée `listings-heat` pondérée par prix, rampe vert→rouge) coexistant avec le clustering A2. Prop `showHeatmap` sur `MapboxListingsMap`, toggle « Prix » affiché uniquement en vue carte/split (B3), légende gradient, dark mode. Voir `docs/features/b4-price-heatmap.md`.

### B5. Analyse de marché IA enrichie (detail annonce) ✅ (2026-07-06)
ROADMAP #18 + mockup : sparkline 12 mois, prix/m² vs moyenne quartier, délai de vente moyen, **rendement locatif estimé** (nouveau).
- [x] Backend : `GET /listings/:id/market-analysis` (estimation+fourchette, rendement, délai, comparables, prix/m² quartier, sparkline synthétique `syntheticPriceHistory:true`, persistance `ai.PriceEstimate`). Voir `docs/features/b5-ai-market-analysis-backend.md`.
- [x] Frontend `components/listings/AIMarketAnalysis.tsx` (section sous la description : sparkline 12 mois SVG avec mention « Données indicatives » si synthétique + rendement + délai + comparables + prix/m² quartier), consommant `listingsApi.getMarketAnalysis`. Masquage silencieux si l'API échoue. 9 tests. Voir `docs/features/b5-frontend-market-analysis.md`.
- **Effort :** ~5h · **Commande :** `ada run feature "Section Analyse de marché IA sur /listings/[id] : sparkline prix 12 mois, comparaison prix/m² quartier, délai de vente moyen, rendement locatif estimé, en s'appuyant sur le modèle ai.PriceEstimate existant"`

### B6. Widget estimation IA (fair value) ✅ (2026-07-06)
Nouveau du mockup — badge "Estimation IA : X€, juste prix / opportunité / sur-évalué" avec range slider, en sidebar.
`components/listings/FairValueWidget.tsx` : badge dérivé de `estimateVerdict` (under→Opportunité / fair→Juste prix / over→Sur-évalué), range slider positionnant le prix affiché dans `[low, high]` (fonction pure `sliderPositionPct` testée), confiance. Consomme `GET /listings/:id/market-analysis` (B5) via `listingsApi.getMarketAnalysis` ; types `MarketAnalysis` complets ajoutés à `lib/api.ts`. **Sparkline volontairement non incluse** (relève du bloc B5 frontend — donnée synthétique à signaler). Masquage silencieux si l'API échoue (pas de donnée factice). Design system + `prefers-reduced-motion`. 12 tests. Voir `docs/features/b6-fair-value-widget.md`.
- **Effort :** ~3h · **Dépend de :** B5 (même source de données) · **Commande :** `ada run feature "Widget d'estimation IA dans la sidebar de /listings/[id] (fair value + badge sous/juste/sur-évalué), réutilisant la donnée de prix estimé de B5" --api-only`

### B7. Formulaire d'offre inline — ✅ fait (2026-07-05)
Nouveau du mockup — sur la sidebar detail, "Faire une offre" déplie un champ montant pré-rempli + envoi (au lieu d'un modal séparé).
Livré : composant dédié `components/listings/InlineOfferForm.tsx` (déplié inline, montant pré-rempli à 96 % du prix, coordonnées + validation, états succès/erreur), branché sur la sidebar de `/listings/[id]` pour les biens en Vente uniquement.
**Constat backend :** aucun `TransactionModule`/table `Offer`/`Transaction` n'existe. L'offre est persistée comme un `ContactRequest` (lead) enrichi d'un champ `offerAmount Decimal?` (migration `20260705120000_contact_request_offer_amount`), via un nouvel endpoint public `POST /listings/:id/offer`. Réutilisation plutôt que duplication, conforme au schema existant.
Tests : unit `listings.service.spec.ts` (4), e2e `listings-offer.e2e-spec.ts` (5), Vitest+RTL `InlineOfferForm.test.tsx` (6). Doc : `docs/features/b7-inline-offer-form.md`.

### B8. Card agent enrichie (vérifié + rating + délai de réponse) — ✅ fait (2026-07-05)
Livré : composant dédié `components/listings/AgentCard.tsx` remplaçant le bloc agent hardcodé (« Marie Aubert ») de la sidebar `/listings/[id]`. Badge « vérifié », note moyenne + nb d'avis, nombre de ventes, délai de réponse moyen.
**Décision schema :** le modèle `AgentProfile` (schema `public`) existait déjà avec `rating?`, `reviewCount`, `listingCount`, `isVerifiedPro`. Réutilisé plutôt que d'ajouter des colonnes à `User`. Ajout additif minimal de 2 champs manquants : `salesCount Int @default(0)` (≠ `listingCount`) et `avgResponseMinutes Int?` (migration `20260705130000_agent_profile_sales_response`). `GET /listings/:id` inclut désormais `owner` + `agentProfile` (select restreint aux champs publics).
**Aucune fausse donnée :** note masquée si `rating` null, ventes masquées si 0, délai masqué si null ; fallback générique si aucun agent.
Tests : e2e `listings-agent.e2e-spec.ts` (2), Vitest+RTL `AgentCard.test.tsx` (9). Doc : `docs/features/b8-agent-card-enriched.md`.

### B9. ~~Polish viewer visite virtuelle (web)~~ — abandonné
ROADMAP #7, #8, #9, #14 sont retirés du périmètre marketplace suite à la décision A1 (viewer supprimé, redirection vers `apps/360`). Si ce polish (bottom sheet mobile, skeletons, barre de progression du tour guidé, prompt adaptatif au profil) est encore souhaité, il doit être réévalué **dans `apps/360`**, hors périmètre de ce document (voir "Hors scope" en fin de `ROADMAP.md`).

### B10. ~~Empty states illustrés~~ — ✅ fait (2026-07-05)
ROADMAP #16. **Commande :** `ada run feature "EmptyState réutilisable (illustration + titre + CTA contextuel) pour /search sans résultat, /pe sans deals, favoris vides, profil sans investissements" --api-only`
Livré : `components/ui/EmptyState.tsx` (6 illustrations SVG inline, dark-mode via tokens), branché sur `/search` (0 résultat), `/pe` (0 deals + portefeuille vide) et nouvelle page `/favorites` (aucune vue favoris n'existait auparavant). Tests Vitest+RTL. Voir `docs/features/b10-empty-states.md`.

### B11. `prefers-reduced-motion` global ✅
ROADMAP #17. Livré en agent solo frontend. Règle globale `@media (prefers-reduced-motion: reduce)` dans `apps/web/src/app/globals.css` neutralisant animations/transitions décoratives (`fadeSlideUp`, `shimmer`, `pulse`, `spin`, `drop-in`, `scale-in`, `.reveal`, `animate-ping`, `animate-bounce`…) : durées ~0, boucles à 1 itération, `scroll-behavior:auto`. Les éléments atterrissent sur leur état final (opacity 1, sans offset) et restent visibles/utilisables. `PhotoLightbox` respectait déjà la préférence côté JS (`matchMedia`). **Pas de viewer Three.js/panorama dans `apps/web`** (retiré le 2026-07-03, CTA visite → `apps/360`) : aucun auto-rotate à couper côté web. 2 tests Vitest ajoutés. Doc : `docs/features/b11-prefers-reduced-motion.md`.

### B12. Micro-interactions du mockup (P2, polish) ✅ (2026-07-06)
Tilt 3D sur ListingCard au survol, hero parallax homepage, transitions de page 220ms fade+slide.
Livré en agent solo frontend. Nouveau hook partagé `hooks/usePrefersReducedMotion.ts` (coupe la
motion pilotée par JS, que le CSS global de B11 ne peut pas neutraliser). Hero parallax scroll
(rAF-throttlé, `translate3d … scale(1.08)`) dans `HeroSection`. Tilt 3D de `ListingCard` (déjà
présent) désormais désactivé sous reduced-motion côté JS. Transitions de page fade+slide 220ms via
`app/template.tsx` + Framer Motion (**déjà** dépendance, aucune lib ajoutée), bypass total sous
reduced-motion. 8 tests Vitest ajoutés (85 verts au total). Doc : `docs/features/b12-homepage-microinteractions.md`.
- **Effort réel :** ~2h · Fichiers : `hooks/usePrefersReducedMotion.ts`, `app/template.tsx` (nouveaux),
  `components/home/HeroSection.tsx`, `components/listings/ListingCard.tsx` (modifiés).

---

## EPIC C — Espace Agent professionnel (P1, non démarré)

### C1. Backend agent — ✅ Fait (2026-07-05)
- [x] `GET /agent/listings` (biens de l'agent connecté, RBAC `AGENT`/`ADMIN`, tous statuts) — `AgentController`.
- [x] `POST /listings/photos` (upload multipart → bucket public `listings` → URLs publiques) + `POST /listings` réécrit (mapping DTO→modèle correct, `ownerId` dérivé du JWT).
- Voir `docs/features/c1-agent-backend.md`. Tests : unit ListingsService + e2e `agent-listings.e2e-spec.ts` (5 suites listings vertes).
- **Dépendait de :** F1 (Storage, ✅). Débloque C2 (dashboard `/agent`) et C3 (publication `/agent/new`).

### C2. Dashboard agent `/agent` ✅ (2026-07-05)
ROADMAP #11. Guard rôle `AGENT|ADMIN`, KPIs **données réelles uniquement** (annonces actives, brouillons, vues cumulées), table `GET /agent/listings` (tous statuts, DRAFT badgé), CTA « Publier une annonce » → `/agent/new` (C3). `agentApi` ajouté à `lib/api.ts`. **Leads reçus / taux de réponse omis** (pas d'endpoint agent qui agrège `ContactRequest` — écart documenté). Voir `docs/features/c2-agent-dashboard.md`.
- **Effort :** ~5h · **Dépend de :** C1 · **Commande :** `ada run feature "Page /agent : dashboard avec KPIs (annonces actives, vues, leads, taux de réponse), table des annonces de l'agent, CTA Publier une annonce"`

### C3. Assistant publication annonce `/agent/new` ✅ (2026-07-06)
ROADMAP #12. 6 étapes (type transaction, localisation+carte, caractéristiques, photos drag&drop, prix+estimation IA, récap+publication).
Wizard `components/agent/ListingWizard/` + `useAgentGuard` (AGENT|ADMIN) + `lib/geocode.ts` (Mapbox Geocoding). Photos via `agentApi.uploadPhotos`, création via `agentApi.createListing` (brouillon/publication). **Écart étape 5 — ✅ résolu (2026-07-06, E1)** : `StepPrice` appelle désormais l'endpoint réel `POST /ai/estimate` (même moteur que B5) au lieu de l'heuristique client ; cas `insufficient`/échec API honnêtes. 17 tests + 6 (StepPrice). Voir `docs/features/c3-agent-listing-wizard.md`.
- **Effort :** ~8h · **Dépend de :** A2 (Mapbox pour l'étape localisation), B5/B6 (estimation IA réutilisable) · **Commande :** `ada run feature "Assistant de publication d'annonce en 6 étapes sur /agent/new : type, localisation (carte Mapbox), caractéristiques, photos drag&drop réordonnables, prix + estimation IA, récapitulatif et publication"`

---

## EPIC D — Private Equity investisseur (P1) — plus gros apport du mockup

### D1. Dashboard PE complet — ✅ Fait (2026-07-03/04)
- [x] Migration Prisma : `PortfolioSnapshot`, `Investment.totalDistributed/activatedAt/exitedAt`, `DealUpdate` enum + `scheduledAt`/`amount` (données existantes préservées)
- [x] Backend : `portfolio-summary` étendu + `portfolio-history` + `upcoming-events` (nouveaux), isolation stricte par investisseur
- [x] Frontend : KPIs, graphe NAV (avec état "historique en cours de constitution"), timeline événements, répartition du portefeuille, table investissements — tous branchés sur données réelles, aucune fausse donnée en prod
- Run ADA : `feature-dashboard-investisseur-pe-comp-20260703-2201` — COMPLETED. Détail : `docs/features/d1-pe-dashboard.md`.
- Backlog issu de la revue : rendre le snapshot idempotent/à delta plutôt que systématique sur chaque GET.

### D2. Page détail deal `/pe/[id]` — ✅ Fait (2026-07-04)
- [x] Migration additive (4 colonnes breakdown score IA), `GET /deals/:id` étendu (documents filtrés isPublic, breakdown)
- [x] Page complète : hero, gauge, métriques, breakdown score (masqué si vide), onglets (Q&A reporté), CTA Investir désactivé (scope D3)
- Run ADA : `feature-page-pe-id-apps-web-hero-du-de-20260704-0854` — COMPLETED. Détail : `docs/features/d2-deal-detail-page.md`.

### D3. Modal souscription "Investir" → `POST /investments` — ✅ Fait (2026-07-04)
- [x] Modal branché + validation métier serveur ajoutée (rôle PE_INVESTOR, ticket min par deal, statut OPEN)
- [x] **Correctif critique en revue** : `raisedAmount` n'était jamais incrémenté nulle part — overfunding possible sans contrôle. Fix transactionnel avec verrou de ligne (`FOR UPDATE`), ferme la race condition.
- Run ADA : `feature-modal-de-souscription-investir-20260704-2132` — COMPLETED. Détail : `docs/features/d3-investment-subscription.md`.
- Backlog : idempotence serveur (Idempotency-Key) avant intégration paiement réelle.

### D4. Flow KYC investisseur — ✅ Fait (2026-07-05)
- [x] Module `kyc` (`POST /kyc/documents`, `GET /kyc/status`, `PATCH /kyc/documents/:id/review` admin) + `KycGuard` (recharge le statut depuis Prisma, jamais du JWT), branché sur `POST /investments`
- [x] Frontend : section KYC dans l'onglet Paramètres de `/pe`, `InvestModal` distinguant 403-rôle vs 403-KYC
- [x] **Correctif en revue** : auto-transition `VERIFIED→REJECTED` restreinte aux refus explicites d'un admin (sinon `PENDING`) ; `fileUrl` validé en `@IsUrl({protocols:['https']})`
- Run ADA : `feature-flow-kyc-investisseur-apps-api-20260704-2227` — COMPLETED. Détail : `docs/features/d4-kyc-flow.md`.
- [x] **Backlog traité** : champ `reviewedBy` (traçabilité admin AML/LCB-FT) — voir `docs/features/d4-kyc-reviewed-by.md`.
- [x] **Backlog traité** : vrai pipeline d'upload de fichier KYC (Supabase Storage, bucket privé + URL signée) — voir `docs/features/f1-supabase-storage.md` (F1).

### D5. Documents deal (téléchargement) — ✅ Déjà satisfaite par D2 (2026-07-04)
Constat lors du lancement de D5 : `GET /deals/:id` (D2) retourne déjà les documents filtrés `isPublic:true`, et l'onglet Documents de `/pe/[id]` (D2) affiche déjà la liste avec lien "Télécharger" fonctionnel. Un endpoint séparé `GET /deals/:id/documents` aurait été une pure duplication sans valeur ajoutée identifiée (pas de besoin de tracking/signed-URL à date) — aucun code écrit, D5 clôturée par constat plutôt que par du travail redondant.

---

## EPIC E — Page Estimation gratuite (P2, spécifié le 2026-07-03)

### E1. `/estimate` — outil grand public de lead-gen ✅ (2026-07-06, backend + frontend)
**Scope confirmé :** page publique, sans compte requis, dans l'esprit "Zestimate"/estimation SeLoger. L'utilisateur saisit une adresse + caractéristiques de base (type, surface, pièces, état) → estimation IA instantanée (fourchette de prix) → à la fin, capture email/téléphone en échange du rapport détaillé, transmis comme lead aux agents (cohérent avec le flux de revenus "courtage/data" des specs d'origine). **Réutilise le même moteur que B5/B6** (`ai.PriceEstimate`), sans nécessiter de `Listing` existant en base — l'estimation se fait sur une saisie ad hoc.
- [x] Backend : endpoint public `POST /ai/estimate` (throttle 10/min) réutilisant `MarketAnalysisService.estimateAdHoc` (comparables ville+type, repli quartier, facteur d'état, Ollama borné). Voir `docs/features/e1-estimate-backend.md`.
- [x] Backend : capture du lead `POST /ai/estimate/lead` (throttle 5/min) → `ContactRequest` `source=ESTIMATE`, `listingId=null`, `metadata={input,estimate}`. Estimation recalculée serveur.
- [x] Frontend : page `/estimate` (`app/estimate/page.tsx` + `components/estimate/EstimateForm.tsx`) — form (autocomplete Mapbox via `lib/geocode`, type/surface/pièces/état), fourchette + disclaimer visible, cas `insufficient` honnête (pas de prix inventé), capture lead. `estimateApi` dans `lib/api.ts`. 6 tests.
- [x] Lien "Estimer" dans la `Navbar` → `/estimate` (remplace l'ancien `/search?type=estimer`).
- **Bonus :** rebranch C3 étape 5 (`StepPrice`) sur `POST /ai/estimate` (6 tests) — voir `docs/features/e1-estimate-frontend.md`.
- **Effort réel :** backend ~fait précédemment + frontend ~1 session · **Dépend de :** B5/B6 (moteur), A2 (Mapbox). Voir `docs/features/e1-estimate-frontend.md`.

---

## EPIC F — Infrastructure & Ops (P1/P2)

Repris de `ROADMAP.md`, inchangé sur le fond :
- [x] **F1. Supabase Storage — ✅ Fait (2026-07-05).** `StorageService` générique réutilisable (`apps/api/src/storage/`) + buckets (`kyc-documents` privé/URLs signées, `listings`+`profiles` publics à créer côté dashboard). Branché sur l'upload KYC réel (`POST /kyc/documents/upload`), ce qui referme aussi le backlog D4. Photos d'annonces sur `POST /listings` = **scope C1** (réutilisera le service tel quel). Voir `docs/features/f1-supabase-storage.md`.
- [x] **F2. CI/CD GitHub Actions — ✅ Fait (2026-07-06).** `ci.yml` (paths-filter par app → lint/build/test + gate `ci-ok`) et `deploy.yml` (Vercel web+360, Railway api, skippable si secrets absents). Lint non bloquant (dette lint préexistante), e2e non lancés en CI (Supabase distante). Voir `docs/features/f2-cicd-github-actions.md`.
- [x] **F3. Monitoring Sentry + logs Pino — ✅ Fait (2026-07-06).** Sentry sur les 3 apps (init conditionnelle sur DSN, dégradation propre) : apps/api `instrument.ts` + `SentryGlobalFilter`, apps/web + apps/360 `@sentry/nextjs` (instrumentation client/serveur + `onRequestError`). Logs Pino structurés sur apps/api (`nestjs-pino` : méthode/url/statut/durée + userId, redact, silent en test). `void bootstrap()` corrigé. Voir `docs/features/f3-monitoring-sentry-pino.md`.
- [x] **F4. Variables d'env prod — ✅ Fait (2026-07-06).** Inventaire canonique des 3 apps + `.env.example` par app (apps/360 créé). Fix sécurité `JWT_SECRET` (`getOrThrow` → throw au boot, plus de fallback). Aucune réf obsolète Anthropic/NextAuth. Voir `docs/features/f4-env-vars-prod.md`.

---

## Vue d'ensemble — ordre d'exécution recommandé

1. **Pilote (en cours)** : **A4** (rate limiting) lancée via `ada run feature` pour valider que la boucle ADA fonctionne bout en bout malgré les hooks non câblés — voir résultat consigné dans `docs/features/`.
2. **Epic A** en entier (fondations, y compris A1 — retrait du viewer dupliqué) — évite de construire du neuf sur du code mort ou non sécurisé.
3. **Epic B** (marketplace) et **Epic C** (agent) en parallèle si le rythme le permet — max 3 agents actifs par session selon la règle CLAUDE.md, donc en pratique : dérouler feature par feature, pas les deux epics simultanément sauf supervision rapprochée.
4. **Epic D** (PE) — le plus gros morceau, cœur de la proposition de valeur "Private Equity accessible".
5. **Epic E** (`/estimate`) — après B5/B6 et A2 dont elle dépend.
6. **Epic F** (infra) en continu, pas bloquant pour les autres epics.

**Total estimé : ~99h de travail agent**, réparti sur ~24 features individuelles (B9 abandonnée, E1 chiffrée à ~6h).
