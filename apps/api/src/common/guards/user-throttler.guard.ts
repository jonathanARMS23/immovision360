import { Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import {
  ThrottlerGuard,
  getOptionsToken,
  getStorageToken,
} from '@nestjs/throttler';
import type {
  ThrottlerModuleOptions,
  ThrottlerStorage,
} from '@nestjs/throttler';
import type { Request } from 'express';

interface JwtPayload {
  sub?: string;
  email?: string;
}

/**
 * ThrottlerGuard custom :
 *  - Tracke par userId (extrait du JWT Bearer) si un token valide est présent,
 *    sinon fallback sur l'IP de la requête.
 *  - Permet un rate limit "par utilisateur" sur des endpoints non protégés par
 *    JwtAuthGuard (ex: POST /ai/chat qui accepte aussi des requêtes anonymes).
 *  - Le message d'erreur 429 est explicite et exploitable côté front.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  constructor(
    @Inject(getOptionsToken()) options: ThrottlerModuleOptions,
    @Inject(getStorageToken()) storageService: ThrottlerStorage,
    reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {
    super(options, storageService, reflector);
  }

  protected override getTracker(req: Request): Promise<string> {
    const auth = req.headers?.authorization;

    if (auth && auth.startsWith('Bearer ')) {
      const token = auth.slice('Bearer '.length).trim();

      if (token) {
        try {
          // getOrThrow : cohérent avec le boot (F4) — JWT_SECRET garanti présent
          // au démarrage, plus de fallback 'fallback-secret'.
          const secret = this.configService.getOrThrow<string>('JWT_SECRET');
          const payload = this.jwtService.verify<JwtPayload>(token, { secret });
          if (payload?.sub) {
            return Promise.resolve(`user:${payload.sub}`);
          }
        } catch {
          // Token invalide/expiré : on retombe sur le tracker IP ci-dessous.
        }
      }
    }

    const ip = req.ip ?? req.socket?.remoteAddress ?? 'unknown';
    return Promise.resolve(`ip:${ip}`);
  }

  protected override getErrorMessage(): Promise<string> {
    return Promise.resolve(
      'ARIA_RATE_LIMITED: Trop de requêtes, merci de patienter avant de réessayer.',
    );
  }
}
