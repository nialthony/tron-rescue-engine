import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config/index.js';
import { apiRouter, rejectSensitiveMaterial } from './routes/index.js';
import { errorHandler, notFound } from './middleware/errors.js';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} is not allowed by CORS`));
      },
    })
  );
  app.use(express.json({ limit: '1mb' }));

  const generalLimiter = rateLimit({
    windowMs: 60_000,
    limit: config.isTest ? 10_000 : 120,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  });
  const sensitiveLimiter = rateLimit({
    windowMs: 60_000,
    limit: config.isTest ? 10_000 : 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
  });

  app.use('/api', generalLimiter);
  app.use('/api/rescue', sensitiveLimiter);
  app.use('/api', rejectSensitiveMaterial);
  app.use('/api', apiRouter);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}