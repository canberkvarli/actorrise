import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { usePathname } from 'expo-router';
import * as Haptics from 'expo-haptics';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { PaperCard } from './PaperCard';
import { PrimaryPill } from './PrimaryPill';
import { StageDirection } from './StageDirection';
import { WeekMarks } from './WeekMarks';
import { useL, useLocale } from '../i18n';
import { DEFAULT_HOUR, hourLabel, KNOCK_HOURS, type KnockGoal, roomForAsk } from '../lib/knockRules';
import { answerKnock, type KnockAnswer, type KnockReason, noteKnockShown, onKnockAsk } from '../lib/nudges';
import { suppressThisSession } from '../lib/reviewMoments';
import { useTheme } from '../theme/ThemeContext';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * The ghost light introduces itself: a small lit page in the middle of the
 * stage after a read, a save or a finished run. What are you here for, then
 * when, then iOS asks. Picking a goal first is the point: a yes to something
 * they chose, not to "notifications".
 *
 * "Not now" is a no; tapping beside the card only puts it away. How often it
 * may come back is src/lib/knockRules.ts. While it is up the rating note stays
 * away for the session, so two pages never land on top of each other.
 */
export function KnockNoteHost() {
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  pathRef.current = pathname;
  const [open, setOpen] = useState<KnockReason | null>(null);
  const up = useRef(false);

  useEffect(
    () =>
      onKnockAsk((reason) => {
        if (up.current || !roomForAsk(pathRef.current, reason)) return;
        up.current = true;
        suppressThisSession();
        void noteKnockShown(reason);
        setOpen(reason);
      }),
    [],
  );

  if (!open) return null;
  return <KnockNote reason={open} onDone={() => { up.current = false; setOpen(null); }} />;
}

function KnockNote({ reason, onDone }: { reason: KnockReason; onDone: () => void }) {
  const { colors: c } = useTheme();
  const L = useL();
  const locale = useLocale();
  const reduce = useReducedMotion();
  const shown = useSharedValue(0);
  const [goal, setGoal] = useState<KnockGoal | null>(null);
  const [hour, setHour] = useState<number>(DEFAULT_HOUR);

  useEffect(() => {
    shown.value = withTiming(1, { duration: reduce ? 160 : 380 });
  }, [reduce, shown]);

  const style = useAnimatedStyle(() => ({
    opacity: shown.value,
    transform: [
      { translateY: reduce ? 0 : (1 - shown.value) * 16 },
      { scale: reduce ? 1 : 0.96 + 0.04 * shown.value },
    ],
  }));
  const scrimStyle = useAnimatedStyle(() => ({ opacity: shown.value * 0.42 }));

  const closing = useRef(false);
  const close = (answer: KnockAnswer) => {
    if (closing.current) return;
    closing.current = true;
    void answerKnock(answer);
    shown.value = withTiming(0, { duration: reduce ? 120 : 240 }, (finished) => {
      if (finished) runOnJS(onDone)();
    });
  };

  const goals: { k: KnockGoal; label: string }[] = [
    { k: 'audition', label: L('I have an audition', 'Seçmem var') },
    { k: 'weekly', label: L('A new piece every week', 'Her hafta yeni bir parça') },
    { k: 'daily', label: L('Ten minutes a day', 'Günde on dakika') },
  ];
  const pick = (fn: () => void) => { Haptics.selectionAsync().catch(() => {}); fn(); };
  const body = { marginTop: 10, fontFamily: 'BricolageGrotesque_500Medium', fontSize: 15, lineHeight: 22, color: c.paperBody } as const;

  return (
    <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'center' }}>
      <AnimatedPressable
        onPress={() => close({ yes: false, dismissed: true })}
        accessibilityRole="button"
        accessibilityLabel={L('Close', 'Kapat')}
        style={[scrimStyle, { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: '#130b08' }]}
      />
      <Animated.View pointerEvents="box-none" style={[style, { paddingHorizontal: 24 }]}>
        <PaperCard shadow={6} rotate={0.4} style={{ padding: 20 }}>
          <StageDirection on="paper">{L('(the ghost light, flickering.)', '(sahnede tek bir ışık, titreyerek.)')}</StageDirection>
          <Text style={{ marginTop: 6, fontFamily: 'InstrumentSerif_400Regular', fontSize: 32, lineHeight: 36, letterSpacing: -0.5, color: c.paperInk }}>
            {goal ? L('When should I knock?', 'Ne zaman kapını çalayım?') : L('What are you here for?', 'Seni buraya ne getirdi?')}
          </Text>

          {goal === null ? (
            <>
              {reason === 'curtain' ? (
                <View style={{ marginTop: 16, marginBottom: 4 }}><WeekMarks week={[false, false, false, false, false, false, false]} stamp size={30} /></View>
              ) : null}
              <Text style={body}>{L("I'm the light they leave on when everyone goes home. I can keep an eye on you too.", 'Herkes evine gidince açık bırakılan ışığım. İstersen sana da göz kulak olurum.')}</Text>
              <View style={{ marginTop: 16, gap: 8 }}>
                {goals.map((g) => (
                  <Pressable
                    key={g.k}
                    onPress={() => pick(() => setGoal(g.k))}
                    accessibilityRole="button"
                    style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', paddingHorizontal: 16, borderRadius: 24, borderWidth: 1.5, borderColor: c.paperInk, opacity: pressed ? 0.6 : 1 })}
                  >
                    <Text style={{ fontFamily: 'BricolageGrotesque_700Bold', fontSize: 15, color: c.paperInk }}>{g.label}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : (
            <>
              <Text style={body}>{L("Once a day at most, and only when you've been away. If you don't come, I go quiet.", 'Günde en fazla bir kere, o da sen uğramadıysan. Gelmezsen susarım.')}</Text>
              <View style={{ marginTop: 16, flexDirection: 'row', gap: 8 }}>
                {KNOCK_HOURS.map((h) => {
                  const on = h === hour;
                  return (
                    <Pressable
                      key={h}
                      onPress={() => pick(() => setHour(h))}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      style={{ flex: 1, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 23, borderWidth: 1.5, borderColor: c.paperInk, backgroundColor: on ? c.paperInk : 'transparent' }}
                    >
                      <Text style={{ fontFamily: 'BricolageGrotesque_700Bold', fontSize: 14, color: on ? '#fff8ea' : c.paperInk }}>{hourLabel(h, locale)}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <PrimaryPill label={L('Leave the light on', 'Işığı açık bırak')} height={46} block style={{ marginTop: 16 }} onPress={() => close({ yes: true, goal, hour })} />
            </>
          )}

          <Pressable
            onPress={() => close({ yes: false, dismissed: false })}
            accessibilityRole="button"
            hitSlop={12}
            style={{ paddingVertical: 10, alignItems: 'center', marginTop: 6 }}
          >
            <Text style={{ fontFamily: 'CourierPrime_400Regular_Italic', fontSize: 14, letterSpacing: 0.6, color: c.paperMuted }}>{L('not now', 'şimdi değil')}</Text>
          </Pressable>
        </PaperCard>
      </Animated.View>
    </View>
  );
}
