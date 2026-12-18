import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';
import { AUTH_COOKIE_NAME } from './auth/auth.constants.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app);

  // The interactive API docs list every route, including admin ones. Handy while developing, but
  // there is no reason to publish them in production unless SWAGGER_ENABLED=true is set on purpose.
  const docsEnabled =
    process.env.NODE_ENV !== 'production' ||
    process.env.SWAGGER_ENABLED === 'true';
  if (docsEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('ZENTRO API')
      .setDescription('REST API for the ZENTRO e-commerce store')
      .setVersion('0.1.0')
      .addCookieAuth(AUTH_COOKIE_NAME)
      .build();
    SwaggerModule.setup(
      'api/docs',
      app,
      SwaggerModule.createDocument(app, swaggerConfig),
    );
  }

  await app.listen(process.env.PORT ?? 4000);
}
await bootstrap();
