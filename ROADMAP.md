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

### 6. Lightbox galerie photos
**Page :** `/listings/[id]`
**Spec :** DesignSpecs §4.3 — clic sur une miniature ou le compteur "1/N" → overlay plein écran avec navigation clavier (←/→), swipe mobile, zoom, fermeture Échap.
**Effort :** ~3h
**Fichiers :** `app/listings/[id]/page.tsx`, nouveau `components/listings/PhotoLightbox.tsx`

---

### 7. NLPGuidePanel → bottom sheet sur mobile
**Page :** `/virtual-tour/[id]`
**Spec :** VT §6.2 — sur écran < 768px, le panel latéral (380px) devient un bottom sheet draggable (hauteur 40vh → 80vh). Swipe up pour agrandir, swipe down pour réduire.
**Effort :** ~4h
**Fichiers :** `components/virtual-tour/NLPGuidePanel.tsx`, `app/virtual-tour/[id]/page.tsx`

---

### 8. Skeletons généralisés
**Pages :** PE dashboard, virtual tour (listing data), profil
**Spec :** DesignSpecs §2.8 — chaque zone async a son propre skeleton cohérent avec la mise en page finale (pas de spinner générique).
**Effort :** ~2h
**Fichiers :** `app/pe/page.tsx`, `app/virtual-tour/[id]/page.tsx`

---

### 9. GuidedTourProgress bar
**Page :** `/virtual-tour/[id]`
**Spec :** VT §5.1 — barre sticky en haut pendant le tour guidé : `Pièce X/N · [======   ] · [⏸ Pause] [⏭ Passer] [✕ Arrêter]`. Disparaît si `tourMode = false`.
**Effort :** ~2h
**Fichiers :** nouveau `components/virtual-tour/GuidedTourProgress.tsx`, `app/virtual-tour/[id]/page.tsx`

---

### 14. Adaptation profil dans le prompt NLP
**Page :** `/virtual-tour/[id]`
**Spec :** VT §3.4 — le `systemPrompt` doit adapter le ton selon le rôle de l'utilisateur connecté : `INVESTOR` → focus rendement/IRR/fiscalité ; `BUYER` → focus confort/voisinage/écoles ; non connecté → généraliste.
**Effort :** ~1h
**Fichiers :** `lib/virtual-tour-data.ts` (`buildSystemPrompt`), `app/virtual-tour/[id]/page.tsx`

---

## Sprint 3 — Features

### 10. NLP search parsing
**Page :** `/search` + Home (`/`)
**Spec :** DesignSpecs §3.1 — la barre de recherche NLP (`"3 pièces Paris 75011 < 500k"`) doit parser la requête en filtres (`city`, `rooms`, `priceMax`) et les injecter dans `searchFilters` via le store. Endpoint `GET /search?q=` déjà présent côté API.
**Effort :** ~3h
**Fichiers :** `components/listings/ListingFilters.tsx`, `store/app.store.ts`, `lib/api.ts`

---

### 11. Dashboard Agent (`/agent`)
**Page :** `/agent` (à créer)
**Spec :** DesignSpecs §5 — page réservée aux agents certifiés (`role: AGENT`). Affiche : mes annonces publiées, stats de vues, leads reçus, bouton "Publier une annonce". Garde `role === 'AGENT'` sinon redirect `/`.
**Effort :** ~5h
**Fichiers :** nouveau `app/agent/page.tsx`, `components/agent/`

---

### 12. Publication annonce multi-step (6 étapes)
**Page :** `/agent/new` (à créer)
**Spec :** DesignSpecs §5.2 — formulaire 6 étapes avec barre de progression :
1. Type de transaction (Vente / Location)
2. Localisation + carte
3. Caractéristiques (surface, pièces, DPE…)
4. Photos (drag & drop, ordre modifiable)
5. Prix + estimation IA
6. Récapitulatif + publication

**Effort :** ~8h
**Fichiers :** nouveau `app/agent/new/page.tsx`, `components/agent/ListingWizard/`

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

### 16. Empty states illustrés
**Pages :** `/search` (0 résultat), `/pe` (0 deals), favoris vides, profil sans investissements
**Spec :** DesignSpecs §2.9 — illustration SVG + titre + CTA contextuel. Pas de texte seul.
**Effort :** ~2h
**Fichiers :** nouveau `components/ui/EmptyState.tsx`, usages dans les pages concernées

---

### 17. `prefers-reduced-motion`
**Scope :** global
**Spec :** DesignSpecs §2.10 — toutes les animations (ping, pulse, slideIn, auto-rotate panorama, bounce dots) doivent respecter `@media (prefers-reduced-motion: reduce)`. Auto-rotate Three.js doit s'arrêter.
**Effort :** ~2h
**Fichiers :** `globals.css`, `components/virtual-tour/PanoramaScene.tsx`

---

### 18. Analyse de marché IA (listing detail)
**Page :** `/listings/[id]`
**Spec :** DesignSpecs §4.5 — section "Analyse IA" sous la description : estimation vs prix affiché (gauge +/-), rendement locatif estimé, délai de vente moyen du quartier, comparaison avec 3 biens similaires.
**Effort :** ~3h
**Fichiers :** `app/listings/[id]/page.tsx`, nouveau `components/listings/AIMarketAnalysis.tsx`

---

### 19. Migration cartes : Leaflet → Mapbox — ✅ Fait (2026-07-03)
`components/map/MapboxListingsMap.tsx` créé, `LeafletMap.tsx`/`ListingsMap.tsx` supprimés, branché sur `/search`. Rien à faire côté home (pas de module carte construit là). Voir `docs/features/a2-mapbox-migration.md`.

---

### 20. Heatmap prix sur la carte
**Page :** `/search` (vue carte + split)
**Spec :** DesignSpecs §3.5 — couche optionnelle sur la carte Mapbox montrant la densité de prix par zone géographique (rouge = cher, vert = accessible). Toggle bouton dans la barre de filtres.
**Effort :** ~4h
**Fichiers :** `components/map/MapboxListingsMap.tsx`, `components/map/PriceHeatmap.tsx`
**Dépend de :** item 19 (fait, débloqué)

---

## Backend (NestJS) — travaux restants

Corrigé le 2026-07-03 après audit du code réel (voir synthèse en tête de document).

| Endpoint | Statut | Notes |
|----------|--------|-------|
| `GET /listings/saved` | ✅ Fait (2026-07-03) | Hydrate le store au login/après auth. Voir `docs/features/a6-saved-similar-listings.md` |
| `GET /listings/:id/similar` | ✅ Fait (2026-07-03) | Branché sur la section déjà maquettée de `/listings/[id]` |
| `POST /investments` | ✅ Fait | Existe déjà (`investments` module) — reste à brancher le modal CTA deal côté front (`/pe/[id]`) |
| `GET /agent/listings` | ❌ Manquant | Biens de l'agent connecté (rôle AGENT) — pas de module agent dédié |
| `POST /listings` (images) | ⚠️ Partiel | `CreateListingDto` existe mais upload photos non géré (Supabase Storage) |
| Rate limiting NLP | ✅ Fait (2026-07-03) | `POST /ai/chat` 10 req/min/user + 60 req/min/IP global sur endpoints publics. Voir `docs/features/rate-limiting-ai-chat.md`. Réserves avant prod : trust proxy, SkipThrottle sur health check, fallback JWT_SECRET — ajoutées ci-dessous |
| RBAC par rôle | ✅ Fait (2026-07-03) | `RolesGuard` + `@Roles(...)` génériques, appliqué sur `POST /deals` (ADMIN). Voir `docs/features/a3-rbac-roles-guard.md` |
| ~~Webhook Supabase Auth~~ | ⚪️ Obsolète | Auth réelle = JWT + bcrypt custom, pas Supabase Auth — cet item n'a plus lieu d'être tel quel |
| Nettoyage `virtual-tour/chat` (web) | ⚠️ À trancher | Route Anthropic dans `apps/web` probablement dead code depuis qu'ImmoVision360 (Ollama) est le produit de référence — confirmer puis supprimer ou rebrancher sur `apps/api/ai` |
| `GET /search` renvoie 500 en continu | ✅ Fait (2026-07-03) | Corrigé via `ada run hotfix`, étendu à tout le DTO `CreateDealDto` (6 champs désynchronisés du schéma, pas juste `promoteur`) + adaptation frontend (`raisedPct`→`raisedAmount`). Voir `docs/features/hotfix-search-deals-field-mismatch.md` |
| `trust proxy` non configuré | ⚠️ À trancher avant prod | Réserve de la revue du 2026-07-03 sur le rate limiting — sans configuration, le tracker IP est soit inopérant (tout le trafic anonyme derrière un même proxy), soit contournable via `X-Forwarded-For`. Dépend de l'infra de déploiement retenue (Vercel/Railway) |
| Health check `GET /` non exempté du throttling | ❌ Manquant | Ajouter `@SkipThrottle()` sur `app.controller.ts` — sinon un load balancer qui sonde `/` peut se prendre des 429 |
| Fallback `JWT_SECRET` en dur (`'fallback-secret'`) | 🔴 Dette sécurité pré-existante | Remontée lors de la revue du rate limiting — si `JWT_SECRET` n'est pas défini en env, toute l'auth utilise un secret public devinable. Corriger : throw au boot si absent |
| `GET /` renvoie 404 au lieu de "Hello World!" | ⚪️ Mineur | `app.e2e-spec.ts` (boilerplate Nest) échoue — endpoint racine jamais implémenté. À corriger ou à retirer le test si non pertinent |
| Double cast `as unknown as` dans `deals.service.ts:34` | ⚠️ À nettoyer | Cause racine ayant permis au DTO `CreateDealDto` de diverger du schéma sans erreur `tsc` (trouvé lors de la revue du hotfix search/deals du 2026-07-03). Maintenant que les noms concordent, `data: dto` devrait typer correctement sans cast |
| Isolation des tests e2e (rate limiter partagé) | ⚠️ Dette test infra | `throttling.e2e-spec.ts` timeout quand toute la suite e2e tourne ensemble — les nouveaux specs `search-hotfix`/`deals-hotfix` consomment une partie du quota du rate limiter global (60 req/min/IP, process Jest partagé). Pas une régression fonctionnelle. Pistes : limite de rate plus permissive en env de test, ou isoler `throttling.e2e-spec.ts` dans son propre run Jest |
| 2 erreurs TS préexistantes dans `apps/web` | ⚪️ Mineur | `src/app/pe/page.tsx:131` et `src/components/virtual-tour/HotspotDetailPanel.tsx:100` (`TS2322 ... not assignable to 'never'`) — détectées en vérifiant le hotfix du 2026-07-03, sans rapport avec celui-ci |
| Recherche de deals par nom de promoteur | ⚪️ Backlog produit | Jamais fonctionnelle (crashait). Si besoin confirmé, nécessite d'ajouter une relation Prisma `Deal.promoter → User`/`Promoter` et de l'inclure dans le `where.OR` de `search.service.ts` |
| Mutations `tours.controller.ts` non authentifiées | ✅ Fait (2026-07-03) | `JwtAuthGuard` posé sur les 3 mutations d'édition, `createSession` laissé public à raison. Voir `docs/features/hotfix-tours-broken-access-control.md`. Suivis créés ci-dessous (IDOR, auth partagée web/360) |
| IDOR sur les hotspots (authentifié ≠ autorisé) | 🔴 Sécurité (OWASP A01, résiduel) | Le hotfix du 2026-07-03 exige un JWT valide mais ne vérifie pas que l'utilisateur est propriétaire du tour — n'importe quel compte peut modifier les hotspots de n'importe quel tour. `@CurrentUser()` déjà injecté dans `tours.controller.ts`, reste à vérifier la propriété dans `tours.service.ts` |
| Pas de session partagée `apps/web` ↔ `apps/360` | ⚠️ Architecture à concevoir | Origines différentes, `localStorage` non partagé — l'éditeur `apps/360` ne peut pas obtenir de JWT sans qu'un utilisateur le pose manuellement. Nécessite un SSO ou domaine commun pour être utilisable en prod |
| `dangerouslySetInnerHTML` potentiellement XSS | ⚠️ À auditer | `apps/360/src/app/page.tsx:430` — détecté lors de la revue du hotfix sécurité du 2026-07-03, préexistant, sans lien avec ce hotfix |
| Exposition `address`/`features` sur la route publique de tour | ⚠️ À valider produit | `TourResponseDto.listing` renvoie l'adresse exacte et un champ `features` fourre-tout à un visiteur anonyme sur `GET /tours/listing/:id/public`. Décision produit à prendre : champs à restreindre ou non |
| `apps/web/src/app/pe/page.tsx:131` erreur TS | ✅ Fait (2026-07-03) | Cause : `NAV_ITEMS` typait `icon: React.ElementType` (union trop large), TS réduisait `className` à `never` sur le JSX. Fix : interface `NavEntry` dédiée avec `icon: LucideIcon`. `npm run build` passe désormais |

---

## Infrastructure

| Tâche | Priorité | Notes |
|-------|----------|-------|
| Supabase Storage pour les images | Haute | Annonces et photos de profil — `supabase storage create listings` |
| Appliquer `prisma/extensions.sql` | ✅ Fait (2026-07-03) | Exécuté sur la base Supabase distante, vérifié via `psql` (`pg_extension`). Fichier désormais tracké. Voir `docs/features/a5-postgres-extensions.md` |
| CI/CD GitHub Actions | Moyenne | Build + type-check + tests sur PR ; deploy Vercel (web) + Railway (api) + (nouveau) apps/360 |
| Variables d'env production | Haute | `JWT_SECRET`, `SUPABASE_*` (storage only), `OLLAMA_URL`, `OLLAMA_MODEL` en secrets CI — **pas** de `ANTHROPIC_API_KEY`/`NEXTAUTH_SECRET` (obsolètes, ne correspondent pas à l'implémentation réelle) |
| Rate limiting API (NestJS Throttler) | Moyenne | `@nestjs/throttler` sur les endpoints publics, notamment `POST /ai/chat` |
| ~~RBAC par rôle~~ | ✅ Fait | Doublon — voir tableau ci-dessus |
| Logs structurés (Pino) | Basse | Remplacer `console.log` par Pino avec contexte request |
| Monitoring (Sentry) | Basse | Capturer les erreurs front et API en production |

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
| Traçabilité admin sur review KYC (`reviewedBy`) | ⚪️ Backlog | `KycDocument.reviewedAt` existe mais pas l'admin qui a statué — à ajouter avant mise en prod réelle (conformité AML/LCB-FT) |
| Upload fichier KYC réel (Supabase Storage) | ⚪️ Backlog | `fileUrl` est aujourd'hui une URL fournie telle quelle par le client, pas de pipeline d'upload |
| D5 — Documents deal | ✅ Déjà satisfaite par D2 | Aucun code nécessaire — voir `IMPLEMENTATION_STRATEGY.md` |
