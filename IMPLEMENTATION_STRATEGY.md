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

### A1. Retirer le viewer de visite virtuelle dupliqué dans apps/web
**Pourquoi :** `apps/web/src/app/api/virtual-tour/chat/route.ts` appelle encore Anthropic (`claude-sonnet-4-6`), et `apps/web/src/app/virtual-tour/[id]` duplique ce qu'`apps/360` (Ollama) fait déjà, en mieux. **Décidé le 2026-07-03 : on retire, pas de rebranchement.**
- [ ] Supprimer `apps/web/src/app/api/virtual-tour/chat/route.ts`, `apps/web/src/app/virtual-tour/[id]/page.tsx`, `apps/web/src/components/virtual-tour/*`, la dépendance `@anthropic-ai/sdk` de `apps/web/package.json`
- [ ] Sur `/listings/[id]` : le CTA "Visite virtuelle 3D" (hero overlay déjà en place, Sprint 1) redirige vers `apps/360` — construire l'URL à partir de l'ID du tour lié au listing (`Listing.virtualTourId` ou équivalent en base, à vérifier/ajouter dans `schema.prisma` si absent) plutôt que vers une route interne à `apps/web`
- [ ] Retirer les items ROADMAP #7/#8/#9/#14 (bottom sheet, skeleton, GuidedTourProgress, prompt adaptatif) — ils deviennent la responsabilité d'`apps/360`, pas de la marketplace
- **Effort :** ~3h · **Commande :** `ada run bug-fix "Retirer le viewer de visite virtuelle dupliqué dans apps/web (route Anthropic + page virtual-tour/[id] + composants associés), faire pointer le CTA visite virtuelle de /listings/[id] vers apps/360 (port 3002) via l'ID de tour lié au listing"`

### A2. Migration cartes Leaflet → Mapbox
Déjà détaillé en `ROADMAP.md` item #19-20 (correction du 2026-07-03 : Mapbox est la cible, pas Leaflet).
- [ ] `components/map/MapboxMap.tsx` (remplace `LeafletMap.tsx`), `ListingsMap` équivalent
- [ ] Clustering dynamique, style light/dark, `NEXT_PUBLIC_MAPBOX_TOKEN`
- [ ] Heatmap prix (item #20, dépend de celui-ci)
- **Effort :** ~6h (+4h heatmap) · **Commande :** `ada run feature "Migrer les composants carte de Leaflet vers Mapbox GL JS (clustering, style dark/light) sur /search et la home, puis ajouter une couche heatmap prix togglable" --api-only`  *(pas de phase backend/DB nécessaire — envisager de forcer `--pipeline feature` avec phases schema/backend skip si le coordinateur le permet, sinon traiter en solo `nextjs`)*

### A3. RBAC par rôle
`User.role` existe (BUYER/SELLER/AGENT/PROMOTER/PE_INVESTOR/ADMIN) mais aucun guard NestJS ne restreint l'accès par rôle.
- [ ] `RolesGuard` + décorateur `@Roles(...)` réutilisable
- [ ] Appliquer sur : `POST /deals` (admin), futurs endpoints agent (`GET /agent/listings`), endpoints PE (KYC-vérifié)
- **Effort :** ~4h · **Commande :** `ada run feature "Ajouter un RolesGuard NestJS générique + décorateur @Roles, l'appliquer aux endpoints deals/agent/pe existants et futurs" --api-only`

### A4. Rate limiting — ✅ Fait (2026-07-03, feature pilote de la boucle ADA)
- [x] `@nestjs/throttler` sur `POST /ai/chat` (10 req/min/user) et endpoints publics (60 req/min/IP global)
- Run ADA : `feature-installer-nestjs-throttler-lim-20260703-1052` — COMPLETED, 5 phases (schema→specs→backend→coverage→review), revue finale APPROUVÉ AVEC RÉSERVES. Détail complet : `docs/features/rate-limiting-ai-chat.md`.
- **Validation de la boucle :** le tracking `run.js next/start/done` a fonctionné correctement de bout en bout malgré l'avertissement `ada status` sur les hooks non câblés (ce warning concerne un sous-système différent — l'interface ada-api/dashboard, pas le state-machine de pipeline). **On peut enchaîner sur le reste de l'Epic A avec ce même protocole.**
- Réserves issues de la revue → ajoutées comme items séparés dans `ROADMAP.md` (trust proxy, SkipThrottle health check, fallback JWT_SECRET) + bug annexe détecté (`promoteur`/`promoterId` dans `search.service.ts`, `GET /search` casse en 500).

### A5. Appliquer/vérifier `prisma/extensions.sql`
- [ ] Confirmer en base si uuid-ossp/pg_trgm/unaccent/postgis/vector sont déjà actifs
- [ ] Si non : `npx prisma db execute --file prisma/extensions.sql`, committer le fichier (actuellement non tracké)
- **Effort :** ~1h · **Commande :** `ada run db-migrate "Vérifier et appliquer prisma/extensions.sql (uuid-ossp, pg_trgm, unaccent, postgis, vector) en staging"`

### A6. Endpoints manquants identifiés en audit
- [ ] `GET /listings/saved` (hydrater les favoris au login)
- [ ] `GET /listings/:id/similar` (même ville, prix ±20%)
- **Effort :** ~3h · **Commande :** `ada run feature "Ajouter GET /listings/saved (favoris de l'utilisateur connecté) et GET /listings/:id/similar (biens comparables même ville/prix ±20%)" --api-only`

---

## EPIC B — Marketplace grand public (P1)

### B1. Lightbox galerie photos
ROADMAP #6. **Commande :** `ada run feature "Lightbox plein écran sur la galerie photo de /listings/[id] : navigation clavier, swipe mobile, zoom, fermeture Échap" --api-only` *(en fait purement frontend, pas de phase backend nécessaire → si le coordinateur n'a pas de mode frontend-only, traiter en agent solo `nextjs` plutôt que forcer le pipeline complet)*

### B2. Recherche NLP → filtres structurés
ROADMAP #10, enrichi par le mockup (barre NLP sur home + search, cycling placeholder, badge "Recherche IA activée"). Backend `GET /search?q=` existe déjà (substring simple) — à faire évoluer vers un vrai parsing.
- [ ] Backend : parsing NLP (Ollama) de la requête libre → `{city, rooms, priceMax, features[]}` (extension de `apps/api/src/ai`, pas un nouveau provider)
- [ ] Frontend : barre de recherche home + search avec placeholder cyclique, badge IA, injection des filtres dans `store/app.store.ts`
- **Effort :** ~6h · **Commande :** `ada run feature "Parsing NLP de la recherche libre via Ollama (apps/api/ai) retournant des filtres structurés (ville, pièces, prix max, features), branché sur la barre de recherche home et /search avec placeholder cyclique et badge IA activée"`

### B3. Vue Liste/Split/Carte sur /search
Nouveau du mockup — actuellement `/search` n'a probablement qu'une vue. Le mockup montre 3 modes : liste pleine largeur, split 54/46, carte plein écran.
- **Effort :** ~5h · **Dépend de :** A2 (Mapbox) · **Commande :** `ada run feature "Ajouter un toggle de vue Liste / Split / Carte sur /search, réutilisant MapboxMap pour les modes split et carte" --api-only`

### B4. Heatmap carte
= ROADMAP #20. Voir A2.

### B5. Analyse de marché IA enrichie (detail annonce)
ROADMAP #18 + mockup : sparkline 12 mois, prix/m² vs moyenne quartier, délai de vente moyen, **rendement locatif estimé** (nouveau).
- [ ] Backend : endpoint retournant historique prix + comparables quartier (peut réutiliser `ai.PriceEstimate` du schema Prisma)
- [ ] Frontend : `components/listings/AIMarketAnalysis.tsx` avec sparkline + 3 métriques
- **Effort :** ~5h · **Commande :** `ada run feature "Section Analyse de marché IA sur /listings/[id] : sparkline prix 12 mois, comparaison prix/m² quartier, délai de vente moyen, rendement locatif estimé, en s'appuyant sur le modèle ai.PriceEstimate existant"`

### B6. Widget estimation IA (fair value)
Nouveau du mockup — badge "Estimation IA : X€, juste prix / opportunité / sur-évalué" avec range slider, en sidebar.
- **Effort :** ~3h · **Dépend de :** B5 (même source de données) · **Commande :** `ada run feature "Widget d'estimation IA dans la sidebar de /listings/[id] (fair value + badge sous/juste/sur-évalué), réutilisant la donnée de prix estimé de B5" --api-only`

### B7. Formulaire d'offre inline
Nouveau du mockup — sur la sidebar detail, "Faire une offre" déplie un champ montant pré-rempli + envoi (au lieu d'un modal séparé).
- **Effort :** ~3h · **Commande :** `ada run feature "Formulaire d'offre inline dans la sidebar de /listings/[id] (expand au clic, montant pré-rempli à 96% du prix, soumission vers TransactionModule)"`

### B8. Card agent enrichie (vérifié + rating + délai de réponse)
- **Effort :** ~2h · **Commande :** `ada run feature "Enrichir la card agent sur /listings/[id] : badge vérifié, note moyenne, nombre de ventes, délai de réponse moyen" --api-only`

### B9. ~~Polish viewer visite virtuelle (web)~~ — abandonné
ROADMAP #7, #8, #9, #14 sont retirés du périmètre marketplace suite à la décision A1 (viewer supprimé, redirection vers `apps/360`). Si ce polish (bottom sheet mobile, skeletons, barre de progression du tour guidé, prompt adaptatif au profil) est encore souhaité, il doit être réévalué **dans `apps/360`**, hors périmètre de ce document (voir "Hors scope" en fin de `ROADMAP.md`).

### B10. Empty states illustrés
ROADMAP #16. **Commande :** `ada run feature "EmptyState réutilisable (illustration + titre + CTA contextuel) pour /search sans résultat, /pe sans deals, favoris vides, profil sans investissements" --api-only`

### B11. `prefers-reduced-motion` global
ROADMAP #17. **Commande :** `ada run bug-fix "Respecter prefers-reduced-motion sur toutes les animations (ping/pulse/slideIn/auto-rotate panorama/bounce), coupure de l'auto-rotate Three.js" --api-only`

### B12. Micro-interactions du mockup (P2, polish)
Tilt 3D sur ListingCard au survol, hero parallax homepage, transitions de page 220ms fade+slide.
- **Effort :** ~4h · **Commande :** `ada run feature "Micro-interactions homepage : parallax hero, tilt 3D léger sur ListingCard au survol, transition de page fade+slide 220ms" --api-only`

---

## EPIC C — Espace Agent professionnel (P1, non démarré)

### C1. Backend agent
- [ ] `GET /agent/listings` (biens de l'agent connecté, RBAC `AGENT`)
- [ ] `POST /listings` : gérer l'upload photos (Supabase Storage), actuellement `CreateListingDto` sans médias
- **Effort :** ~5h · **Dépend de :** A3 (RBAC), F1 (Storage) · **Commande :** `ada run feature "GET /agent/listings (role AGENT) + upload photos sur POST /listings via Supabase Storage"`

### C2. Dashboard agent `/agent`
ROADMAP #11. KPIs (annonces actives, vues, leads, taux de réponse), table annonces, CTA publier.
- **Effort :** ~5h · **Dépend de :** C1 · **Commande :** `ada run feature "Page /agent : dashboard avec KPIs (annonces actives, vues, leads, taux de réponse), table des annonces de l'agent, CTA Publier une annonce"`

### C3. Assistant publication annonce `/agent/new`
ROADMAP #12. 6 étapes (type transaction, localisation+carte, caractéristiques, photos drag&drop, prix+estimation IA, récap+publication).
- **Effort :** ~8h · **Dépend de :** A2 (Mapbox pour l'étape localisation), B5/B6 (estimation IA réutilisable) · **Commande :** `ada run feature "Assistant de publication d'annonce en 6 étapes sur /agent/new : type, localisation (carte Mapbox), caractéristiques, photos drag&drop réordonnables, prix + estimation IA, récapitulatif et publication"`

---

## EPIC D — Private Equity investisseur (P1) — plus gros apport du mockup

### D1. Dashboard PE complet
Remplace/enrichit `/pe` actuel (liste de deals) avec ce que montre le mockup `iv-pe.jsx` : sidebar nav (Vue d'ensemble/Mes investissements/Deal flow/Documents/Paramètres), 4 KPIs (NAV, IRR, capital investi, distributions), graphe de performance NAV vs indice MSCI, table investissements avec timeline de cycle de vie dépliable, timeline d'événements à venir.
- [ ] Backend : `GET /investments/portfolio-summary` existe déjà — vérifier qu'il couvre NAV historique (pour le graphe) et les événements à venir, sinon étendre
- [ ] Frontend : layout sidebar + main, composants KPI cards, `PerformanceChart` (SVG/Recharts), `InvestmentsTable` avec accordéon, `EventsTimeline`
- **Effort :** ~10h · **Commande :** `ada run feature "Dashboard investisseur PE complet sur /pe : sidebar de navigation, 4 KPIs (NAV/IRR/capital/distributions), graphe de performance NAV vs indice de référence, table des investissements avec timeline de cycle de vie dépliable par ligne, timeline des événements à venir (appels de fonds, distributions, AG SPV)"`

### D2. Page détail deal `/pe/[id]`
ROADMAP #13, enrichie par le mockup (breakdown du score IA, onglets documents/Q&A).
- **Effort :** ~5h · **Commande :** `ada run feature "Page /pe/[id] : hero, IRR cible, gauge de progression de levée, breakdown du score IA (localisation/potentiel/promoteur/risque), onglets Documents et Q&A, CTA Investir"`

### D3. Modal souscription "Investir" → `POST /investments`
Le endpoint API existe déjà (audit du 2026-07-03) — il manque uniquement le branchement front.
- **Effort :** ~3h · **Dépend de :** D2 · **Commande :** `ada run feature "Modal de souscription sur /pe/[id] (montant min 10 000€, multiples de 1000€) branché sur POST /investments existant" --api-only`

### D4. Flow KYC investisseur
Absent du mockup et du code — nécessaire pour gater l'accès au deal flow (mentionné dans les specs d'origine et le schema Prisma `KycDocument`).
- **Effort :** ~6h · **Commande :** `ada run feature "Flow KYC investisseur : upload de documents (KycDocument existant en base), statut vérifié/en attente/rejeté, gating de l'accès au deal flow PE selon ce statut"`

### D5. Documents deal (téléchargement)
- **Effort :** ~3h · **Dépend de :** D2 · **Commande :** `ada run feature "GET /deals/:id/documents + UI de téléchargement dans l'onglet Documents de /pe/[id]" --api-only`

---

## EPIC E — Page Estimation gratuite (P2, spécifié le 2026-07-03)

### E1. `/estimate` — outil grand public de lead-gen
**Scope confirmé :** page publique, sans compte requis, dans l'esprit "Zestimate"/estimation SeLoger. L'utilisateur saisit une adresse + caractéristiques de base (type, surface, pièces, état) → estimation IA instantanée (fourchette de prix) → à la fin, capture email/téléphone en échange du rapport détaillé, transmis comme lead aux agents (cohérent avec le flux de revenus "courtage/data" des specs d'origine). **Réutilise le même moteur que B5/B6** (`ai.PriceEstimate`), sans nécessiter de `Listing` existant en base — l'estimation se fait sur une saisie ad hoc.
- [ ] Backend : endpoint public (pas d'auth) type `POST /ai/estimate` prenant une adresse + caractéristiques en entrée, réutilisant la logique d'estimation déjà utilisée pour `ai.PriceEstimate` (B5/B6) plutôt que de dupliquer un modèle
- [ ] Backend : capture du lead (email/téléphone) → table dédiée ou réutilisation de `ContactRequest` (schema `marketplace`) avec un type "estimation"
- [ ] Frontend : page `/estimate` — formulaire (adresse avec autocomplete Mapbox, type, surface, pièces, état), résultat en fourchette de prix avec disclaimer "estimation indicative", formulaire de capture de contact pour le rapport détaillé
- [ ] Lien "Estimer" dans la `Navbar` (déjà prévu dans le mockup, pas encore dans le code réel) pointant vers `/estimate`
- **Effort :** ~6h · **Dépend de :** B5/B6 (moteur d'estimation), A2 (Mapbox pour l'autocomplete adresse) · **Commande :** `ada run feature "Page publique /estimate (sans authentification) : formulaire adresse+caractéristiques avec autocomplete Mapbox, estimation IA instantanée en fourchette via le même moteur que ai.PriceEstimate (B5/B6), capture email/téléphone en fin de parcours comme lead transmis aux agents (réutiliser ou étendre ContactRequest)"`

---

## EPIC F — Infrastructure & Ops (P1/P2)

Repris de `ROADMAP.md`, inchangé sur le fond :
- F1. Supabase Storage images — **Commande :** `ada run feature "Configurer Supabase Storage pour les photos d'annonces et de profil" --api-only --no-deploy`
- F2. CI/CD GitHub Actions (web + api + **360**, absent du pipeline actuel) — **Commande :** `ada run feature "Pipeline CI/CD GitHub Actions : build+typecheck+test sur PR pour apps/web, apps/api, apps/360 ; déploiement Vercel (web+360) et Railway (api)" --api-only --no-deploy`
- F3. Monitoring Sentry + logs Pino
- F4. Variables d'env prod corrigées (Ollama/JWT/Supabase storage-only — pas d'Anthropic ni NextAuth)

---

## Vue d'ensemble — ordre d'exécution recommandé

1. **Pilote (en cours)** : **A4** (rate limiting) lancée via `ada run feature` pour valider que la boucle ADA fonctionne bout en bout malgré les hooks non câblés — voir résultat consigné dans `docs/features/`.
2. **Epic A** en entier (fondations, y compris A1 — retrait du viewer dupliqué) — évite de construire du neuf sur du code mort ou non sécurisé.
3. **Epic B** (marketplace) et **Epic C** (agent) en parallèle si le rythme le permet — max 3 agents actifs par session selon la règle CLAUDE.md, donc en pratique : dérouler feature par feature, pas les deux epics simultanément sauf supervision rapprochée.
4. **Epic D** (PE) — le plus gros morceau, cœur de la proposition de valeur "Private Equity accessible".
5. **Epic E** (`/estimate`) — après B5/B6 et A2 dont elle dépend.
6. **Epic F** (infra) en continu, pas bloquant pour les autres epics.

**Total estimé : ~99h de travail agent**, réparti sur ~24 features individuelles (B9 abandonnée, E1 chiffrée à ~6h).
