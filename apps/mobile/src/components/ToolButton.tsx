import { Pressable, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { useTheme } from '../theme/ThemeContext';

const SANS = 'BricolageGrotesque_500Medium';
const DANGER = '#c0392b';

/**
 * A small button that says what it does: an icon and a word or two, in the
 * interface's own type. For the things an actor does to a script (more scenes,
 * edit, the original, delete), which used to be stage directions in brackets,
 * one under the other, and read as notes rather than as buttons.
 */
export function ToolButton({ icon, label, onPress, danger = false, disabled = false, accessibilityLabel }: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors: c } = useTheme();
  const ink = danger ? DANGER : c.foreground;
  return (
    <Pressable
      onPress={() => { Haptics.selectionAsync().catch(() => {}); onPress(); }}
      disabled={disabled}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => ({
        height: 36, paddingHorizontal: 13, borderRadius: 18, borderWidth: 1, borderColor: danger ? DANGER : c.border,
        flexDirection: 'row', alignItems: 'center', gap: 7, opacity: disabled ? 0.4 : pressed ? 0.6 : 1,
      })}>
      <Ionicons name={icon} size={15} color={danger ? DANGER : c.accentText} />
      <Text numberOfLines={1} style={{ fontFamily: SANS, fontSize: 13.5, color: ink }}>{label}</Text>
    </Pressable>
  );
}
