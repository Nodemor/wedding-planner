import type { AuthService } from '../auth/service';
import type { Database } from '../db/client';
import { createVault } from '../lib/vault';
import { repoFactory } from '../repos';
import { createAssistant } from './assistant';
import type { answerWithModel } from './assistant/model';
import { createAudit } from './audit';
import { createDeliveries } from './deliveries';
import { createMailer, type MakeTransport } from './mailer';
import { createSettings } from './settings';
import { createWhatsapp } from './whatsapp';

export interface ServiceOptions {
  db: Database;
  auth: AuthService;
  /** Opens the stored settings. */
  secret: string;
  siteUrl: string;
  appName: string;
  env?: NodeJS.ProcessEnv;
  /** Tests replace the parts that leave this machine. */
  makeTransport?: MakeTransport;
  fetch?: typeof fetch;
  model?: typeof answerWithModel;
}

export function createServices(o: ServiceOptions) {
  const repos = repoFactory(o.db);
  const settings = createSettings(o.db, createVault(o.secret, 'integration-settings'), o.env ?? {});
  const mailer = createMailer(settings, { name: o.appName, url: o.siteUrl }, o.makeTransport);
  const whatsapp = createWhatsapp(settings, o.siteUrl, o.fetch);
  return {
    db: o.db,
    auth: o.auth,
    siteUrl: o.siteUrl,
    repoFactory: repos,
    settings,
    mailer,
    whatsapp,
    deliveries: createDeliveries(o.db, mailer, whatsapp),
    audit: createAudit(o.db),
    assistant: createAssistant(o.db, settings, () => repos(), o.model),
  };
}
export type Services = ReturnType<typeof createServices>;
