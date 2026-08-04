/**
 * API key handling. Priority:
 *   1. Key pasted in the UI → sessionStorage (dies with the tab, never on disk)
 *   2. VITE_ANTHROPIC_API_KEY from .env.local — local-dev convenience only
 * Nothing is ever sent anywhere except api.anthropic.com, and never committed.
 */
const STORAGE_KEY = 'doa_anthropic_key'

export function getApiKey(): string {
  return sessionStorage.getItem(STORAGE_KEY) ?? (import.meta.env.VITE_ANTHROPIC_API_KEY as string | undefined) ?? ''
}

export function setApiKey(key: string) {
  if (key.trim() === '') sessionStorage.removeItem(STORAGE_KEY)
  else sessionStorage.setItem(STORAGE_KEY, key.trim())
}

export const keyLooksValid = (key: string) => /^sk-ant-/.test(key.trim())
