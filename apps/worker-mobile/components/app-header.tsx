import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { s } from '../lib/theme';

/** Prototype header: QuickGig wordmark plus the "Updates" notification pill. */
export function AppHeader({ badge }: { badge?: string }) {
  const router = useRouter();
  return (
    <View style={s.headerRow}>
      <Text style={s.brand}>
        Quick<Text style={s.brandDot}>Gig</Text>
      </Text>
      <Pressable style={s.headerPill} onPress={() => router.push('/updates')}>
        <Text style={s.headerPillText}>
          Updates{badge ? <Text style={s.headerBadge}> · {badge}</Text> : null}
        </Text>
      </Pressable>
    </View>
  );
}
