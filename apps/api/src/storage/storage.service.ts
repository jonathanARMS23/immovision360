import {
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { SupabaseClient } from '@supabase/supabase-js';
import { SUPABASE_CLIENT, StorageBucketName } from './storage.constants';

export interface UploadFileParams {
  bucket: StorageBucketName;
  /** Chemin de destination dans le bucket, ex. `userId/uuid.pdf`. */
  path: string;
  file: Buffer;
  contentType: string;
  /** Écrase un objet existant au même chemin (défaut: false). */
  upsert?: boolean;
}

/**
 * Service de stockage de fichiers générique au-dessus de Supabase Storage.
 * Réutilisable par n'importe quel module (KYC ici ; photos d'annonces en C1).
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);

  constructor(
    @Inject(SUPABASE_CLIENT) private readonly supabase: SupabaseClient,
  ) {}

  /** Upload un buffer dans un bucket, retourne le chemin de stockage. */
  async upload(params: UploadFileParams): Promise<{ path: string }> {
    const { data, error } = await this.supabase.storage
      .from(params.bucket)
      .upload(params.path, params.file, {
        contentType: params.contentType,
        upsert: params.upsert ?? false,
      });

    if (error || !data) {
      this.logger.error(
        `Upload échoué (${params.bucket}/${params.path}) : ${error?.message ?? 'réponse vide'}`,
      );
      throw new InternalServerErrorException("Échec de l'upload du fichier");
    }

    return { path: data.path };
  }

  /**
   * Génère une URL signée à durée limitée pour un objet d'un bucket privé
   * (ex. `kyc-documents`). `expiresIn` en secondes (défaut 1h).
   */
  async createSignedUrl(
    bucket: StorageBucketName,
    path: string,
    expiresIn = 3600,
  ): Promise<string> {
    const { data, error } = await this.supabase.storage
      .from(bucket)
      .createSignedUrl(path, expiresIn);

    if (error || !data) {
      this.logger.error(
        `Signed URL échouée (${bucket}/${path}) : ${error?.message ?? 'réponse vide'}`,
      );
      throw new InternalServerErrorException(
        "Échec de génération de l'URL signée",
      );
    }

    return data.signedUrl;
  }

  /** URL publique d'un objet d'un bucket à lecture publique (ex. `listings`). */
  getPublicUrl(bucket: StorageBucketName, path: string): string {
    const { data } = this.supabase.storage.from(bucket).getPublicUrl(path);
    return data.publicUrl;
  }

  /** Supprime un ou plusieurs objets d'un bucket. */
  async remove(bucket: StorageBucketName, paths: string[]): Promise<void> {
    const { error } = await this.supabase.storage.from(bucket).remove(paths);
    if (error) {
      this.logger.error(`Suppression échouée (${bucket}) : ${error.message}`);
      throw new InternalServerErrorException(
        'Échec de la suppression du fichier',
      );
    }
  }
}
