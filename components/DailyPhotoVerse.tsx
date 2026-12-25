import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Image, Linking, Modal, Pressable, Share, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import daily from '@/constants/dailyPhotos.json';
import { DAILY_PHOTOS } from '@/constants/dailyPhotoAssets';
import { scriptureFontFamily } from '@/constants/DesignTokens';
import { useTheme } from '@/utils/theme';
import { BOOKS } from '@/constants/bibleBooks';
import { openBibleDb } from '@/utils/bibleDb';

const fallback = [
  'He maketh me to lie down in green pastures: he leadeth me beside the still waters.',
  'And he saith unto them, Follow me, and I will make you fishers of men.',
  'I will lift up mine eyes unto the hills, from whence cometh my help.',
  'Ye are the light of the world. A city that is set on an hill cannot be hid.',
  'Pray for the peace of Jerusalem: they shall prosper that love thee.',
  'And there came a voice from heaven, saying, Thou art my beloved Son, in whom I am well pleased.',
  'As the dew of Hermon, and as the dew that descended upon the mountains of Zion: for there the LORD commanded the blessing, even life for evermore.',
  'Then spake Jesus again unto them, saying, I am the light of the world: he that followeth me shall not walk in darkness, but shall have the light of life.',
  'Teaching them to observe all things whatsoever I have commanded you: and, lo, I am with you alway, even unto the end of the world. Amen.',
  'Be still, and know that I am God: I will be exalted among the heathen, I will be exalted in the earth.',
  'For the Son of man is come to seek and to save that which was lost.',
  'He that believeth on me, as the scripture hath said, out of his belly shall flow rivers of living water.',
  'And he arose, and rebuked the wind, and said unto the sea, Peace, be still. And the wind ceased, and there was a great calm.',
  'Behold the fowls of the air: for they sow not, neither do they reap, nor gather into barns; yet your heavenly Father feedeth them. Are ye not much better than they?',
];
function dayIndex() {
  const now = new Date();
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000) % daily.verses.length;
}
function Photo({ id, active, reduced }: { id: string; active: boolean; reduced: boolean }) {
  const opacity = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => {
    const animation = Animated.timing(opacity, { toValue: active ? 1 : 0, duration: reduced ? 0 : 1150, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [active, opacity, reduced]);
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', inset: 0, opacity }}>
    <Image source={DAILY_PHOTOS[id]} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessible={false} />
  </Animated.View>;
}
export default function DailyPhotoVerse() {
  const { colors } = useTheme();
  const router = useRouter();
  const [day, setDay] = useState(dayIndex);
  const [frame, setFrame] = useState(0);
  const [reduced, setReduced] = useState(true);
  const [paused, setPaused] = useState(false);
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [credits, setCredits] = useState(false);
  const [copied, setCopied] = useState(false);
  const [text, setText] = useState('');
  const entry = daily.verses[day];
  const book = BOOKS[entry.book - 1].name;
  const reference = `${book} ${entry.chapter}:${entry.verse}`;
  const photo = daily.photos.find(item => item.id === entry.photos[frame])!;
  const verse = text || fallback[day];
  useFocusEffect(useCallback(() => { setFocused(true); setDay(dayIndex()); return () => setFocused(false); }, []));
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduced(value); }).catch(() => {});
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    const app = AppState.addEventListener('change', value => { setActive(value === 'active'); if (value === 'active') setDay(dayIndex()); });
    return () => { mounted = false; motion.remove(); app.remove(); };
  }, []);
  useEffect(() => {
    if (paused || reduced || !focused || !active || credits) return;
    const timer = setInterval(() => { setFrame(value => (value + 1) % entry.photos.length); setDay(dayIndex()); }, 7500);
    return () => clearInterval(timer);
  }, [paused, reduced, focused, active, credits, entry.photos.length]);
  useEffect(() => {
    let mounted = true;
    setText(''); setFrame(0);
    void (async () => {
      try {
        const db = await openBibleDb();
        let row: { text: string } | null;
        try { row = await db.getFirstAsync('SELECT text FROM verse WHERE book_id = ? AND chapter = ? AND verse = ?', [entry.book, entry.chapter, entry.verse]); }
        catch { row = await db.getFirstAsync('SELECT text FROM verses WHERE book_id = ? AND chapter = ? AND verse = ?', [entry.book, entry.chapter, entry.verse]); }
        if (mounted && row?.text) setText(row.text);
      } catch { /* Bundled KJV text remains available offline. */ }
    })();
    return () => { mounted = false; };
  }, [day, entry.book, entry.chapter, entry.verse]);
  useEffect(() => { if (!copied) return; const timer = setTimeout(() => setCopied(false), 1800); return () => clearTimeout(timer); }, [copied]);
  const iconButton = { minWidth: 44, minHeight: 44, alignItems: 'center' as const, justifyContent: 'center' as const };
  return <>
    <View accessibilityLabel="Verse of the day" style={{ minHeight: 320, borderRadius: 25, overflow: 'hidden', backgroundColor: '#173538', paddingHorizontal: 22, paddingTop: 10, paddingBottom: 8, justifyContent: 'space-between' }}>
      {entry.photos.map((id, index) => <Photo key={id} id={id} active={frame === index} reduced={reduced} />)}
      <View pointerEvents="none" style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(3,25,29,0.56)' }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ color: '#f9fcfa', fontSize: 12, fontWeight: '600', letterSpacing: 1.7 }}>VERSE OF THE DAY</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Copy verse" onPress={() => { void Clipboard.setStringAsync(`${verse} — ${reference} KJV`).then(() => setCopied(true)); }} style={iconButton}><Ionicons name={copied ? 'checkmark-outline' : 'copy-outline'} size={20} color="#f9fcfa" /></Pressable>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Open ${reference} in the Bible`} onPress={() => router.navigate({ pathname: '/(auth)/(drawer)/bible', params: { ref: reference, jump: String(Date.now()) } })} style={{ paddingVertical: 16 }}>
        <Text style={{ fontFamily: scriptureFontFamily, fontSize: verse.length > 145 ? 22 : 27, lineHeight: verse.length > 145 ? 28 : 35, letterSpacing: -0.4, color: '#f9fcfa' }}>{verse}</Text>
        <Text style={{ color: '#f9fcfa', fontWeight: '600', fontSize: 14, marginTop: 14 }}>{reference} · KJV  ›</Text>
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Photograph credits" onPress={() => setCredits(true)} style={{ ...iconButton, flex: 1, flexDirection: 'row', justifyContent: 'flex-start', gap: 6 }}><Ionicons name="information-circle-outline" color="#f9fcfa" size={18} /><Text numberOfLines={1} style={{ color: '#f9fcfa', fontSize: 13, flexShrink: 1 }}>{photo.name}</Text></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Share verse of the day" onPress={() => { void Share.share({ message: `${verse} — ${reference} KJV` }).catch(() => {}); }} style={iconButton}><Ionicons name="share-outline" size={19} color="#f9fcfa" /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={paused || reduced ? 'Resume photos' : 'Pause photos'} accessibilityState={{ disabled: reduced }} disabled={reduced} onPress={() => setPaused(!paused)} style={iconButton}><Ionicons name={paused || reduced ? 'play-outline' : 'pause-outline'} color="#f9fcfa" size={19} /></Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Next photograph" onPress={() => setFrame(value => (value + 1) % entry.photos.length)} style={iconButton}><Ionicons name="chevron-forward" color="#f9fcfa" size={19} /></Pressable>
      </View>
    </View>
    <Modal visible={credits} transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={() => setCredits(false)}>
      <Pressable onPress={() => setCredits(false)} accessibilityLabel="Close photograph credits" style={{ flex: 1, backgroundColor: 'rgba(6,24,25,0.5)', justifyContent: 'center', padding: 22 }}>
        <View accessibilityViewIsModal style={{ backgroundColor: colors.surface, padding: 24, borderRadius: 26, width: '100%', maxWidth: 580, alignSelf: 'center', gap: 16 }}>
          <Text style={{ color: colors.text, fontSize: 27, fontFamily: scriptureFontFamily }}>{photo.name}</Text>
          <Text style={{ color: colors.muted, lineHeight: 23 }}>Photograph by {photo.credit}. Resized and cropped for this card. Photographs illustrate the setting or theme of the verse.</Text>
          <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(photo.url); }}><Text style={{ color: colors.accent, paddingVertical: 10 }}>Original photograph ↗</Text></Pressable>
          <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL(photo.licenceUrl); }}><Text style={{ color: colors.accent, paddingVertical: 10 }}>{photo.licence} ↗</Text></Pressable>
          <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL('https://www.openbible.info/geo/'); }}><Text style={{ color: colors.accent, paddingVertical: 10 }}>Location data · OpenBible.info ↗</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => setCredits(false)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.accent, fontWeight: '600' }}>Done</Text></Pressable>
        </View>
      </Pressable>
    </Modal>
  </>;
}
