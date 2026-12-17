import { useMemo } from 'react';
import { ActivityIndicator, FlatList, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';

import { BackHeader } from '../src/components/BackHeader';
import { useScriptOriginal } from '../src/hooks/useScenePartner';
import { useGoBack } from '../src/lib/nav';
import { useTheme } from '../src/theme/ThemeContext';
import { useL } from '../src/i18n';

const SERIF = 'InstrumentSerif_400Regular';
const SANS = 'BricolageGrotesque_500Medium';
const MONO = 'CourierPrime_400Regular';

/**
 * The script as it came in, to check a scene against: the text of the file
 * the actor brought, top to bottom, in the typewriter. The file itself is not
 * kept, only its words, so this is those words, unedited by the reader.
 * Paragraph by paragraph in a list: a feature script is a hundred thousand
 * characters, more than one Text should be asked to lay out.
 */
export default function Original() {
  const { colors: c } = useTheme();
  const L = useL();
  const goBack = useGoBack('/rehearse');
  const { id: raw, title } = useLocalSearchParams<{ id?: string; title?: string }>();
  const id = raw ? Number(raw) : null;
  const original = useScriptOriginal(id);
  const blocks = useMemo(() => (original.data?.text ?? '').split(/\n{2,}/).map(b => b.trim()).filter(Boolean), [original.data]);
  const name = original.data?.title ?? title ?? '';

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <BackHeader label={L('Back', 'Geri')} onPress={goBack} close />
        <FlatList
          data={blocks}
          keyExtractor={(_b, i) => String(i)}
          initialNumToRender={24}
          windowSize={9}
          contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: 60 }}
          ListHeaderComponent={(
            <View style={{ paddingTop: 6, paddingBottom: 18 }}>
              <Text numberOfLines={2} style={{ fontFamily: SERIF, fontSize: 32, lineHeight: 38, letterSpacing: -0.5, color: c.foreground }}>{name}</Text>
              <Text style={{ marginTop: 6, fontFamily: SANS, fontSize: 12.5, color: c.mutedForeground }}>
                {original.data
                  ? (original.data.whole ? L('The original text, as you uploaded it', 'Yüklediğin hâliyle özgün metin') : L('The part of the original that was read', 'Özgün metnin okunan kısmı'))
                  : original.isError ? L('The original could not be opened. Try again.', 'Özgün metin açılamadı. Bir daha dene.') : L('Opening the original', 'Özgün metin açılıyor')}
              </Text>
              {original.isLoading ? <ActivityIndicator style={{ marginTop: 24, alignSelf: 'flex-start' }} size="small" color={c.mutedForeground} /> : null}
            </View>
          )}
          renderItem={({ item }) => (
            <Text selectable style={{ fontFamily: MONO, fontSize: 14.5, lineHeight: 22, color: c.foreground, marginBottom: 14 }}>{item}</Text>
          )}
        />
      </SafeAreaView>
    </View>
  );
}
