# Synchronisation ROADMAP.md / CLAUDE.md avec l'état réel du code — 2026-07-03

## Contexte
Les documents de spec d'origine (`ImmoVision_Architecture_Strategie.docx`, `ImmoVision_EtudeTechnique.docx`, `ImmoVision_VirtualTour_NLP.pdf`, avril 2025) décrivaient une architecture 2-apps (web + api), une IA hybride Claude API + GPT-4o Vision, Mapbox pour les cartes, et Supabase Auth. Entre-temps, plusieurs décisions ont fait diverger le code de ces specs sans que la documentation du repo (`CLAUDE.md`, `ROADMAP.md`) ne soit mise à jour. Ce doc capture l'audit qui a resynchronisé les deux, et sert d'exemple de format pour les prochaines entrées de `docs/features/`.

## Ce qui a changé
- `ROADMAP.md` : ajout d'une section "Synthèse architecture réelle" en tête de fichier ; correction du tableau backend (`POST /investments` était marqué manquant alors qu'il existe déjà ; ajout des items RBAC et nettoyage de la route Anthropic ; item "Webhook Supabase Auth" marqué obsolète) ; mise à jour du récapitulatif chiffré.
- `CLAUDE.md` (racine) : diagramme d'architecture mis à jour pour inclure `apps/360` ; variables d'env corrigées (Ollama au lieu d'Anthropic, JWT custom au lieu de Supabase Auth) ; liste des pages et endpoints API mise à jour pour refléter ce qui existe réellement ; nouvelle section "Documentation des features".
- `docs/features/` (ce dossier) : créé.

Aucun code applicatif n'a été modifié — uniquement de la documentation.

## Décisions techniques
- **Documenter dans `ROADMAP.md` + `CLAUDE.md` plutôt que réécrire les docs de specs d'origine** (`.docx`/`.pdf` hors repo) : ces derniers restent la trace historique du projet initial ; `ROADMAP.md`/`CLAUDE.md` sont la source de vérité vivante versionnée avec le code.
- **Ne pas supprimer la route `apps/web/src/app/api/virtual-tour/chat/route.ts` (Anthropic) dans cette passe** : elle est signalée comme probable code mort mais sa suppression/migration vers Ollama est un changement de comportement, pas une simple mise à jour de doc — laissé en item roadmap à trancher séparément.

## Comment tester
Aucun test applicatif requis (changement documentaire). Vérification faite : relecture de `ROADMAP.md` et `CLAUDE.md` pour cohérence interne, et recoupement avec les fichiers cités (`apps/api/src/ai/ai.service.ts`, `apps/360/package.json`, `apps/api/prisma/schema.prisma`, `apps/api/src/auth/auth.service.ts`).

## Écarts avec les specs / limitations connues
- `apps/360` n'a pas encore été audité item par item vis-à-vis de `ImmoVision_VirtualTour_NLP.pdf` (seulement une évaluation de maturité globale : scaffold fonctionnel avancé).
- Le statut d'application réelle de `apps/api/prisma/extensions.sql` (pgvector, PostGIS, etc.) sur la base de données n'a pas pu être vérifié depuis le code seul — à confirmer en base.

## Suite
- Décider du sort de `apps/web/src/app/api/virtual-tour/chat/route.ts` (supprimer ou rebrancher sur `apps/api/src/ai`).
- Auditer `apps/360` en détail par rapport à `ImmoVision_VirtualTour_NLP.pdf` et créer un roadmap dédié si pertinent.
- Vérifier en base que `prisma/extensions.sql` a bien été exécuté.
