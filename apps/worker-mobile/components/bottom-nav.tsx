import { Pressable, Text, View } from 'react-native';
import { useRouter, usePathname } from 'expo-router';
import { s } from '../lib/theme';

const TABS = [
  { route: '/', label: 'Home', glyph: '⌂' },
  { route: '/jobs', label: 'Jobs', glyph: '⌕' },
  { route: '/shifts', label: 'Shifts', glyph: '▤' },
  { route: '/records', label: 'Records', glyph: '▣' },
  { route: '/profile', label: 'Profile', glyph: '◉' },
] as const;

/** Floating pill nav bar from the prototype: dark blurred bar with a lime active pill. */
export function BottomNav() {
  const router = useRouter();
  const pathname = usePathname();
  return (
    <View style={s.navBar}>
      {TABS.map(tab => {
        const active = pathname === tab.route;
        return (
          <Pressable key={tab.route} onPress={() => router.replace(tab.route)} style={[s.navItem, active && s.navItemActive]}>
            <Text style={[s.navGlyph, active && s.navGlyphActive]}>{tab.glyph}</Text>
            <Text style={[s.navLabel, active && s.navLabelActive]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
