import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import DailyPhotoVerse from '@/components/DailyPhotoVerse';
import { scriptureFontFamily } from '@/constants/DesignTokens';
import { completePlanDay, getStudySummary, READING_PLAN, referenceOf, resetPlan, startPlan } from '@/utils/study';
import { useTheme } from '@/utils/theme';

type Summary = Awaited<ReturnType<typeof getStudySummary>>;
export default function TodayScreen() {
  const { colors } = useTheme();
  const wide = useWindowDimensions().width >= 740;
  const router = useRouter();
  const db = useSQLiteContext();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try { setSummary(await getStudySummary(db)); setError(''); }
    catch { setError('We couldn’t load your study progress. Your data is still saved on this device.'); }
  }, [db]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const position = summary?.position ? referenceOf(summary.position) : 'Genesis 1:1';
  const openBible = (ref: string) => router.navigate({ pathname: '/(auth)/(drawer)/bible', params: { ref, jump: String(Date.now()) } });
  const action = async (operation: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await operation(); await load(); } catch { setError('Couldn’t save your progress. Please try again.'); } finally { setBusy(false); }
  };
  const reset = () => {
    if (Platform.OS === 'web') { if (window.confirm('Reset your reading plan progress?')) void action(() => resetPlan(db)); }
    else Alert.alert('Reset reading plan?', 'This clears completed days, not your notes or saved verses.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Reset', style: 'destructive', onPress: () => { void action(() => resetPlan(db)); } }]);
  };
  const links = [
    { title: 'Continue reading', subtitle: `${position} · KJV`, icon: 'book-outline' as const, label: `Continue reading ${position}`, onPress: () => openBible(position) },
    { title: 'Ask GospelAI', subtitle: 'Explore a Bible question', icon: 'sparkles-outline' as const, label: 'Ask GospelAI for More Information', onPress: () => router.push('/(auth)/(drawer)/(chat)/new') },
    { title: 'Author insights', subtitle: 'Commentaries and devotionals', icon: 'library-outline' as const, label: 'Authors insight: Read Christian authors', onPress: () => router.push('/(auth)/(drawer)/library') },
    { title: 'Study library', subtitle: 'Notes, dictionary and illustrated stories', icon: 'archive-outline' as const, label: 'Study library', onPress: () => router.push('/study' as never) },
  ];
  return <View style={{ flex: 1, backgroundColor: colors.background }}>
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ width: '100%', maxWidth: 796, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 18, paddingBottom: 32 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 18, flexWrap: 'wrap' }}>
        <Text accessibilityRole="header" style={{ fontSize: 35, fontFamily: scriptureFontFamily, color: colors.text, letterSpacing: -1 }}>Today</Text>
        <Text style={{ fontSize: 14, color: colors.muted }}>{new Date().toLocaleDateString('en-IE', { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
      </View>
      <DailyPhotoVerse />
      <View style={{ marginTop: 16, borderWidth: 1, borderColor: colors.border, borderRadius: 22, overflow: 'hidden', backgroundColor: colors.surface, flexDirection: wide ? 'row' : 'column', flexWrap: 'wrap' }}>
        {links.map((link, index) => <Pressable key={link.title} accessibilityRole={index === 0 ? 'button' : 'link'} accessibilityLabel={link.label} onPress={link.onPress} style={({ pressed }) => ({ width: wide ? '50%' : '100%', flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 17, opacity: pressed ? 0.65 : 1, borderLeftWidth: wide && index % 2 ? 1 : 0, borderLeftColor: colors.border, borderTopWidth: wide && index > 1 ? 1 : 0, borderTopColor: colors.border })}>
          <View style={{ width: 39, height: 39, borderRadius: 14, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={link.icon} size={22} color={colors.accent} /></View>
          <View style={{ flex: 1, borderTopWidth: !wide && index ? 1 : 0, borderTopColor: colors.border, paddingVertical: wide ? 20 : 15 }}><Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{link.title}</Text><Text style={{ fontSize: 13, color: colors.muted, marginTop: 4 }}>{link.subtitle}</Text></View>
          <Ionicons name="chevron-forward" size={17} color={colors.muted} />
        </Pressable>)}
      </View>
      {!!error && <View accessibilityRole="alert" style={{ padding: 18, marginTop: 18, borderRadius: 18, backgroundColor: colors.tint }}><Text style={{ color: colors.text, lineHeight: 21 }}>{error}</Text><Pressable accessibilityRole="button" accessibilityLabel="Retry loading reading position" onPress={load} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent }}>Try again</Text></Pressable></View>}
      {!summary && !error && <View accessibilityLabel="Loading study progress" style={{ height: 80, marginTop: 24, borderRadius: 18, backgroundColor: colors.tint }} />}
      {summary && <View style={{ marginTop: 28 }}>
        <Text style={{ color: colors.text, fontSize: 23, fontFamily: scriptureFontFamily }}>A week in the Word</Text>
        <Text style={{ color: colors.muted, marginTop: 7, lineHeight: 21 }}>Seven readings for your daily study. {summary.plan.completed.length} of 7 completed.</Text>
        {!summary.plan.started ? <Pressable accessibilityRole="button" disabled={busy} onPress={() => { void action(() => startPlan(db)); }} style={{ backgroundColor: colors.tint, padding: 15, borderRadius: 15, marginTop: 14 }}><Text style={{ color: colors.accent, fontWeight: '600' }}>Start reading plan</Text></Pressable> :
          <>{READING_PLAN.map((day, index) => <View key={day.reference} style={{ borderBottomWidth: 1, borderBottomColor: colors.border, flexDirection: 'row', alignItems: 'center', paddingVertical: 8 }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Read day ${index + 1}: ${day.title}`} onPress={() => openBible(day.reference)} style={{ flex: 1, paddingVertical: 12 }}><Text style={{ color: colors.text, fontWeight: '600' }}>{index + 1}. {day.title}</Text><Text style={{ color: colors.muted, marginTop: 4 }}>{day.reference}</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`Mark day ${index + 1} complete`} accessibilityState={{ disabled: busy || summary.plan.completed.includes(index) }} disabled={busy || summary.plan.completed.includes(index)} onPress={() => { void action(() => completePlanDay(db, index)); }} style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={summary.plan.completed.includes(index) ? 'checkmark-circle' : 'ellipse-outline'} size={25} color={colors.accent} /></Pressable>
          </View>)}<Pressable accessibilityRole="button" onPress={reset} disabled={busy} style={{ paddingVertical: 16 }}><Text style={{ color: colors.accent }}>Reset reading plan</Text></Pressable></>}
      </View>}
      <View style={{ flexDirection: 'row', gap: 24, marginTop: 24 }}>
        <Pressable accessibilityRole="link" onPress={() => router.push('/(auth)/(drawer)/notes')} style={{ minHeight: 44 }}><Text style={{ color: colors.accent }}>Your notes</Text></Pressable>
        <Pressable accessibilityRole="link" onPress={() => router.push('/(auth)/(drawer)/saved')} style={{ minHeight: 44 }}><Text style={{ color: colors.accent }}>Saved verses</Text></Pressable>
      </View>
      <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>Your study progress stays on this device. Scripture readings are available offline.</Text>
    </ScrollView>
  </View>;
}
