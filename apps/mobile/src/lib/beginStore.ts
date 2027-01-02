import AsyncStorage from '@react-native-async-storage/async-storage';

import { BEGIN_KEY, type BeginState, FRESH, STEPS } from './begin';

/** What the phone remembers of the first visit (src/lib/begin.ts), so a flow left halfway comes back where it was. */

export async function loadBegin(): Promise<BeginState> {
  try {
    const raw = await AsyncStorage.getItem(BEGIN_KEY);
    if (!raw) return FRESH;
    const s = { ...FRESH, ...(JSON.parse(raw) as Partial<BeginState>) };
    return STEPS.includes(s.step) ? s : { ...s, step: 'welcome' };
  } catch {
    return FRESH;
  }
}

export async function saveBegin(s: BeginState): Promise<void> {
  try { await AsyncStorage.setItem(BEGIN_KEY, JSON.stringify(s)); } catch { /* asked again at worst */ }
}

/** The flow is behind this phone: finished, or left for the app. */
export async function beginDone(): Promise<boolean> {
  return (await loadBegin()).done;
}
