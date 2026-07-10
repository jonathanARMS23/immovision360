# Visites virtuelles 360° & complétion des fixtures listings — 2026-07-09

> Ce document couvre deux passes successives du même jour :
> 1. **Passe 1** — réparation de `tour1` (L1) et `tour3` (L3) — sections ci-dessous.
> 2. **Passe 2** — audit complet des 7 listings et complétion de tous les trous
>    (visites L2/L4/L5/L6, descriptions, galeries, `priceEstimate`) — voir
>    **« Complément 2026-07-09 — audit complet des 7 listings »** en bas de fichier.

---

## Passe 1 — réparation tour1 & tour3

## Contexte
Les visites virtuelles (`VirtualTour → Room → Hotspot`, backend `apps/api/src/tours/`) devaient
fonctionner avec de **vraies** données pour être démontrables. Deux tours étaient cassés :

1. **`tour1`** (listing `L1` — Triangle d'Or Paris) : ses `Room` pointaient vers
   `https://storage.immovision.io/tours/t1/*.jpg`, un **domaine inexistant** (placeholder jamais
   remplacé) → panoramas cassés. La table était en plus **polluée** : le seed avait été rejoué
   manuellement plusieurs fois avec `prisma.room.create()` (sans id fixe), produisant **16 rooms**
   (4 doublons × 4 pièces) et 12 hotspots dupliqués.
2. **`tour3`** (listing `L3` — Villa Cannes, vue mer 180°) : le `VirtualTour` existait mais
   **aucune `Room`** n'avait jamais été créée → « Visite virtuelle non disponible » côté public.

Seul `TOUR360_ID`/L7 (Penthouse Trocadéro) fonctionnait (vraies rooms + panoramas sur le bucket
Supabase `panoramas`). C'est le pattern répliqué ici.

## Ce qui a changé

### Images sourcées (Wikimedia Commons, vérifiées HTTP 200) et uploadées sur Supabase Storage
Bucket public **`panoramas`** (même que L7), sous les préfixes `t1/` et `t3/` (racine réservée à L7).
URL publique de base : `https://cfiylxzdnakdxchfkned.supabase.co/storage/v1/object/public/panoramas`.

| Chemin Supabase | Source Wikimedia Commons | Licence / Auteur |
|---|---|---|
| `t1/entree.jpg`   | Novotel Nairobi Westlands lobby photosphere | CC BY-SA 4.0 — Sdkb |
| `t1/salon.jpg`    | Die börse, Wuppertal — Der rote Salon | CC BY-SA 4.0 — © 1971markus |
| `t1/cuisine.jpg`  | VillaMedia, Wuppertal — die LichtBar (1) | CC BY-SA 4.0 — © 1971markus |
| `t1/chambre.jpg`  | Biblioteca Pública de Évora — Sala de exposições (360 panorama) | CC BY-SA 4.0 — Waldyrious |
| `t3/entree.jpg`   | Dialynas Hall common room photosphere | CC BY-SA 4.0 — Sdkb |
| `t3/salon.jpg`    | Cmglee Wikimania2016 Esino Lario Villa Clotilde photosphere | CC BY-SA 4.0 — Cmglee |
| `t3/cuisine.jpg`  | VillaMedia, Wuppertal — die LichtBar (2) | CC BY-SA 4.0 — © 1971markus |
| `t3/chambre.jpg`  | Memorial for Tokiwa-so apartment house | CC BY 2.0 — heiwa4126 |
| `t3/terrasse.jpg` | Cmglee Wikimania2016 Esino Lario terrace photosphere | CC BY-SA 4.0 — Cmglee |

Toutes sont des panoramas **équirectangulaires ratio 2:1** (3,8–13,9 MB, 4096–9728 px de large),
compatibles avec le viewer 360°.

### `apps/api/prisma/seed.ts` (source de vérité pour un futur reset)
- Constante `PANO` = base URL du bucket `panoramas`.
- **tour1** : `previewUrl` → `t1/salon.jpg`, `roomCount` 5→4 ; les 4 rooms passent de
  `prisma.room.create()` (sans id) à `prisma.room.upsert()` **avec ids fixes**
  (`11111111-…-0000000000{10..13}`) + `deleteMany` de garde sur les hotspots → **le seed est
  désormais idempotent, ré-exécutable sans repolluer**. `panoramaUrl` et `thumbnailUrl` pointent
  vers les URLs Supabase (thumbnail = panorama, comme L7).
- **tour3** : `previewUrl` → `t3/salon.jpg`, `roomCount` 7→5 ; ajout de **5 rooms** (Hall d'Entrée,
  Grand Salon, Cuisine, Suite Parentale, Terrasse Panoramique — ids `33333333-…-0000000000{10..14}`)
  + **4 hotspots** (vue mer, liens de navigation, piscine à débordement).

### Base de données en cours d'exécution (patch ciblé, PAS de reseed)
Un script one-off (`/tmp/patch-tours.js`, jetable, hors repo) a été exécuté via
`docker compose exec api node` :
- **tour1** : suppression des 12 hotspots + **dédup des 16→4 rooms** (conservation de la room la
  plus ancienne par `orderIndex`, ce qui **préserve `TourSession.roomsVisited`**), MAJ des 4 URLs,
  recréation des 3 hotspots canoniques.
- **tour3** : `upsert` des 5 rooms + `createMany` des 4 hotspots.
- `previewUrl`/`roomCount` des 2 tours corrigés en base.

Aucune opération destructive au-delà de la dédup des doublons pollués : pas de `migrate reset`,
pas de `db seed` complet (qui aurait planté sur les `.create()` à ids fixes déjà présents).

## Décisions techniques
- **Bucket `panoramas` réutilisé** (préfixes `t1/`, `t3/`) plutôt qu'un nouveau bucket : cohérent
  avec L7, aucun changement d'infra/env nécessaire.
- **thumbnail = panorama** : le pattern L7 (déjà en prod, qui fonctionne) utilise la même URL pour
  les deux ; évite de générer/sourcer des vignettes 2D séparées.
- **Dédup de tour1 (16→4)** : décision au-delà de la demande initiale (« corriger les 4 rooms »),
  mais 16 rooms dupliquées = démo cassée. Conservation de la room la plus ancienne par `orderIndex`
  pour ne pas invalider les références `TourSession.roomsVisited`.
- **ids fixes + upsert dans le seed** : corrige la cause racine de la pollution (l'ancien
  `create()` sans id dupliquait à chaque ré-exécution manuelle).
- **Intérieurs « génériques » assumés** : Commons n'expose quasiment pas de photosphères
  résidentielles cuisine/chambre libres de droits ; on a retenu des intérieurs élégants réels
  étiquetés selon la pièce (validé par le brief : « des intérieurs génériques réalistes suffisent »).

## Comment tester
```bash
# API — rooms non vides + URLs Supabase
docker compose exec api sh -c 'wget -qO- "http://localhost:3001/tours/listing/11111111-0000-0000-0000-000000000003/public"'  # Villa Cannes → 5 rooms
docker compose exec api sh -c 'wget -qO- "http://localhost:3001/tours/listing/11111111-0000-0000-0000-000000000001/public"'  # Triangle d'Or → 4 rooms

# Images (doivent renvoyer 200)
B=https://cfiylxzdnakdxchfkned.supabase.co/storage/v1/object/public/panoramas
for p in t1/entree t1/salon t1/cuisine t1/chambre t3/entree t3/salon t3/cuisine t3/chambre t3/terrasse; do
  curl -s -o /dev/null -w "%{http_code} $p\n" "$B/$p.jpg"; done

# Typecheck du seed
docker compose exec -w /app api npx tsc --noEmit --skipLibCheck --esModuleInterop --target es2020 --moduleResolution node prisma/seed.ts
```
Résultats obtenus : tour1 = 4 rooms + 3 hotspots, tour3 = 5 rooms + 4 hotspots, 9 images HTTP 200,
typecheck OK.

## Écarts avec les specs / limitations connues
- **DB patchée manuellement ≠ seed.ts** : l'état actuel de la base a été corrigé par script ciblé.
  Un futur `prisma migrate reset` + `db seed` recréera ces fixtures correctement (seed à jour et
  idempotent), mais les **ids de rooms** de tour1 en base restent ceux d'origine (aléatoires,
  conservés pour préserver `TourSession`), alors que `seed.ts` utilise des ids fixes — écart
  attendu et sans impact fonctionnel.
- **Attribution des licences** : les images sont CC BY-SA 4.0 / CC BY 2.0 → une attribution
  visible (auteur + licence) est requise si ces panoramas sont diffusés au-delà d'une démo interne.
  Non implémentée dans l'UI (fixtures de test). Table d'attribution ci-dessus = source.
- **Rendu visuel** dans `apps/360` `/tour/<id>` : dépend du fix SSR (fetch conteneur→`localhost:3001`)
  traité en parallèle par un autre agent — hors périmètre de ce travail (données uniquement).

## Suite
- Si les visites passent en public réel : afficher l'attribution des images ou remplacer par des
  photos propriétaires/sous licence commerciale.
- Envisager des vignettes 2D dédiées (recadrage) pour alléger les listes de rooms (panoramas
  4–14 MB servis tels quels comme thumbnails).

---

# Complément 2026-07-09 — audit complet des 7 listings

## Contexte
Après la passe 1 (tours L1/L3 réparés), l'audit des 7 listings a révélé quatre trous à combler
sur **tous** les biens :
1. **Visites 360° manquantes** pour L2 (Loft Lyon), L4 (Studio Bordeaux), L5 (Maison Aix) et L6
   (Penthouse Nice — incohérence : le titre vendait « 360° » sans aucune visite).
2. **`description` NULL** sur les 7 listings (`Listing.description`, `String?`).
3. **Galerie à une seule image** partout (sauf L7 qui en avait 3).
4. **`priceEstimate` NULL** sur L4 et L5.

## Ce qui a changé

### 1. Panoramas — 14 nouveaux fichiers sur le bucket `panoramas` (préfixes `t2/ t4/ t5/ t6/`)
Sourcés sur **Wikimedia Commons**, tous **équirectangulaires 2:1**, vérifiés HTTP 200, téléchargés
en thumbnail **3840×1920** (largeur autorisée par le nouveau service de vignettes Commons) puis
uploadés via `@supabase/supabase-js` (upsert). URL de base identique aux passes précédentes.

| Chemin Supabase | Source Wikimedia Commons | Licence |
|---|---|---|
| `t2/salon.jpg`      | Guesthouse living room (`gh-livingroom-pan`) | CC BY 4.0 |
| `t2/cuisine.jpg`    | Factory-kitchen in Vyborgsky District (1468955840) | CC BY 4.0 |
| `t2/chambre.jpg`    | Blinds – Panorama (Greg Zaal via Poly Haven) | CC0 |
| `t4/principale.jpg` | Memorial for Tokiwa-so apartment house | CC BY 2.0 |
| `t4/sdb.jpg`        | En suite – Panorama (Greg Zaal via Poly Haven) | CC0 |
| `t5/entree.jpg`     | Biblioteca Pública de Évora — Hall de entrada (360 panorama) | CC BY-SA 4.0 |
| `t5/salon.jpg`      | Eleja tea house interior | CC BY-SA 4.0 |
| `t5/cuisine.jpg`    | ESO Guesthouse (`gh-kitchen-pano`) | CC BY 4.0 |
| `t5/chambre.jpg`    | Bolshoi Prospekt of Vasilievsky Island 68 (1465222647) | CC BY 4.0 |
| `t5/jardin.jpg`     | Parc de Belleville, Paris (June 2007) | CC BY-SA 2.0 |
| `t6/salon.jpg`      | Small empty house – Panorama (Greg Zaal via Poly Haven) | CC0 |
| `t6/cuisine.jpg`    | AURA Recinto Kitchen 360 Panorama | CC BY 4.0 |
| `t6/chambre.jpg`    | Bolshoi Prospekt of Vasilievsky Island 68 (1465223475) | CC BY 4.0 |
| `t6/terrasse.jpg`   | Rooftop panorama (ES Supernova VT Roof) | CC BY 4.0 |

### 2. Quatre nouvelles visites (`VirtualTour type=PANORAMA status=PUBLISHED`)
Rooms à **ids fixes** (famille `11111111-…`, plages distinctes des rooms L1) + `upsert` ;
hotspots via `deleteMany` + `createMany` → idempotent, aucun doublon possible.

| Listing | Rooms | Hotspots | Détail |
|---|---|---|---|
| **L2** Loft Lyon    | 3 (`…20-22`) | 3 | Séjour loft · Cuisine ouverte · Chambre mezzanine |
| **L4** Studio Bordeaux | 2 (`…40-41`) | 2 | Pièce de vie · Salle de bain (studio 30 m² → volontairement 2 rooms) |
| **L5** Maison Aix   | 5 (`…50-54`) | 4 | Entrée · Salon · Cuisine · Chambre · **Jardin (`RoomType.GARDEN`)** |
| **L6** Penthouse Nice | 4 (`…60-63`) | 4 | Séjour · Cuisine · Suite · **Terrasse vue mer (`RoomType.TERRACE`)** |

### 3. Descriptions (7 listings) & galeries (Unsplash, HTTP 200 vérifié)
- `description` rédigée pour L1→L7 (français, ton premium, spécifique année/rénovation/DPE/quartier).
  Rendu en **texte brut** (`apps/web/.../listings/[id]/page.tsx` affiche `{listing.description}` dans
  une `<div>` sans markdown/`whitespace-pre`) → un seul paragraphe par bien, pas de markdown.
- Galeries portées à **4–5 images** (L1=5, L2=4, L3=5, L4=4, L5=5, L6=5 ; L7 conserve ses 3
  panoramas Supabase). Photos issues du pool Unsplash **déjà utilisé dans le repo** (donc réelles et
  stables), assignées par thème via inspection visuelle. Deux IDs écartés car hors-sujet
  (photographe `…fcd25c85cd64`, médecin `…648ed127bb54`) ; trois IDs morts (404) écartés.

### 4. `priceEstimate` (L4, L5)
- **L4** (RENT, loyer 1500 €/mois) → `1450` (même unité €/mois, légèrement sous le prix affiché →
  verdict « légèrement surévalué » côté `FairValueWidget`, sémantique estimation IA vs prix).
- **L5** (SALE, 1 850 000 €, DPE E) → `1 780 000` (sous le prix, pénalité performance énergétique).

### Application : DB en cours + seed.ts
- **DB en cours** patchée via script ciblé (`apps/api/_tmp_apply.js`, jetable, piped dans
  `docker compose exec -T api node`) : `listing.update` (desc/images/estimate) + `virtualTour.upsert`
  + `room.upsert` + `hotspot.deleteMany/createMany`. **Aucun** `migrate reset`/reseed complet.
- **`apps/api/prisma/seed.ts`** mis à jour (source de vérité) : `description`/`images`/`priceEstimate`
  ajoutés aux objets `listingBase` (L1-L6) et à l'`upsert` L7 ; bloc `extraTours` (L2/L4/L5/L6) ajouté
  dans la section tours. Typecheck `tsc --noEmit` : **OK**.

## Décisions techniques
- **Thumbnails Commons 3840 px** : depuis 2025 le service de vignettes Commons n'accepte que des
  largeurs d'une liste fixe (400 sinon). `3840px` est autorisé et donne un 2:1 parfait plus léger
  (~0,9–3 MB) que les originaux (jusqu'à 32 000 px) — meilleur pour le viewer et le bucket.
- **Studio L4 = 2 rooms** (pièce de vie + SDB) : un studio de 30 m² n'a pas 5 pièces ; sur-inventer
  serait faux. La galerie reste à 4 images.
- **Réutilisation d'images Unsplash entre listings** : le pool vérifié est limité ; certaines photos
  d'intérieur générique apparaissent dans plusieurs biens, mais chaque **jeu** reste distinct et
  cohérent avec le type de bien (loft, villa, penthouse, maison provençale).
- **ids de rooms famille `11111111-…`** avec plages dédiées (020-022, 040-041, 050-054, 060-063)
  pour éviter toute collision avec L1 (010-013) et les deals (`22222222-…`).

## Comment tester
```bash
API=http://localhost:3001
# Les 7 tours publics → 200 avec rooms
for id in 0000000000000001 ... ; do :; done   # cf. ids ci-dessous
for id in 11111111-0000-0000-0000-000000000001 11111111-0000-0000-0000-000000000002 \
          11111111-0000-0000-0000-000000000003 11111111-0000-0000-0000-000000000004 \
          11111111-0000-0000-0000-000000000005 11111111-0000-0000-0000-000000000006 \
          77777777-0000-0000-0000-000000000001; do
  echo -n "$id "; curl -s -o /dev/null -w "%{http_code}\n" "$API/tours/listing/$id/public"; done

# description non vide + images >= 3 + priceEstimate
curl -s "$API/listings/11111111-0000-0000-0000-000000000004" | python3 -m json.tool | grep -E 'description|priceEstimate'

# Toutes les URLs d'images (galeries + panoramas rooms) → 200 (script utilisé : 46 URLs, 0 échec)
```
Résultats obtenus : 7 tours `200` (rooms 4/3/5/2/5/4/5), 7 descriptions non vides,
galeries 5/4/5/4/5/5/3, `priceEstimate` L4=1450 L5=1780000, **46 URLs uniques toutes en 200**.
Compteurs finaux en base : **tours 7, rooms 28, hotspots 31, sessions 1** (aucun doublon).

## Écarts avec les specs / limitations connues
- **Attribution des licences** : plusieurs panoramas sont CC BY / CC BY-SA (attribution requise si
  diffusion publique réelle) ; les CC0 (Poly Haven) sont libres. Non affichée dans l'UI (fixtures).
- **Galeries Unsplash** servies via `images.unsplash.com/photo-…?w=800` (hotlink) — dépend de la
  disponibilité Unsplash ; acceptable pour des fixtures de démo, à internaliser si prod.
- **`priceEstimate` (champ `Listing`)** n'est aujourd'hui lu par aucun écran (le `FairValueWidget`
  recalcule son estimation via `market-analysis.service`). Rempli pour cohérence de la fixture.

## Suite
- Rien de bloquant. Si passage en prod : internaliser les images (bucket) + afficher attributions CC.
