import BrandLogo from '@/components/BrandLogo';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/utils/theme';

export default function AppHeader({ openMenu }: { openMenu: () => void }) {
  const { colors, mode, toggleTheme } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return <View style={{ backgroundColor: colors.background, borderBottomWidth: 1, borderBottomColor: colors.border, paddingTop: Math.max(insets.top, 8), paddingBottom: 7 }}>
    <View style={{ width: '100%', maxWidth: 796, alignSelf: 'center', paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="GospelAI home" onPress={() => router.navigate('/(auth)/(drawer)/today')} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
        <BrandLogo  style={{ width: 36, height: 36 }} accessible={false} />
        <View><Text style={{ fontSize: 21, fontWeight: '600', letterSpacing: -0.7, color: colors.text }}>Gospel<Text style={{ color: colors.accent, fontWeight: '700' }}>AI</Text></Text>
          <Text style={{ color: colors.accent, fontSize: 11, marginTop: 2 }}>Good news with amazing insights</Text></View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Switch to ${mode === 'light' ? 'dark' : 'light'} mode`} onPress={toggleTheme} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={mode === 'light' ? 'moon-outline' : 'sunny-outline'} size={22} color={colors.text} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Open navigation" accessibilityHint="Support and previous questions" onPress={openMenu} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="ellipsis-horizontal" size={25} color={colors.text} />
      </Pressable>
    </View>
  </View>;
}

export function ChatHeader() {
  const { colors } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return <View style={{ backgroundColor: colors.background, paddingTop: Math.max(insets.top, 8), paddingBottom: 7 }}>
    <View style={{ width: '100%', maxWidth: 926, alignSelf: 'center', paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center' }}>
      <Text accessibilityRole="header" style={{ flex: 1, fontSize: 18, fontWeight: '700', color: colors.text }}>Ask GospelAI</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="New chat" onPress={() => router.push('/(auth)/(drawer)/(chat)/new')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="create-outline" size={25} color={colors.text} />
      </Pressable>
    </View>
  </View>;
}
