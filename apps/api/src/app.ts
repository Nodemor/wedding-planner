import cors from 'cors';
import express, { Router, type Express } from 'express';
import helmet from 'helmet';
import { authenticate } from './middleware/auth';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import { adminRouter } from './routes/admin';
import { accountRouter, meRouter, sessionRouter } from './routes/auth';
import { bookingsRouter } from './routes/bookings';
import { catalogRouter } from './routes/catalog';
import { chatRouter } from './routes/chat';
import { listingsRouter } from './routes/listings';
import { packagesRouter } from './routes/packages';
import { paymentHooksRouter, paymentsRouter } from './routes/payments';
import { uploadsRouter } from './routes/uploads';
import { portfolioEditsRouter, vendorsRouter } from './routes/vendors';
import { weddingsRouter } from './routes/weddings';
import type { Services } from './services';

export interface AppDeps {
  services: Services;
  corsOrigins: string[];
  /** Public photos. */
  uploadsDir: string;
  /** Bank transfer slips. Private. */
  slipsDir: string;
  /** Offers a pretend card page while no gateway is set up. Never in production. */
  allowTestPayments?: boolean;
  /** True while the database holds the demo vendors; the site says so. */
  isDemo?: () => Promise<boolean>;
  exposeInternals?: boolean;
}

export function createApp(deps: AppDeps): Express {
  const app = express();
  const { auth, audit, repoFactory } = deps.services;

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // the web server passes the visitor's address on
  app.use(helmet());
  app.use(cors({ origin: deps.corsOrigins }));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  const v1 = Router();
  v1.use('/media', express.static(deps.uploadsDir, { immutable: true, maxAge: '1y', index: false, dotfiles: 'ignore' }));
  v1.use('/hooks', paymentHooksRouter(deps.services));
  v1.use('/auth', sessionRouter(deps.services));
  v1.use(authenticate(auth.verify, repoFactory));
  v1.use(audit.staff);
  v1.use('/auth', accountRouter(deps.services));
  v1.use('/me', meRouter(deps.services));
  v1.use('/catalog', catalogRouter({ demo: deps.isDemo ?? (async () => false), services: deps.services }));
  v1.use('/chat', chatRouter(deps.services.assistant));
  v1.use('/vendors', vendorsRouter());
  v1.use('/portfolio-edits', portfolioEditsRouter());
  v1.use('/listings', listingsRouter());
  v1.use('/packages', packagesRouter());
  v1.use('/weddings', weddingsRouter());
  v1.use('/bookings', bookingsRouter());
  v1.use('/uploads', uploadsRouter(deps.uploadsDir));
  v1.use('/payments', paymentsRouter({ ...deps.services, slipsDir: deps.slipsDir, allowTestPayments: deps.allowTestPayments ?? false }));
  v1.use('/admin', adminRouter(deps.services));
  app.use('/api/v1', v1);

  app.use(notFoundHandler);
  app.use(errorHandler({ exposeInternals: deps.exposeInternals ?? false }));

  return app;
}
