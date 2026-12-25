import { useEffect, useState } from 'react';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { Image, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useTheme } from '@/utils/theme';
import { scriptureFontFamily } from '@/constants/DesignTokens';
import { BOOKS } from '@/constants/bibleBooks';
import { loadStories, loadStudyArticles, loadStudyIntros, loadStudyNotes } from '@/utils/content';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type Data = { notes: Awaited<ReturnType<typeof loadStudyNotes>>; intros: string[][]; articles: Awaited<ReturnType<typeof loadStudyArticles>>; stories: Awaited<ReturnType<typeof loadStories>> };
type Screen = 'home' | 'notes' | 'intro' | 'stories' | 'article' | 'credits' | 'reference';
const categories = ['Character profiles', 'Topics', 'Dictionary'];
const creditParagraphs = [
  'Adapted from Tyndale Open Study Notes. The original work by Tyndale House Publishers is available for free at http://www.tyndaleopenresources.com.',
  'Adapted from Tyndale Open Bible Dictionary. The original work by Tyndale House Publishers is available for free at http://www.tyndaleopenresources.com.',
  '© 2022 and 2023 respectively, Tyndale House Publishers. Text reformatted for mobile reading with cross-references shown as text. The preview uses selections. The notes may quote wording different from your translation.',
  'The original work by unfoldingWord is available from https://openbiblestories.org. English v9 © 2023 unfoldingWord. Reformatted for mobile reading.',
  'These texts and their adaptations are available under CC BY-SA 4.0. Illustrations © Sweet Publishing, CC BY-SA 3.0.',
];

function StoryImage({ id, title }: { id: string; title: string }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  return failed ? <Pressable accessibilityRole="button" onPress={() => setFailed(false)} style={{ padding: 24, backgroundColor: colors.tint }}><Text style={{ color: colors.text }}>Illustration unavailable · Tap to retry online</Text></Pressable> : <Image accessibilityLabel={title} source={{ uri: `https://cdn.door43.org/obs/jpg/360px/obs-en-${id}.jpg` }} onError={() => setFailed(true)} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12, backgroundColor: colors.tint }} resizeMode="contain" />;
}

export default function StudyScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ book?: string; chapter?: string; translation?: string }>();
  const [book, setBook] = useState(params.book || 'Genesis');
  const [chapter, setChapter] = useState(Number(params.chapter) || 1);
  const [screen, setScreen] = useState<Screen>('home');
  const [category, setCategory] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [data, setData] = useState<Data>();
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [picker, setPicker] = useState(false);
  useEffect(() => {
    let active = true;
    setError('');
    Promise.all([loadStudyNotes(), loadStudyIntros(), loadStudyArticles(), loadStories()]).then(([notes, intros, articles, stories]) => { if (active) setData({ notes, intros, articles, stories }); }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [retry]);
  const index = BOOKS.findIndex(b => b.name === book);
  const paragraph = (text: string, key: string | number) => <Text selectable key={key} style={{ color: colors.text, fontFamily: scriptureFontFamily, fontSize: 18, lineHeight: 30 }}>{text}</Text>;
  function go(next: Screen, cat = 0) { setScreen(next); setCategory(cat); setSelected(null); setQuery(''); setPicker(false); }
  const entry = (title: string, detail: string, action: () => void) => <Pressable key={title} accessibilityRole="button" onPress={action} style={{ paddingVertical: 21, paddingHorizontal: 18, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, gap: 7 }}><Text style={{ fontSize: 18, color: colors.text, fontWeight: '600' }}>{title} ›</Text><Text style={{ color: colors.muted, lineHeight: 21 }}>{detail}</Text></Pressable>;
  const title = screen === 'home' ? 'Study' : screen === 'notes' ? 'Tyndale notes' : screen === 'intro' ? 'Book introduction' : screen === 'stories' ? 'Open Bible Stories' : screen === 'credits' ? 'Sources & licences' : categories[category];
  return <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top, paddingBottom: insets.bottom }}>
    <Stack.Screen options={{ headerShown: false }} />
    <View style={{ borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: 22, paddingTop: 16, paddingBottom: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
      <Pressable accessibilityRole="button" onPress={() => { if (selected !== null) setSelected(null); else if (screen !== 'home') go('home'); else if (router.canGoBack()) router.back(); else router.replace('/(auth)/(drawer)/bible'); }} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent }}>‹ Back</Text></Pressable>
      <Text style={{ color: colors.text, fontWeight: '600' }}>{title}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Sources and licences" onPress={() => go('credits')} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent }}>Sources</Text></Pressable>
    </View>
    <ScrollView key={`${screen}:${selected}:${category}`} contentContainerStyle={{ width: '100%', maxWidth: 780, alignSelf: 'center', padding: 22, paddingBottom: 70, gap: 20 }} keyboardShouldPersistTaps="handled">
      {error ? entry('Couldn’t load study material', `${error} Tap to retry.`, () => setRetry(r => r + 1)) : !data ? <View accessibilityLabel="Loading study library" style={{ gap: 16 }}>{[180, 90, 90, 90].map((height, i) => <View key={i} style={{ height, backgroundColor: colors.tint, borderRadius: 16 }} />)}</View> : <>
        {screen === 'home' && <>
          <View style={{ padding: 24, backgroundColor: colors.tint, borderRadius: 20, gap: 10 }}><Text style={{ color: colors.muted }}>READING IN {params.translation || 'BSB'}</Text><Text style={{ color: colors.text, fontFamily: scriptureFontFamily, fontSize: 34 }}>{book} {chapter}</Text><Pressable accessibilityRole="button" onPress={() => setPicker(!picker)} style={{ paddingVertical: 10 }}><Text style={{ color: colors.accent }}>Change passage ▾</Text></Pressable></View>
          {picker && <><TextInput accessibilityLabel="Search study books" placeholder="Search Bible books" placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} style={{ color: colors.text, padding: 14, backgroundColor: colors.surface, borderRadius: 12 }} />{BOOKS.filter(b => b.name.toLowerCase().includes(query.toLowerCase())).map(b => entry(b.name, `${b.chapters} chapters`, () => { setBook(b.name); setChapter(1); setQuery(''); setPicker(false); }))}</>}
          {entry('Tyndale Open Study Notes', 'Study Bible · Notes and introductions', () => go('notes'))}
          {entry('Open Bible Stories (contains images)', 'English · 50 illustrated stories', () => go('stories'))}
          <Text style={{ color: colors.text, fontFamily: scriptureFontFamily, fontSize: 27 }}>Reference library</Text>
          <View style={{ borderRadius: 16, overflow: 'hidden' }}>{categories.map((name, i) => entry(name, i === 2 ? 'Tyndale Open Bible Dictionary' : 'Tyndale Open Study Notes', () => go('reference', i)))}</View>
          {entry('Authors insight', 'Historic voices · downloadable reading', () => router.push('/(auth)/(drawer)/library'))}
          <Text style={{ color: colors.muted, lineHeight: 23 }}>Study texts are bundled for offline reading. Story illustrations load online. Notes may quote wording different from your translation.</Text>
        </>}
        {(screen === 'notes' || screen === 'intro') && <>
          <Text style={{ color: colors.muted }}>TYNDALE OPEN STUDY NOTES</Text>
          <Text style={{ fontFamily: scriptureFontFamily, color: colors.text, fontSize: 32 }}>{book}{screen === 'notes' ? ` ${chapter}` : ' introduction'}</Text>
          {screen === 'intro' ? data.intros[index]?.map(paragraph) : <>
            {entry(`${book} introduction`, 'Background and structure', () => go('intro'))}
            <View style={{ flexDirection: 'row', gap: 20 }}>{[-1, 1].map(d => <Pressable key={d} accessibilityRole="button" onPress={() => setChapter(c => Math.max(1, Math.min(BOOKS[index].chapters, c + d)))} style={{ paddingVertical: 12 }}><Text style={{ color: colors.accent }}>{d < 0 ? '‹ Previous chapter' : 'Next chapter ›'}</Text></Pressable>)}</View>
            {data.notes[index]?.filter(([start, , end]) => start <= chapter && end >= chapter).map(([c, v, end, ev, paras], i) => <View key={i} style={{ gap: 14, borderBottomWidth: 1, borderColor: colors.border, paddingBottom: 18 }}><Text style={{ color: colors.accent, fontWeight: '700' }}>{book} {c}:{v}{c === end && v === ev ? '' : `–${c === end ? '' : `${end}:`}${ev}`}</Text>{paras.map(paragraph)}</View>)}
            {!data.notes[index]?.some(([c, , end]) => c <= chapter && end >= chapter) && paragraph('No separate note for this selection. Try the book introduction or chapter notes.', 'empty')}
          </>}
        </>}
        {(screen === 'reference' || screen === 'article') && <>
          {selected === null ? <><Text style={{ color: colors.text, fontFamily: scriptureFontFamily, fontSize: 32 }}>{categories[category]}</Text><TextInput accessibilityLabel={`Search ${categories[category].toLowerCase()}`} placeholder={`Search ${categories[category].toLowerCase()}`} placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} style={{ color: colors.text, backgroundColor: colors.surface, padding: 16, borderRadius: 12 }} />{data.articles[category].map(([name], i) => name.toLowerCase().includes(query.toLowerCase()) ? entry(name, 'Read article', () => setSelected(i)) : null)}{!data.articles[category].some(([name]) => name.toLowerCase().includes(query.toLowerCase())) && paragraph('No matching articles. Try another word.', 'empty')}</> : <><Text style={{ color: colors.text, fontFamily: scriptureFontFamily, fontSize: 32 }}>{data.articles[category][selected][0]}</Text>{data.articles[category][selected][1].map(paragraph)}</>}
        </>}
        {screen === 'stories' && (selected === null ? <><Text style={{ color: colors.text, fontFamily: scriptureFontFamily, fontSize: 32 }}>50 stories. One unfolding story.</Text><TextInput accessibilityLabel="Search stories" placeholder="Search 50 stories in English" placeholderTextColor={colors.muted} value={query} onChangeText={setQuery} style={{ color: colors.text, padding: 16, backgroundColor: colors.surface, borderRadius: 12 }} />{data.stories.map(([name, ref], i) => name.toLowerCase().includes(query.toLowerCase()) ? entry(name, ref, () => setSelected(i)) : null)}{!data.stories.some(([name]) => name.toLowerCase().includes(query.toLowerCase())) && paragraph('No matching stories.', 'empty')}</> : <>
          <Text style={{ color: colors.muted }}>English · Story {selected + 1} of 50</Text><Text style={{ color: colors.text, fontFamily: scriptureFontFamily, fontSize: 32 }}>{data.stories[selected][0]}</Text>{paragraph(data.stories[selected][1], 'ref')}
          {data.stories[selected][2].map(([id, caption], i) => <View key={id} style={{ gap: 12 }}><StoryImage id={id} title={`${data.stories[selected][0]}, illustration ${i + 1}`} />{paragraph(caption, id)}</View>)}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{[-1, 1].map(d => <Pressable key={d} accessibilityRole="button" disabled={selected + d < 0 || selected + d >= data.stories.length} onPress={() => setSelected(selected + d)} style={{ paddingVertical: 16, opacity: selected + d < 0 || selected + d >= data.stories.length ? 0.4 : 1 }}><Text style={{ color: colors.accent }}>{d < 0 ? '‹ Previous story' : 'Next story ›'}</Text></Pressable>)}</View>
        </>)}
        {screen === 'credits' && <>
          <Text style={{ color: colors.text, fontFamily: scriptureFontFamily, fontSize: 32 }}>Sources & licences</Text>
          {creditParagraphs.map(paragraph)}
          {([['Tyndale Open Resources', 'https://tyndaleopenresources.com/'], ['Open Bible Stories', 'https://openbiblestories.org/'], ['CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'], ['Sweet Publishing', 'https://www.sweetpublishing.com'], ['CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0/']] as const).map(([name, url]) => <Pressable key={url} accessibilityRole="link" onPress={() => void Linking.openURL(url).catch(() => setError('Couldn’t open source link.'))} style={{ paddingVertical: 12 }}><Text style={{ color: colors.accent }}>{name} ↗</Text></Pressable>)}
        </>}
        {screen !== 'credits' && <Pressable accessibilityRole="button" onPress={() => go('credits')} style={{ paddingVertical: 16 }}><Text style={{ color: colors.accent }}>Sources & licences</Text></Pressable>}
      </>}
    </ScrollView>
  </View>;
}
