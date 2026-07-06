import type { Params } from 'nestjs-pino';
import type { IncomingMessage, ServerResponse } from 'node:http';

/**
 * Configuration du logger structuré Pino (F3 — monitoring).
 *
 * `nestjs-pino` branche `pino-http` : chaque requête est loguée automatiquement
 * en JSON avec méthode, URL, status et durée (`responseTime`). On enrichit avec
 * l'`userId` quand la requête est authentifiée (posé par `JwtAuthGuard`).
 *
 * - dev  → sortie lisible (`pino-pretty`, une ligne).
 * - test → silencieux (évite de polluer la sortie des e2e).
 * - prod → JSON brut sur stdout (ingérable par n'importe quel collecteur).
 */

/** Requête express éventuellement enrichie par le JwtAuthGuard (`req.user`). */
interface RequestWithUser extends IncomingMessage {
  user?: { sub?: string; email?: string };
}

const nodeEnv = process.env.NODE_ENV ?? 'development';
const isDev = nodeEnv === 'development';
const isTest = nodeEnv === 'test';

export const loggerConfig: Params = {
  pinoHttp: {
    level:
      process.env.LOG_LEVEL ?? (isTest ? 'silent' : isDev ? 'debug' : 'info'),
    transport: isDev
      ? {
          target: 'pino-pretty',
          options: { singleLine: true, translateTime: 'SYS:HH:MM:ss' },
        }
      : undefined,
    // Ajoute l'identifiant utilisateur (si authentifié) à chaque log de requête.
    customProps: (req: IncomingMessage) => {
      const user = (req as RequestWithUser).user;
      return user?.sub ? { userId: user.sub } : {};
    },
    // Ne jamais logger le token d'autorisation ni les cookies.
    redact: ['req.headers.authorization', 'req.headers.cookie'],
    // Sérialiseur requête minimal : méthode + chemin (pas de corps/headers verbeux).
    serializers: {
      req(req: IncomingMessage & { method?: string; url?: string }) {
        return { method: req.method, url: req.url };
      },
      res(res: ServerResponse) {
        return { statusCode: res.statusCode };
      },
    },
  },
};
