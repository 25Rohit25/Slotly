import 'reflect-metadata';
import { config as loadEnvironment } from 'dotenv';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './common/http-exception.filter';
import { validateEnvironment } from './common/config';

async function bootstrap() {
  const localEnv = resolve(process.cwd(), '.env');
  loadEnvironment({ path: existsSync(localEnv) ? localEnv : resolve(process.cwd(), '../../.env') });
  validateEnvironment();
  const app = await NestFactory.create(AppModule, { bodyParser: true });
  app.use(helmet());
  app.use((req: Request, res: Response, next: NextFunction) => {
    const started = Date.now();
    const suppliedId = req.headers['x-request-id'];
    const id = typeof suppliedId === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(suppliedId) ? suppliedId : randomUUID();
    req.headers['x-request-id'] = id;
    res.setHeader('X-Request-ID', id);
    res.on('finish', () => console.info(JSON.stringify({ level: 'info', requestId: id, method: req.method, path: req.path, statusCode: res.statusCode, latencyMs: Date.now() - started })));
    next();
  });
  app.enableCors({ origin: process.env.WEB_ORIGIN || 'http://localhost:3000', credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new ApiExceptionFilter());
  const config = new DocumentBuilder().setTitle('Slotly API').setDescription('Transactional appointment scheduling API').setVersion('1.0').addBearerAuth().build();
  SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
  await app.listen(Number(process.env.PORT || 4000), '0.0.0.0');
}

void bootstrap();
