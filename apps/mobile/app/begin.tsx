import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { StageBackdrop } from '../src/components/StageBackdrop';
import { SpotlightHero } from '../src/components/SpotlightHero';
import { GhostLight } from '../src/components/GhostLight';
import { PaperCard } from '../src/components/PaperCard';
import { PrimaryPill } from '../src/components/PrimaryPill';
import { Sketch, type SketchName } from '../src/components/Sketches';
import { StageDirection } from '../src/components/StageDirection';
import { WeekMarks } from '../src/components/WeekMarks';
import { useStageMotion } from '../src/hooks/useStageMotion';
import { useCatalogueSize } from '../src/hooks/useCatalogueSize';
import { useEntitlement } from '../src/hooks/useEntitlement';
import { useGuided } from '../src/hooks/useScenePartner';
import { useTonight } from '../src/hooks/useTonight';
import { getRehearsalScene } from '../src/api/rehearsal';
import type { ScenePayload } from '../src/rehearsal/contract';
import { sameCharacter } from '../src/rehearsal/contract';
import { openerOf } from '../src/rehearsal/opener';
import { track } from '../src/lib/analytics';
import {
  askFor,
  type BeginGoal,
  type BeginHouse,
  type BeginState,
  type BeginStep,
  type BeginWhen,
  hourWord,
  knockGoalOf,
  nextStep,
  partnerLine,
  planFor,
  prevStep,
  progressOf,
  STEPS,
} from '../src/lib/begin';
import { loadBegin, saveBegin } from '../src/lib/beginStore';
import { firstScenes, markDemoSeen } from '../src/lib/demo';
import { DEFAULT_HOUR, hourLabel } from '../src/lib/knockRules';
import { notificationsDenied } from '../src/lib/notifications';
import { answerKnock } from '../src/lib/nudges';
import { PLAYS_KEY, type Plays } from '../src/lib/plays';
import { useSession } from '../src/lib/useSession';
import { useTheme } from '../src/theme/ThemeContext';
import { roomFor } from './first-night';
import { WORKING_ON_KEY } from './welcome';

const SERIF = 'InstrumentSerif_400Regular';
const SERIF_I = 'InstrumentSerif_400Regular_Italic';
const SANS = 'BricolageGrotesque_500Medium';
const SANS_B = 'BricolageGrotesque_600SemiBold';
const CAP = 'BricolageGrotesque_700Bold';
const MONO = 'CourierPrime_400Regular';
const MONO_B = 'CourierPrime_700Bold';

/** The first scene of the first visit: the lightest of the three, eight short lines. */
const FIRST_KEY = 'flirt';
/** A tap shows its answer for this long, then moves on: long enough to see, short enough not to wait. */
const ANSWER_MS = 260;

/**
 * The first visit, before there is an account and before anything is sold.
 *
 * One idea a screen, one tap a question: what you are working on, when it is
 * (an audition or a role only), where you play. Then the two things the app
 * does: the shelf you ask like a teacher, and the scene partner, run for real
 * on one of the first scenes (eight lines, audio already made, never metered).
 * The win, a night on the week, the hour to be called, and the plan, every
 * line of it made from what was answered (src/lib/begin.ts). Only then the
 * offer (app/paywall.tsx, `why=begin`), and last the account that keeps it.
 *
 * Every question has a way past it and no answer is a fine answer: it reads
 * as keeping sharp. Nothing here is asked twice: the answers are kept on the
 * phone as they are given, so a visit left halfway comes back to its step,
 * and the welcome (app/welcome.tsx) takes them over when the account is made.
 *
 * `stage=win` is the way back from the scene, `stage=keep` from the offer.
 */
export default function Begin() {
  const router = useRouter();
  const qc = useQueryClient();
  const { colors: c } = useTheme();
  const { tiltX, tiltY } = useStageMotion();
  const { height } = useWindowDimensions();
  const { session, isAuthenticated } = useSession();
  const { isPaid } = useEntitlement();
  const { stage, heard: heardParam, of: ofParam, peek, goal: peekGoal } = useLocalSearchParams<{ stage?: string; heard?: string; of?: string; peek?: string; goal?: string }>();
  const heard = Number(heardParam ?? '0') || 0;
  const of = Number(ofParam ?? '0') || 0;

  const [s, setS] = useState<BeginState | null>(null);
  const [canAskCall, setCanAskCall] = useState(true);
  const busy = useRef(false);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const kept = await loadBegin();
      const denied = await notificationsDenied();
      if (!alive) return;
      setCanAskCall(!denied);
      if (stage === 'win') { const next = { ...kept, ran: true, step: 'win' as const }; setS(next); void saveBegin(next); return; }
      if (stage === 'keep') { const next = { ...kept, step: 'keep' as const }; setS(next); void saveBegin(next); return; }
      // A development build opens any step by link, to look at it: ghostlight://begin?peek=plan&goal=audition
      if (__DEV__ && peek && (STEPS as readonly string[]).includes(peek)) {
        setS({ ...kept, step: peek as BeginStep, goal: (peekGoal as BeginGoal) ?? kept.goal, when: kept.when ?? (peekGoal ? 'week' : null) });
        return;
      }
      setS(kept);
    })();
    return () => { alive = false; };
  }, [stage, peek, peekGoal]);

  const patch = useCallback((p: Partial<BeginState>) => {
    setS((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...p };
      void saveBegin(next);
      return next;
    });
  }, []);

  const step = s?.step ?? 'welcome';
  useEffect(() => { if (s) track('begin_step', { step, goal: s.goal ?? 'none' }); /* once a step */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, Boolean(s)]);

  const go = useCallback((to: BeginStep, p: Partial<BeginState> = {}) => { busy.current = false; patch({ ...p, step: to }); }, [patch]);
  const forward = useCallback((p: Partial<BeginState> = {}) => {
    if (!s) return;
    const merged = { ...s, ...p };
    go(nextStep(merged.step, merged, { canAskCall }), p);
  }, [s, go, canAskCall]);
  const back = () => {
    if (!s) return;
    const to = prevStep(s.step, s);
    if (!to) return;
    Haptics.selectionAsync().catch(() => {});
    go(to);
  };

  /** A tap on an answer: shown, then on. One at a time, so a double tap is one answer. */
  const answer = (name: string, value: string, p: Partial<BeginState>, after?: () => void) => {
    if (busy.current) return;
    busy.current = true;
    track('begin_answer', { step: name, answer: value });
    after?.();
    setTimeout(() => forward(p), ANSWER_MS);
  };

  /** Out of the flow for good, into the app. */
  const leave = useCallback((to: 'account' | 'look' | 'room', href: Href) => {
    if (!s) return;
    track('begin_done', { to, goal: s.goal ?? 'none', ran: s.ran });
    void saveBegin({ ...s, done: true });
    void markDemoSeen();
    // The sign-in sheet carries on by itself (to the welcome, which takes the answers over).
    if (to === 'account') { handed.current = true; router.push(href); return; }
    try { router.dismissAll(); } catch { /* this is the root */ }
    router.replace(href);
  }, [s, router]);

  const room = useMemo<Href>(() => ({ pathname: '/first-night', params: { room: roomFor(s?.goal), ...(s?.when === 'week' ? { pre: 'week' } : {}) } }) as Href, [s?.goal, s?.when]);

  // The account is the last thing asked. Someone who already has one (a sign-in
  // from the welcome screen, or from the sheet after buying) goes straight to their room.
  const handed = useRef(false);
  useEffect(() => {
    if (!s || !isAuthenticated || handed.current) return;
    handed.current = true;
    if (s.step === 'keep') leave('room', room);
    // Signed in from the first screen: the sheet goes to Search itself. Only the flow is closed.
    else if (s.step === 'welcome') void saveBegin({ ...s, done: true });
    else handed.current = false;
  }, [s, isAuthenticated, leave, room]);

  /* ------------------------------------------------------- the first scene */

  const guided = useGuided(Boolean(session));
  const scene = useMemo(() => {
    const all = firstScenes(guided.data);
    return all.find((x) => x.key === FIRST_KEY) ?? all[0] ?? null;
  }, [guided.data]);
  const [lines, setLines] = useState<ScenePayload | null>(null);
  // Pulled down while the questions are being answered, so Start has nothing to wait for.
  useEffect(() => {
    if (!session || !scene) return;
    let alive = true;
    qc.fetchQuery({ queryKey: ['rehearsal-scene', scene.scene_id], queryFn: ({ signal }) => getRehearsalScene(scene.scene_id, signal), staleTime: 60_000 })
      .then((p) => { if (alive) setLines(p); })
      .catch(() => { /* the run asks the network itself */ });
    return () => { alive = false; };
  }, [session, scene, qc]);
  const me = scene ? openerOf(scene, lines?.lines) ?? scene.characters[0]?.name ?? null : null;
  const other = scene && me ? scene.characters.find((ch) => !sameCharacter(ch.name, me))?.name ?? null : null;

  const startScene = () => {
    if (!scene || !me) return;
    track('begin_scene', { how: 'begun', heard: 0, of: 0 });
    router.push({ pathname: '/play/[id]', params: { id: String(scene.scene_id), from: 'begin', guided: 'pick', cast: me, voices: '{}', key: scene.key } });
  };
  /** Cannot talk, or the house is dark: the plan does not wait on the scene, and does not claim it. */
  const skipScene = (how: 'skipped' | 'failed') => {
    Haptics.selectionAsync().catch(() => {});
    track('begin_scene', { how, heard: 0, of: 0 });
    go('rhythm');
  };

  useEffect(() => {
    if (step !== 'win') return;
    track('begin_scene', { how: 'ended', heard, of });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  /* ------------------------------------------------------------- the offer */

  const commit = () => {
    if (!s) return;
    track('begin_answer', { step: 'plan', answer: 'commit' });
    void saveBegin({ ...s, step: 'keep' });
    if (isPaid) { go('keep'); return; }
    router.replace({ pathname: '/paywall', params: { why: 'begin', next: '/begin?stage=keep' } });
  };

  const [calling, setCalling] = useState(false);
  const call = async (yes: boolean) => {
    if (!s || calling) return;
    const hour = s.hour ?? DEFAULT_HOUR;
    if (!yes) {
      Haptics.selectionAsync().catch(() => {});
      track('begin_call', { yes: false, granted: false, hour });
      void answerKnock({ yes: false, dismissed: false });
      forward();
      return;
    }
    setCalling(true);
    const granted = await answerKnock({ yes: true, goal: knockGoalOf(s.goal), hour });
    track('begin_call', { yes: true, granted, hour });
    setCalling(false);
    forward();
  };

  const bar = useSharedValue(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    const to = progressOf(step);
    bar.value = reduce ? to : withTiming(to, { duration: 500, easing: Easing.out(Easing.cubic) });
  }, [step, bar, reduce]);
  const barStyle = useAnimatedStyle(() => ({ width: `${Math.round(bar.value * 100)}%` }));

  if (!s) return <View style={{ flex: 1, backgroundColor: c.background }} />;

  const chrome = step !== 'welcome' && step !== 'keep';
  const canBack = Boolean(prevStep(step, s));
  const plan = planFor(s);
  const hero = Math.min(320, Math.max(220, height * 0.36));

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <StageBackdrop tiltX={tiltX} tiltY={tiltY} />
      {step === 'welcome' ? (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0 }} pointerEvents="none">
          <SpotlightHero height={hero + 60} />
        </View>
      ) : null}
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        {/* The rule: how far along, and the way back. It stays put while the steps change under it. */}
        <View style={{ height: 48, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {chrome ? (
            <>
              <Pressable onPress={back} disabled={!canBack} hitSlop={8} accessibilityRole="button" accessibilityLabel="Back a step"
                style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: canBack ? 1 : 0 }}>
                <Ionicons name="arrow-back" size={22} color={c.foreground} />
              </Pressable>
              <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(progressOf(step) * 100) }}
                style={{ flex: 1, height: 3, marginRight: 12, backgroundColor: c.divider }}>
                <Animated.View style={[{ height: 3, backgroundColor: c.accentText }, barStyle]} />
              </View>
            </>
          ) : null}
        </View>

        <Animated.View key={step} entering={FadeIn.duration(280)} exiting={FadeOut.duration(150)} style={{ flex: 1, paddingHorizontal: 24 }}>
          {step === 'welcome' ? (
            <>
              <View style={{ flex: 1 }} />
              <Head big="Dear actor," lit="you never have to rehearse alone." flip />
              <Sub>I read the other side.</Sub>
              <PrimaryPill label="Begin" block height={56} haptic="medium" style={{ marginTop: 28 }} onPress={() => forward()} />
              <Quiet label="I already have an account" onPress={() => router.push({ pathname: '/auth', params: { next: '/search' } })} />
            </>
          ) : step === 'goal' ? (
            <>
              <Mark name="stageDoor" />
              <Head big="What are you" lit="working on?" />
              <Choices
                options={[['audition', 'An audition'], ['role', 'A role'], ['class', 'A class'], ['practice', 'Keeping sharp']]}
                onPick={(key) => answer('goal', key, { goal: key as BeginGoal }, () => {
                  track('onboarding_working_on', { on: key });
                  void AsyncStorage.setItem(WORKING_ON_KEY, key).catch(() => {});
                })}
              />
              <View style={{ flex: 1 }} />
              <Quiet label="Not sure yet" onPress={() => { track('onboarding_question_skipped', { step: 1 }); forward({ goal: null }); }} />
            </>
          ) : step === 'when' ? (
            <>
              <Mark name="tripod" />
              {s.goal === 'role' ? <Head big="When do the lines" lit="need to be down?" /> : <Head big="When is" lit="the audition?" />}
              <Choices
                options={[['week', 'This week'], ['month', 'This month'], ['none', 'No date yet']]}
                onPick={(key) => answer('when', key, { when: key as BeginWhen })}
              />
            </>
          ) : step === 'house' ? (
            <>
              <Mark name="clapper" />
              <Head big="Where do you" lit="play?" />
              <Choices
                options={[['stage', 'Stage'], ['screen', 'Screen'], ['both', 'Both']]}
                onPick={(key) => answer('house', key, { house: key as BeginHouse }, () => {
                  track('onboarding_plays', { house: key, age: 'none' });
                  void AsyncStorage.getItem(PLAYS_KEY)
                    .then((v) => { const was = v ? (JSON.parse(v) as Plays) : { house: null, age: null }; return AsyncStorage.setItem(PLAYS_KEY, JSON.stringify({ ...was, house: key } as Plays)); })
                    .catch(() => {});
                })}
              />
              <View style={{ flex: 1 }} />
              <Quiet label="Skip" onPress={() => { track('onboarding_question_skipped', { step: 2 }); forward({ house: null }); }} />
            </>
          ) : step === 'library' ? (
            <Library goal={s.goal} house={s.house} onNext={() => forward()} />
          ) : step === 'partner' ? (
            <>
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <Sketch name="masks" size={150} />
              </View>
              <Head big={partnerLine(s.goal)[0]} lit={partnerLine(s.goal)[1]} />
              {me && other ? (
                <View style={{ marginTop: 14, flexDirection: 'row', gap: 6 }}>
                  <Tag solid>{`YOU ARE ${me.toUpperCase()}`}</Tag>
                  <Tag>{`I READ ${other.toUpperCase()}`}</Tag>
                </View>
              ) : null}
              {guided.isError && !scene ? (
                <>
                  <StageDirection style={{ marginTop: 28, textAlign: 'center' }}>(the house is dark. check the signal.)</StageDirection>
                  <PrimaryPill label="Try again" variant="outline" block height={56} style={{ marginTop: 14 }} onPress={() => void guided.refetch()} />
                  <Quiet label="Go on without the scene" onPress={() => skipScene('failed')} />
                </>
              ) : scene && me ? (
                <>
                  <PrimaryPill label="Start the scene" block height={56} haptic="medium" style={{ marginTop: 28 }} onPress={startScene} />
                  <Quiet label="I cannot talk right now" onPress={() => skipScene('skipped')} />
                </>
              ) : (
                <View style={{ height: 106, marginTop: 28, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.mutedForeground} /></View>
              )}
            </>
          ) : step === 'win' ? (
            <>
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <Sketch name="crown" size={150} />
              </View>
              <Head big="You just ran" lit="a scene." />
              {of > 0 ? <StageDirection style={{ marginTop: 10 }}>{`(i heard ${heard} of your ${of} lines.)`}</StageDirection> : null}
              <Text style={{ marginTop: 24, marginBottom: 10, fontFamily: CAP, fontSize: 11, letterSpacing: 1.4, color: c.mutedForeground }}>NIGHT 1</Text>
              <WeekMarks week={[false, false, false, false, false, false, false]} stamp size={34} />
              <PrimaryPill label="Keep going" block height={56} style={{ marginTop: 28, marginBottom: 8 }} onPress={() => forward()} />
            </>
          ) : step === 'rhythm' ? (
            <>
              <Mark name="footlights" />
              <Head big="When do you" lit="rehearse?" />
              <Choices
                options={[['9', 'In the morning'], ['19', 'After work'], ['21', 'Late at night']]}
                onPick={(key) => answer('rhythm', key, { hour: Number(key) })}
              />
              <View style={{ flex: 1 }} />
              <Quiet label="It changes" onPress={() => { track('onboarding_question_skipped', { step: 3 }); forward({ hour: null }); }} />
            </>
          ) : step === 'call' ? (
            <>
              <Animated.View entering={FadeIn.duration(320).delay(240)} style={{ marginTop: 26, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, backgroundColor: c.card }}>
                <View style={{ width: 38, alignItems: 'center' }}><GhostLight size={22} /></View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ fontFamily: SANS, fontSize: 13, color: c.mutedForeground }}>Ghost Light</Text>
                    <Text style={{ fontFamily: SANS, fontSize: 13, color: c.mutedForeground }}>{hourLabel(s.hour ?? DEFAULT_HOUR, 'en')}</Text>
                  </View>
                  <Text style={{ marginTop: 2, fontFamily: SANS_B, fontSize: 16, color: c.foreground }}>Places, dear actor.</Text>
                  <Text style={{ marginTop: 1, fontFamily: SANS, fontSize: 15, lineHeight: 20, color: c.mutedForeground }}>One scene tonight, and night two is yours.</Text>
                </View>
              </Animated.View>
              <View style={{ flex: 1 }} />
              <Head big="I will call you" lit={hourWord(s.hour)} />
              <Sub>One scene a night. Five minutes.</Sub>
              {calling ? (
                <ActivityIndicator color={c.accentText} style={{ height: 56, marginTop: 28 }} />
              ) : (
                <PrimaryPill label="Remind me" block height={56} haptic="medium" style={{ marginTop: 28 }} onPress={() => void call(true)} />
              )}
              <Quiet label="Not now" onPress={() => void call(false)} />
            </>
          ) : step === 'plan' ? (
            <>
              <Head big="Your" lit="plan" inline />
              <Sub>{plan.lead}</Sub>
              <Animated.View entering={FadeIn.duration(320).delay(160)} style={{ marginTop: 30, gap: 26 }}>
                <View pointerEvents="none" style={{ position: 'absolute', left: 4, top: 10, bottom: 60, width: 1, backgroundColor: c.stageLine }} />
                <Row mark={plan.first.done ? 'done' : 'open'} label={plan.first.label} title={plan.first.title} line={plan.first.done && scene && me ? `${me[0]}${me.slice(1).toLowerCase()}, ${scene.title}` : null} />
                <Row mark="open" label={plan.every.label} title={plan.every.title} line={plan.every.line} />
                <Row mark="goal" label={plan.end.label} title={plan.end.title} line={plan.end.line} />
              </Animated.View>
              <View style={{ flex: 1 }} />
              <PrimaryPill label="Commit to my plan" block height={56} haptic="medium" style={{ marginBottom: 8 }} onPress={commit} />
            </>
          ) : (
            <>
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <Sketch name="scriptPages" size={150} />
              </View>
              <Head big="Keep" lit="your plan." />
              <Sub>An account holds your board, your scripts and your nights.</Sub>
              <PrimaryPill label="Make my account" block height={56} haptic="medium" style={{ marginTop: 28 }}
                onPress={() => leave('account', { pathname: '/auth', params: { next: '/welcome', create: '1' } })} />
              <Quiet label="Look around first" onPress={() => { handed.current = false; leave('look', '/search'); }} />
            </>
          )}
        </Animated.View>
      </SafeAreaView>
    </View>
  );
}

/* ---------------------------------------------------------------- pieces */

/** The headline: a plain line and a lit one. `flip` lights the first; `inline` keeps both on one line. */
function Head({ big, lit, flip, inline }: { big: string; lit: string; flip?: boolean; inline?: boolean }) {
  const { colors: c } = useTheme();
  const plain = { fontFamily: SERIF, color: c.foreground };
  const lamp = { fontFamily: SERIF_I, color: c.accentText };
  return (
    <Text accessibilityRole="header" style={{ fontFamily: SERIF, fontSize: 42, lineHeight: 48, letterSpacing: -0.8, color: c.foreground }}>
      <Text style={flip ? lamp : plain}>{big}</Text>{inline ? ' ' : '\n'}<Text style={flip ? plain : lamp}>{lit}</Text>
    </Text>
  );
}

function Sub({ children }: { children: string }) {
  const { colors: c } = useTheme();
  return <Text style={{ marginTop: 8, fontFamily: SANS, fontSize: 17, lineHeight: 24, color: c.mutedForeground }}>{children}</Text>;
}

/** The sketch at the head of a question: one of the house's own, drawn in as the screen arrives. */
function Mark({ name }: { name: SketchName }) {
  return <Sketch name={name} size={92} style={{ marginLeft: -6, marginTop: 6, marginBottom: 14 }} />;
}

/** A label that is not a button: square corners, so it never reads as one. */
function Tag({ children, solid }: { children: string; solid?: boolean }) {
  const { colors: c } = useTheme();
  return (
    <View style={{ paddingHorizontal: 7, paddingVertical: 3, borderWidth: 1, borderColor: solid ? c.yellow : c.stageLine, backgroundColor: solid ? c.yellow : 'transparent' }}>
      <Text style={{ fontFamily: SANS_B, fontSize: 11, letterSpacing: 0.9, color: solid ? c.ink : c.mutedForeground }}>{children}</Text>
    </View>
  );
}

function Quiet({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors: c } = useTheme();
  return (
    <Pressable onPress={onPress} hitSlop={6} accessibilityRole="button"
      style={({ pressed }) => ({ minHeight: 44, marginTop: 6, marginBottom: 2, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
      <Text style={{ fontFamily: SANS, fontSize: 15, color: c.mutedForeground }}>{label}</Text>
    </Pressable>
  );
}

/** The answers to one question. A tap picks one, and the picking is the moving on. */
function Choices({ options, onPick }: { options: [string, string][]; onPick: (key: string) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <View style={{ marginTop: 24, gap: 10 }}>
      {options.map(([key, label], i) => (
        <Animated.View key={key} entering={FadeIn.duration(240).delay(90 + i * 40)}>
          <Choice label={label} on={picked === key} disabled={picked !== null}
            onPress={() => { setPicked(key); onPick(key); }} />
        </Animated.View>
      ))}
    </View>
  );
}

/**
 * One answer. Under the thumb it gives a little (to 0.97, never grows); picked,
 * its edge and fill come up in the house orange and the arrow becomes a tick.
 * Colour only, nothing slides: the screen is about to change, and two movements
 * at once is noise.
 */
function Choice({ label, on, disabled, onPress }: { label: string; on: boolean; disabled: boolean; onPress: () => void }) {
  const { colors: c } = useTheme();
  const reduce = useReducedMotion();
  const lit = useSharedValue(0);
  const press = useSharedValue(0);
  useEffect(() => { lit.value = reduce ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: 180, easing: Easing.out(Easing.cubic) }); }, [on, lit, reduce]);
  const box = useAnimatedStyle(() => ({
    borderColor: interpolateColor(lit.value, [0, 1], [c.border, c.accentText]),
    backgroundColor: interpolateColor(lit.value, [0, 1], ['rgba(194,78,16,0)', 'rgba(194,78,16,0.28)']),
    transform: [{ scale: 1 - press.value * 0.03 }],
  }));
  const arrow = useAnimatedStyle(() => ({ opacity: 1 - lit.value }));
  const tick = useAnimatedStyle(() => ({ opacity: lit.value }));
  const give = (v: number) => { if (!reduce) press.value = withTiming(v, { duration: v ? 110 : 200, easing: Easing.out(Easing.quad) }); };
  return (
    <Pressable
      onPress={() => { Haptics.selectionAsync().catch(() => {}); onPress(); }}
      onPressIn={() => give(1)} onPressOut={() => give(0)}
      disabled={disabled} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={label}>
      <Animated.View style={[{ height: 60, paddingLeft: 18, paddingRight: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 16, borderWidth: 1.5 }, box]}>
        <Text style={{ fontFamily: SANS_B, fontSize: 17, color: c.foreground }}>{label}</Text>
        <View style={{ width: 20, height: 20, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={[{ position: 'absolute' }, arrow]}><Ionicons name="chevron-forward" size={18} color={c.chevron} /></Animated.View>
          <Animated.View style={[{ position: 'absolute' }, tick]}><Ionicons name="checkmark" size={20} color={c.yellow} /></Animated.View>
        </View>
      </Animated.View>
    </Pressable>
  );
}

/** One line of the plan: a square on the rule, when, what, and a word more. */
function Row({ mark, label, title, line }: { mark: 'done' | 'open' | 'goal'; label: string; title: string; line: string | null }) {
  const { colors: c } = useTheme();
  const square = mark === 'done'
    ? { backgroundColor: c.yellow }
    : { backgroundColor: c.background, borderWidth: 1.5, borderColor: mark === 'goal' ? c.accentText : c.mutedForeground };
  return (
    <View style={{ flexDirection: 'row', gap: 16 }}>
      <View style={[{ width: 9, height: 9, marginTop: 4 }, square]} />
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={{ fontFamily: SANS_B, fontSize: 12, letterSpacing: 1.2, color: c.mutedForeground }}>{label}</Text>
        <Text style={{ fontFamily: SERIF, fontSize: 26, lineHeight: 30, color: c.foreground }}>{title}</Text>
        {line ? <Text style={{ fontFamily: SANS, fontSize: 14, lineHeight: 20, color: c.mutedForeground }}>{line}</Text> : null}
      </View>
    </View>
  );
}

/**
 * The shelf: the size of it from the database, a question typed the way this
 * actor would ask it, and a real speech from tonight's house as the answer.
 */
function Library({ goal, house, onNext }: { goal: BeginGoal | null; house: BeginHouse | null; onNext: () => void }) {
  const { colors: c } = useTheme();
  const reduce = useReducedMotion();
  const { label } = useCatalogueSize();
  const piece = useTonight(house === 'screen' ? 'screen' : 'theatre');
  const ask = askFor(goal);
  const [n, setN] = useState(reduce ? ask.length + 8 : 0);
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => setN((v) => { if (v >= ask.length + 8) { clearInterval(t); return v; } return v + 1; }), 40);
    return () => clearInterval(t);
  }, [ask, reduce]);
  const found = n >= ask.length + 8;
  return (
    <>
      <Mark name="scriptPages" />
      <Head big={`${label.replace('+', '')} monologues.`} lit="Just ask." />
      <View style={{ marginTop: 22, minHeight: 84, padding: 14, flexDirection: 'row', gap: 12, borderRadius: 16, borderWidth: 1.5, borderColor: c.border, backgroundColor: c.panel }}>
        <Ionicons name="search" size={20} color={c.mutedForeground} style={{ marginTop: 3 }} />
        <Text style={{ flex: 1, fontFamily: SANS, fontSize: 18, lineHeight: 26, color: c.foreground }}>
          {ask.slice(0, n)}<Text style={{ color: c.accentText }}>{found ? '' : '|'}</Text>
        </Text>
      </View>
      {found && piece ? (
        <Animated.View entering={FadeIn.duration(280)}>
          <PaperCard shadow={6} rotate={-0.6} style={{ marginTop: 14, padding: 16 }}>
            <Text numberOfLines={1} style={{ fontFamily: MONO_B, fontSize: 20, lineHeight: 24, color: c.paperInk }}>{piece.character}</Text>
            <Text numberOfLines={1} style={{ marginTop: 2, fontFamily: MONO, fontSize: 12.5, lineHeight: 17, color: c.paperMuted }}>{piece.source}{piece.author ? `, ${piece.author}` : ''}</Text>
            <Text numberOfLines={3} style={{ marginTop: 10, fontFamily: MONO, fontSize: 14, lineHeight: 21, color: c.paperBody }}>{piece.excerpt}</Text>
          </PaperCard>
        </Animated.View>
      ) : null}
      <View style={{ flex: 1 }} />
      <PrimaryPill label="Next" block height={56} style={{ marginBottom: 8 }} onPress={onNext} />
    </>
  );
}
