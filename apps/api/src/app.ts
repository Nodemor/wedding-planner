import cors from 'cors';
import express, { Router, type Express } from 'express';
import helmet from 'helmet';
import type { AuthService } from './auth/service';
import { authenticate } from './middleware/auth';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import type { RepoFactory } from './repos';
import { adminRouter } from './routes/admin';
import { meRouter, sessionRouter } from './routes/auth';
import { bookingsRouter } from './routes/bookings';
import { catalogRouter } from './routes/catalog';
import { listingsRouter } from './routes/listings';
import { packagesRouter } from './routes/packages';
import { uploadsRouter } from './routes/uploads';
import { portfolioEditsRouter, vendorsRouter } from './routes/vendors';
import { weddingsRouter } from './routes/weddings';
import type { Notifier } from './services/notifier';

export interface AppDeps {
  repoFactory: RepoFactory;
  auth: AuthService;
  notifier: Notifier;
  corsOrigins: string[];
  uploadsDir: string;
  /** True while the database holds the demo vendors; the site says so. */
  isDemo?: () => Promise<boolean>;
  exposeInternals?: boolean;
}

export function createApp(deps: AppDeps): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // behind Nginx
  app.use(helmet());
  app.use(cors({ origin: deps.corsOrigins }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  const v1 = Router();
  v1.use('/media', express.static(deps.uploadsDir, { immutable: true, maxAge: '1y', index: false, dotfiles: 'ignore' }));
  v1.use('/auth', sessionRouter(deps.auth));
  v1.use(authenticate(deps.auth.verify, deps.repoFactory));
  v1.use('/me', meRouter(deps.auth));
  v1.use('/catalog', catalogRouter({ demo: deps.isDemo ?? (async () => false) }));
  v1.use('/vendors', vendorsRouter());
  v1.use('/portfolio-edits', portfolioEditsRouter());
  v1.use('/listings', listingsRouter());
  v1.use('/packages', packagesRouter());
  v1.use('/weddings', weddingsRouter(deps.notifier));
  v1.use('/bookings', bookingsRouter(deps.notifier));
  v1.use('/uploads', uploadsRouter(deps.uploadsDir));
  v1.use('/admin', adminRouter());
  app.use('/api/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler({ exposeInternals: deps.exposeInternals ?? false }));

  return app;
}
