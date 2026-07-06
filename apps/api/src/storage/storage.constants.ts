/**
 * Token d'injection du client Supabase (service role) et référentiel des
 * buckets Storage du projet.
 *
 * Buckets (à créer côté dashboard Supabase — voir docs/features/f1-supabase-storage.md) :
 * - `listings`       : photos d'annonces. Lecture PUBLIQUE. Branché en C1 (pas ici).
 * - `kyc-documents`  : pièces KYC. PRIVÉ — jamais de lecture publique, accès via URL signée à durée limitée.
 * - `profiles`       : avatars utilisateurs. Lecture PUBLIQUE. (prévu, non branché ici)
 */
export const SUPABASE_CLIENT = 'SUPABASE_CLIENT';

export const StorageBucket = {
  LISTINGS: 'listings',
  KYC_DOCUMENTS: 'kyc-documents',
  PROFILES: 'profiles',
} as const;

export type StorageBucketName =
  (typeof StorageBucket)[keyof typeof StorageBucket];
