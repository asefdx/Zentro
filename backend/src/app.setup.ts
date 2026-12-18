import { INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import type { Application } from 'express';
import { normalizeOrigin, originCheck } from './common/origin-check.js';
import { parseTrustProxy } from './config/env.validation.js';

/**
 * Shared HTTP configuration. Used by main.ts and by the e2e tests so the tests
 * exercise exactly the same middleware, prefix, CORS and validation as production.
 */
export function configureApp(app: INestApplication): void {
  // Behind a reverse proxy (Render, Vercel, nginx...) every request seems to come from the proxy,
  // so the rate limiter would count all visitors as one. TRUST_PROXY = number of proxies in front.
  const trustProxy = parseTrustProxy(process.env.TRUST_PROXY);
  if (trustProxy !== false) {
    (app.getHttpAdapter().getInstance() as Application).set('trust proxy', trustProxy);
  }

  const frontendOrigin = normalizeOrigin(
    process.env.FRONTEND_URL ?? 'http://localhost:3000',
  );

  app.use(helmet());
  app.use(cookieParser());
  // Browser requests that change data must come from the frontend (CSRF defence in depth).
  app.use(originCheck(frontendOrigin));
  app.setGlobalPrefix('api');

  // Only the configured frontend origin may call the API (with cookies).
  app.enableCors({
    origin: frontendOrigin,
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
}
