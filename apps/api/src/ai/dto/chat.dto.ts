import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ChatDto {
  @IsString()
  @MaxLength(800)
  message: string;

  @IsOptional()
  @IsString()
  roomContext?: string;

  /**
   * Bien réellement visité. Sert à construire dynamiquement le contexte
   * « Propriété actuelle » du prompt système d'ARIA (grounding par bien).
   * Optionnel : sans lui, ARIA reste générique (pas de données de bien).
   *
   * Volontairement `@IsString()` et non `@IsUUID()` : les fixtures de seed
   * utilisent des identifiants au format UUID mais non conformes RFC 4122
   * (nibble de version à 0), et le reste de l'API accepte les ids en string
   * simple (pas de `ParseUUIDPipe`). Un id inexistant dégrade proprement sur le
   * prompt générique (cf. `AiService.buildSystemPrompt`).
   */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  propertyId?: string;
}
