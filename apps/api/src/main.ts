// ⚠️ DOIT rester la toute première importation (instrumente Sentry au chargement).
import './instrument';
import { sentryEnabled } from './instrument';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  // Utilise Pino comme logger applicatif Nest (remplace le logger console par défaut).
  app.useLogger(app.get(Logger));

  // Origines CORS : liste séparée par des virgules dans FRONTEND_URL
  // (marketplace web + visite virtuelle 360). Défaut dev = les deux.
  // Le 3002 est toujours ajouté par sécurité, puis dédupliqué/nettoyé.
  const allowedOrigins = [
    ...new Set(
      (process.env.FRONTEND_URL ?? 'http://localhost:3000,http://localhost:3002')
        .split(',')
        .concat(['http://localhost:3002'])
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    ),
  ];

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('ImmoVision API')
    .setDescription('API REST du SaaS immobilier premium ImmoVision')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const port = process.env.PORT ?? 3001;
  await app.listen(port);

  const logger = app.get(Logger);
  logger.log(`ImmoVision API running on http://localhost:${port}`);
  logger.log(`Swagger docs: http://localhost:${port}/api/docs`);
  logger.log(
    `Sentry: ${sentryEnabled ? 'enabled' : 'disabled (no SENTRY_DSN)'}`,
  );
}

// `void` : bootstrap est un point d'entrée fire-and-forget (rien n'attend sa
// promesse) — explicite l'intention et satisfait no-floating-promises.
void bootstrap();
