import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Image, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/utils/theme';

export default function AppHeader({ openMenu }: { openMenu: () => void }) {
  const { colors, mode, toggleTheme } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  return <View style={{ backgroundColor: colors.background, borderBottomWidth: 1, borderBottomColor: colors.border, paddingTop: Math.max(insets.top, 8), paddingBottom: 7 }}>
    <View style={{ width: '100%', maxWidth: 796, alignSelf: 'center', paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="GospelAI home" onPress={() => router.navigate('/(auth)/(drawer)/today')} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 }}>
        <Image source={require('@/assets/images/logo-white.png')} style={{ width: 36, height: 36, borderRadius: 9, backgroundColor: '#24464a' }} accessible={false} />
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
