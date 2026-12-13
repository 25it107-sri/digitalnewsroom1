import express from 'express';
import cors from 'cors';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { api } from './routes';
import { publicSeoRouter } from './routes/public.routes';
import { errorHandler, notFoundHandler } from './middleware/error';

export function createApp() {
  const app = express();
  const allowedOrigins = [process.env.FRONTEND_URL, process.env.CORS_ORIGIN]
    .filter((value): value is string => !!value)
    .flatMap((value) => value.split(','))
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (!allowedOrigins.length) allowedOrigins.push('*');

  app.use(
    cors({
      origin: (origin, callback) => {
        callback(null, !origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin));
      },
    }),
  );
  app.use(express.json({ limit: '2mb' }));
  app.use('/uploads', express.static(path.resolve(process.env.UPLOAD_DIR || './uploads')));

  app.use('/api', api);
  app.use('/api', notFoundHandler);
  app.use(publicSeoRouter);

  const frontendDist = [
    path.resolve(__dirname, '../../frontend/dist'),
    path.resolve(__dirname, '../../../frontend/dist'),
  ].find(existsSync);
  if (frontendDist) {
    app.use(express.static(frontendDist));
    app.get('*', (req, res, next) => {
      if (!req.accepts('html')) return next();
      res.sendFile(path.join(frontendDist, 'index.html'), (err) => {
        if (err) next(err);
      });
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
