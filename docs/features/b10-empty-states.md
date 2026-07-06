# B10 — Empty states illustrés

## Contexte
ROADMAP #16 / IMPLEMENTATION_STRATEGY B10 (Sprint 4 — Polish). La spec DesignSpecs §2.9
exige que tout état vide affiche une **illustration** (pas de texte seul) accompagnée d'un
titre, d'une description courte et d'un CTA contextuel. Avant cette feature, les états vides
étaient hétérogènes : un emoji `🏠` sur `/search`, des blocs `lucide` texte-only sur `/pe`,
et aucun affichage de favoris nulle part.

## Ce qui a changé

### Nouveau composant réutilisable
- `apps/web/src/components/ui/EmptyState.tsx` — composant unique, typé (aucun `any`), exporté
  via `components/ui/index.ts`.
  - Props : `illustration` (`search | favorites | deals | portfolio | documents | default`),
    `title`, `description?`, `action?`, `secondaryAction?`, `size` (`sm | md`), `className?`.
  - `action`/`secondaryAction` : `{ label, href?, onClick?, variant?, icon? }` — rendu en
    `<Link>` si `href`, sinon en `<Btn>` avec `onClick`.
  - **6 illustrations SVG inline** (aucune image externe), construites sur les tokens du design
    system (`--color-accent-primary`, `--color-gold`, `--color-surface-subtle`,
    `--color-bg-elevated`) → adaptation automatique light/dark via `data-theme`. SVG marqués
    `aria-hidden` (décoratifs), titre en Playfair Display, description en Inter.

### 4 emplacements réellement branchés
1. **`/search` — 0 résultat** (`app/search/page.tsx`) : remplace l'ancien `EmptyState` local
   (emoji). Illustration `search`. CTA contextuel : si des filtres sont actifs →
   « Réinitialiser la recherche » (réinitialise le store `searchFilters` aux valeurs par
   défaut) ; sinon → « Retour à l'accueil ». Branché sur les vues **split** et **liste**.
2. **`/pe` — 0 deals** (`app/pe/page.tsx`, section « Nouvelles opportunités ») : nouvel état
   vide (aucun auparavant). Illustration `deals`. CTA « Actualiser » → re-fetch des deals
   (`fetchDeals`, extrait en `useCallback`).
3. **Favoris vides** (`app/favorites/page.tsx`, **page créée**) : illustration `favorites`.
   CTA « Découvrir les biens » → `/search`. Le lien « Mes favoris » a été ajouté au menu
   utilisateur du `Navbar.tsx` pour rendre la page accessible.
4. **Profil sans investissements** (`app/pe/page.tsx`, table « Mes investissements ») :
   remplace le bloc texte-only. Illustration `portfolio`, `size="sm"`. CTA « Explorer les
   opportunités » → `setActiveNav('deals')`.

### Fichiers touchés
- **Créés** : `components/ui/EmptyState.tsx`, `app/favorites/page.tsx`,
  `components/ui/__tests__/EmptyState.test.tsx`, ce doc.
- **Modifiés** : `components/ui/index.ts` (export), `app/search/page.tsx`,
  `app/pe/page.tsx`, `components/layout/Navbar.tsx`.

## Décisions techniques
- **`/favorites` créée de toutes pièces** : l'audit du code a montré qu'aucune vue n'affichait
  les favoris (`getSaved` existait dans `lib/api.ts` mais n'était jamais rendu ; `favoriteIds`
  du store servait seulement au toggle cœur). Plutôt que d'inventer une section, une page
  dédiée a été créée pour héberger l'empty state « favoris vides » demandé et donner un vrai
  usage à `getSaved`. Elle gère les deux cas : utilisateur connecté (`listingsApi.getSaved()`)
  et non connecté (résolution locale depuis le catalogue `LISTINGS` filtré par `favoriteIds`).
  La grille se recalcule via `favoriteIds` (`useMemo`) → retirer un favori met à jour la vue.
- **Illustrations en SVG inline plutôt qu'un fichier d'assets** : garantit le respect strict de
  « pas d'image externe » et l'adaptation dark-mode via les variables CSS (currentColor +
  tokens), sans requête réseau ni CLS.
- **CTA polymorphe href/onClick** : couvre les besoins de navigation (favoris → `/search`) et
  d'action locale (reset filtres, refetch deals, changement d'onglet) avec une seule API.
- **`fetchDeals` extrait en `useCallback`** dans `/pe` pour permettre au CTA « Actualiser »
  de relancer la requête sans dupliquer la logique.

## Comment tester
- **Automatique** : `cd apps/web && npm run test` → 39 tests OK (6 nouveaux dans
  `EmptyState.test.tsx` : titre/description, présence SVG, CTA onClick, CTA href, action
  secondaire, absence de contrôle quand aucune action). Typecheck : `npx tsc --noEmit` → OK.
- **Manuel** :
  - `/search` : lancer une recherche sans résultat (ex. filtre prix très bas) → illustration +
    « Réinitialiser la recherche » qui remet les filtres à zéro.
  - `/pe` : avec un backend renvoyant `[]` sur `/deals`, la section opportunités montre l'empty
    state « Aucun deal disponible » + « Actualiser ». Onglet Investissements sans données →
    empty state portefeuille.
  - `/favorites` : sans favori → empty state ; ajouter un cœur sur une annonce puis revenir →
    l'annonce apparaît. Accessible via menu utilisateur (Navbar) → « Mes favoris ».
  - Basculer le dark mode : les illustrations s'adaptent.

## Écarts avec les specs / limitations connues
- La page `/favorites` n'est pour l'instant reliée que depuis le menu utilisateur desktop du
  Navbar ; la `BottomNav` mobile (tab « Profil » → `/pe`) n'a pas été modifiée pour éviter de
  changer le comportement de navigation existant. À rediriger si un vrai espace profil mobile
  est créé plus tard.
- Pour l'utilisateur non connecté, les favoris sont résolus depuis le catalogue mock `LISTINGS`
  (le backend n'expose pas les biens favoris hors session). Cohérent avec le reste de l'app qui
  retombe sur `LISTINGS` en cas d'erreur API.

## Suite
- Aucune action bloquante. Optionnel : brancher `/favorites` dans la navigation mobile quand un
  espace profil dédié sera défini.
