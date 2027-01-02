import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Redirect } from 'expo-router';

import { hadAccount } from '../src/lib/demo';
import { beginDone } from '../src/lib/beginStore';
import { useSession } from '../src/lib/useSession';
import { useTheme } from '../src/theme/ThemeContext';
import { monologueRoomsShown, useLocale } from '../src/i18n';

/**
 * The stage door. Decides where a launch lands: anyone without an account onto
 * the first visit (app/begin.tsx) until it has been walked; anyone signed in onto
 * the home, with their book and their board. It
 * renders nothing but the dark stage while the session is read, so the app
 * never flashes the wrong screen: the splash's warm near-black carries
 * straight through to here.
 */
export default function StageDoor() {
  const { loading, isAuthenticated } = useSession();
  const { colors: c } = useTheme();
  const locale = useLocale();
  // Someone who has had an account here has seen the front door: Search.
  const [seen, setSeen] = useState<boolean | null>(null);
  useEffect(() => { hadAccount().then(setSeen).catch(() => setSeen(false)); }, []);
  // The first visit is walked once. Left for the app without an account, the next launch is Search.
  const [begun, setBegun] = useState<boolean | null>(null);
  useEffect(() => { beginDone().then(setBegun).catch(() => setBegun(false)); }, []);

  if (loading || seen === null || begun === null) {
    return <View style={{ flex: 1, backgroundColor: c.background }} />;
  }

  // A stranger opens on the promise until there has been an account on this phone.
  // Turkish has no monologue rooms and no English demo: the scene partner is home.
  if (!monologueRoomsShown(locale)) return <Redirect href="/rehearse" />;
  return <Redirect href={isAuthenticated || seen || begun ? '/search' : '/begin'} />;
}
