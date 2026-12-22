import { describe, it, expect, beforeEach } from 'vitest';
import useUserLocationStore, {
  isLocationPromptDismissed,
  LOCATION_PROMPT_DISMISSED_KEY,
  LOCATION_PROMPT_DISMISS_TTL_MS,
} from './userLocationStore';

describe('location prompt dismissal', () => {
  beforeEach(() => {
    localStorage.clear();
    useUserLocationStore.setState({ promptDismissed: false, status: 'idle' });
  });

  it('Not now is remembered and openPrompt does not reset it', () => {
    useUserLocationStore.getState().setPromptDismissed(true);
    expect(useUserLocationStore.getState().promptDismissed).toBe(true);
    expect(isLocationPromptDismissed()).toBe(true);
    // Auth state changes call openPrompt on every page; it must not
    // bring the prompt back.
    useUserLocationStore.getState().openPrompt();
    expect(useUserLocationStore.getState().promptDismissed).toBe(true);
  });

  it('dismissal survives clearLocation on logout', () => {
    useUserLocationStore.getState().setPromptDismissed(true);
    useUserLocationStore.getState().clearLocation();
    expect(useUserLocationStore.getState().promptDismissed).toBe(true);
  });

  it('dismissal expires after 30 days so the prompt may ask again', () => {
    const dismissedAt = Date.now() - LOCATION_PROMPT_DISMISS_TTL_MS - 1000;
    localStorage.setItem(LOCATION_PROMPT_DISMISSED_KEY, String(dismissedAt));
    expect(isLocationPromptDismissed()).toBe(false);
    useUserLocationStore.getState().openPrompt();
    expect(useUserLocationStore.getState().promptDismissed).toBe(false);
  });

  it('no stored dismissal means the prompt may show', () => {
    expect(isLocationPromptDismissed()).toBe(false);
    useUserLocationStore.getState().openPrompt();
    expect(useUserLocationStore.getState().promptDismissed).toBe(false);
  });
});
