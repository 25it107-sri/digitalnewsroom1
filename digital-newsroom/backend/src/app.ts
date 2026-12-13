import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { api } from './routes';
import { publicSeoRouter } from './routes/public.routes';
import { errorHandler, notFoundHandler } from './middleware/error';

export function createApp() {
  const app = express();

  app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') ?? '*' }));
  app.use(express.json({ limit: '2mb' }));
  app.use('/uploads', express.static(path.resolve(process.env.UPLOAD_DIR || './uploads')));

  app.use('/api', api);
  app.use(publicSeoRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
