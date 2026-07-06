// Provisionne les buckets Supabase Storage d'ImmoVision (idempotent).
//
// Usage : node --env-file=.env scripts/provision-storage-buckets.mjs
// Requiert SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (service role, bypass RLS,
// jamais exposée au front). Rejoue sans danger : un bucket déjà présent est
// laissé tel quel.
import { createClient } from '@supabase/supabase-js';

const url = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceRoleKey) {
  console.error('SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis.');
  process.exit(1);
}

const supabase = createClient(url, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

/** @type {{ id: string, public: boolean, options?: object }[]} */
const BUCKETS = [
  {
    id: 'kyc-documents',
    public: false,
    options: {
      fileSizeLimit: '10MB',
      allowedMimeTypes: ['application/pdf', 'image/jpeg', 'image/png'],
    },
  },
  { id: 'listings', public: true, options: { fileSizeLimit: '10MB' } },
  { id: 'profiles', public: true, options: { fileSizeLimit: '5MB' } },
];

let hadError = false;

for (const bucket of BUCKETS) {
  const { error } = await supabase.storage.createBucket(bucket.id, {
    public: bucket.public,
    ...bucket.options,
  });

  if (!error) {
    console.log(`✓ créé   : ${bucket.id} (public=${bucket.public})`);
    continue;
  }

  // Idempotence : un bucket déjà présent n'est pas une erreur.
  const alreadyExists =
    /exist/i.test(error.message) ||
    error.name === 'BucketAlreadyExists' ||
    /Duplicate/i.test(error.message);

  if (alreadyExists) {
    console.log(`= existe : ${bucket.id} (laissé tel quel)`);
  } else {
    hadError = true;
    console.error(`✗ échec  : ${bucket.id} → ${error.message}`);
  }
}

// Récapitulatif : liste effective des buckets côté Supabase.
const { data: list, error: listError } = await supabase.storage.listBuckets();
if (listError) {
  console.error(`Impossible de lister les buckets : ${listError.message}`);
  process.exit(hadError ? 1 : 0);
}
console.log(
  '\nBuckets présents :',
  list.map((b) => `${b.name}(public=${b.public})`).join(', '),
);

process.exit(hadError ? 1 : 0);
