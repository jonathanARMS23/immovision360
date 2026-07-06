import { Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_CLIENT } from './storage.constants';

/**
 * Provider du client Supabase configuré avec la SERVICE ROLE KEY.
 *
 * ⚠️ La service role key contourne les Row Level Security policies : ce client
 * ne doit servir QU'au stockage de fichiers côté serveur, jamais être exposé au
 * front. L'authentification applicative reste JWT + bcrypt custom (cf. CLAUDE.md),
 * Supabase n'est utilisé ici que pour Postgres (via Prisma) et Storage.
 */
export const supabaseClientProvider: Provider = {
  provide: SUPABASE_CLIENT,
  inject: [ConfigService],
  useFactory: (config: ConfigService) => {
    const url = config.get<string>('SUPABASE_URL');
    const serviceRoleKey = config.get<string>('SUPABASE_SERVICE_ROLE_KEY');

    if (!url || !serviceRoleKey) {
      throw new Error(
        'SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis pour le StorageService',
      );
    }

    return createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  },
};
