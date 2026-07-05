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
- Backlog : champ `reviewedBy` (traçabilité admin), vrai pipeline d'upload de fichier (Supabase Storage).

### D5. Documents deal (téléchargement) — ✅ Déjà satisfaite par D2 (2026-07-04)
Constat lors du lancement de D5 : `GET /deals/:id` (D2) retourne déjà les documents filtrés `isPublic:true`, et l'onglet Documents de `/pe/[id]` (D2) affiche déjà la liste avec lien "Télécharger" fonctionnel. Un endpoint séparé `GET /deals/:id/documents` aurait été une pure duplication sans valeur ajoutée identifiée (pas de besoin de tracking/signed-URL à date) — aucun code écrit, D5 clôturée par constat plutôt que par du travail redondant.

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
