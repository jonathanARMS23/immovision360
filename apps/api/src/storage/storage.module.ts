import { Global, Module } from '@nestjs/common';
import { StorageService } from './storage.service';
import { supabaseClientProvider } from './supabase.provider';

/**
 * Module global : expose `StorageService` à toute l'application sans réimport,
 * même pattern que `PrismaModule`.
 */
@Global()
@Module({
  providers: [supabaseClientProvider, StorageService],
  exports: [StorageService],
})
export class StorageModule {}
