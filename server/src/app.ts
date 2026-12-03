import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config/index.js';
import { apiRouter, rejectSensitiveMaterial } from './routes/index.js';
import { errorHandler, notFound } from './middleware/errors.js';

export function createApp() {
  const app = express();
  // Render/Railway terminate TLS at one reverse proxy. Trusting that hop lets
  // express-rate-limit identify clients without enabling permissive `true`.
  if (config.trustProxy > 0) app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || config.corsOrigins.includes('*') || config.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        // GitHub Pages project sites and E2B live previews are common
        // deployment/test origins. They are allowed explicitly so a static
        // frontend can connect to this API without weakening other origins.
        const allowedPatterns = [
          /^https:\/\/[a-z0-9-]+\.github\.io$/i,
          /^https:\/\/\d+-[a-z0-9-]+\.e2b\.app$/i,
          /^https:\/\/[a-z0-9-]+\.onrender\.com$/i,
          /^https:\/\/[a-z0-9-]+\.up\.railway\.app$/i,
        ];
        if (allowedPatterns.some((re) => re.test(origin))) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} is not allowed by CORS`));
      },
    })
  );
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof Error && /not allowed by CORS/.test(err.message)) {
      res.status(403).json({ error: err.message });
      return;
    }
    next(err);
  });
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