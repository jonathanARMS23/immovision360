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

  const allowedOrigins = (process.env.FRONTEND_URL ?? 'http://localhost:3000')
    .split(',')
    .concat(['http://localhost:3002']);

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
