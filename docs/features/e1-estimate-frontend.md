# E1 — Estimation publique `/estimate` (frontend)

## Contexte
Volet frontend d'Epic E1 (lead-gen style Zestimate), complète le backend documenté
dans `docs/features/e1-estimate-backend.md`. Page publique, sans compte : l'internaute
saisit adresse + caractéristiques → estimation IA instantanée (fourchette) → capture
email/téléphone en échange du « rapport détaillé », transmise comme lead aux agents
(`ContactRequest` source=ESTIMATE).

Comble les 4 cases restées ouvertes dans `IMPLEMENTATION_STRATEGY.md` §E1 (frontend +
lien Navbar) et débloque l'écart d'estimation de C3 (voir `c3-agent-listing-wizard.md`).

## Ce qui a changé
Fichiers créés :
- `apps/web/src/app/estimate/page.tsx` — page publique (Navbar + hero + `EstimateForm` + Footer).
- `apps/web/src/components/estimate/EstimateForm.tsx` — formulaire + résultat + capture lead.
- `apps/web/src/components/estimate/__tests__/EstimateForm.test.tsx` — 6 tests RTL.
- `apps/web/src/components/agent/ListingWizard/__tests__/StepPrice.test.tsx` — 6 tests (rebranch C3).

Fichiers modifiés :
- `apps/web/src/lib/api.ts` — types `PropertyCondition`, `EstimateInput`, `AdHocEstimate`,
  `EstimateLeadInput`, `EstimateLeadResult` + service `estimateApi` (`estimate`, `captureLead`).
- `apps/web/src/components/layout/Navbar.tsx` — lien « Estimer » → `/estimate`
  (remplace l'ancien `/search?type=estimer` mort).
- `apps/web/src/components/agent/ListingWizard/steps.tsx` — `StepPrice` rebranché sur
  `POST /ai/estimate` (voir C3, tâche #25).
- `apps/web/src/app/agent/new/__tests__/page.test.tsx` — mock `estimateApi` (StepPrice).

## Comportement
1. **Formulaire** : type Vente/Location, adresse (autocomplete Mapbox via `lib/geocode`,
   réutilisé tel quel), ville (éditable, alimentée par l'autocomplete), surface, pièces, état.
   Bouton « Estimer » désactivé tant que ville + surface (> 0) manquent.
2. **Résultat** : fourchette `low – high` (formatée Vente `€` / Location `€/mois`), prix/m²,
   nombre de comparables ou mention « prix du quartier », et **disclaimer visible** (bordure
   haute + icône) repris de la réponse API.
3. **Cas `basedOn: 'insufficient'`** : aucun prix affiché ; message honnête invitant à laisser
   ses coordonnées pour une estimation manuelle par un expert.
4. **Erreur API** : `role="alert"` avec message honnête, **aucune fourchette inventée**
   (règle « aucune fausse donnée »). `ApiError.message` remonté si disponible.
5. **Capture lead** : nom + email (validés) + téléphone (optionnel) → `POST /ai/estimate/lead`
   → écran de succès. L'estimation est recalculée côté serveur (source de vérité).

## Décisions techniques
- **Composant séparé de la page** (comme `InlineOfferForm` B7) : `EstimateForm` autonome,
  testable en isolation, page mince.
- **Machines à états explicites** (`EstimateStatus`, `LeadStatus`) plutôt que booléens épars :
  distingue proprement idle / loading / done / error et le succès du lead.
- **Autocomplete réutilise `lib/geocode`** sans le modifier ; `GeocodeResult` ne portant pas
  de code postal, on n'envoie pas `postalCode` (optionnel côté DTO) — `address` reste indicatif.
- **Pas de RHF/Zod ici** : formulaire court, validation inline suffisante et cohérente avec
  le pattern maison existant (`InlineOfferForm`). Design system + tokens CSS ; animations
  limitées, `prefers-reduced-motion` géré globalement (B11).

## Comment tester
```bash
cd apps/web
npm run test    # 167 tests (dont EstimateForm 6 + StepPrice 6)
npm run lint    # 0 erreur / 0 warning
npx tsc --noEmit
# manuel : npm run dev → http://localhost:3000/estimate (nécessite l'API sur :3001
# et NEXT_PUBLIC_MAPBOX_TOKEN pour l'autocomplete ; la ville reste saisissable sans token)
```

## Écarts avec les specs / limitations connues
- Pas de code postal envoyé (non fourni par `GeocodeResult`) — `city` suffit au backend.
- L'autocomplete dépend de `NEXT_PUBLIC_MAPBOX_TOKEN` ; sans token, la saisie manuelle de la
  ville reste possible (aucun crash — `geocodeAddress` renvoie `[]`).
- Confiance (`confidence`) non affichée à l'utilisateur (jugée peu parlante grand public) —
  disponible dans la réponse si on veut l'exploiter plus tard.

## Suite
- Optionnel : afficher les comparables détaillés dans le « rapport » plutôt que par email.
- Dashboard agent : filtrer les leads `source = ESTIMATE` (backlog #21, `GET /agent/leads`).
