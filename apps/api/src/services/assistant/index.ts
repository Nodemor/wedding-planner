import type { Database } from '../../db/client';
import type { Repos } from '../../repos';
import type { Settings } from '../settings';
import { answerBuiltIn } from './builtin';
import { answerWithModel, describeModelError } from './model';
import type { Emit } from './site';

const DEFAULT_DAILY_LIMIT = 300;
type Turn = { role: 'user' | 'assistant'; text: string };

/** The chat on the site. Uses the model once there is a key, and built-in answers otherwise. */
export function createAssistant(db: Database, settings: Settings, publicRepos: () => Repos, model: typeof answerWithModel = answerWithModel) {
  const service = { kind: 'service' } as const;
  const countQuestion = async () =>
    (await db.as(service, (tx) =>
      tx.one<{ questions: number }>(`insert into public.assistant_usage (day, questions) values (current_date, 1)
        on conflict (day) do update set questions = assistant_usage.questions + 1 returning questions`),
    ))!.questions;

  return {
    usesModel: async () => (await settings.group('assistant')) !== null,
    usedToday: async () => (await db.as(service, (tx) => tx.one<{ questions: number }>('select questions from public.assistant_usage where day = current_date')))?.questions ?? 0,

    async answer(all: Turn[], emit: Emit, signal: AbortSignal): Promise<void> {
      // A conversation starts with a question, also after the browser has dropped its oldest lines.
      const messages = all.slice(all.findIndex((m) => m.role === 'user'));
      const s = await settings.group('assistant');
      if (!s || (await countQuestion()) > Number(s.assistant_daily_limit ?? DEFAULT_DAILY_LIMIT)) return answerBuiltIn(publicRepos(), messages, emit);
      let shown = false;
      try {
        await model({ apiKey: s.assistant_key!, model: s.assistant_model, repos: publicRepos(), signal }, messages, (event) => {
          shown = true;
          emit(event);
        });
      } catch (err) {
        if (signal.aborted) return;
        console.error('[assistant]', describeModelError(err));
        if (shown) emit({ type: 'error', message: 'I lost my train of thought. Ask me again.' });
        else await answerBuiltIn(publicRepos(), messages, emit);
      }
    },

    /** For the admin's test button: throws what is wrong in plain words. */
    async test(): Promise<string> {
      const s = await settings.group('assistant');
      if (!s) throw new Error('Add an API key first.');
      let text = '';
      try {
        await model({ apiKey: s.assistant_key!, model: s.assistant_model, repos: publicRepos(), signal: AbortSignal.timeout(45_000) }, [{ role: 'user', text: 'Say hello in one short sentence.' }], (e) => {
          if (e.type === 'text') text += e.text;
        });
      } catch (err) {
        throw new Error(describeModelError(err));
      }
      return text;
    },
  };
}
export type Assistant = ReturnType<typeof createAssistant>;
