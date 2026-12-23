// What a visitor typed on the home page, kept until they have an account to save it to.

const KEY = 'wedding-draft';
export interface WeddingDraft {
  title?: string;
  date?: string;
}

export function saveDraft(draft: WeddingDraft) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Storage can be blocked; the plan form just starts empty.
  }
}
export function readDraft(): WeddingDraft {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as WeddingDraft;
  } catch {
    return {};
  }
}
export function clearDraft() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was stored.
  }
}
