import { themedStyles, useTheme } from '@/utils/theme';
import * as Clipboard from 'expo-clipboard';
import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import * as SQLite from 'expo-sqlite';
import { useSQLiteContext } from 'expo-sqlite';
import { useAuth } from '@clerk/clerk-expo';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import HeaderDropDown from '@/components/HeaderDropDown';
import { BOOKS, BOOK_ID_TO_NAME, BOOK_NAME_TO_ID } from '@/constants/bibleBooks';
import Colors from '@/constants/Colors';
import StudyNoteEditor from '@/components/StudyNoteEditor';
import { saveStudyNote } from '@/utils/studyNotes';
import { openBibleDb } from '@/utils/bibleDb';
import { bibleStorageBookId } from '@/utils/bibleBookIds';
import { completePlanDay, getSavedVerses, getStudySummary, READING_PLAN, savePosition, SavedVerse, toggleSavedVerse, verseDraft } from '@/utils/study';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scriptureFontFamily, spacing } from '@/constants/DesignTokens';
import { loadTranslation, TRANSLATIONS, type Translation } from '@/utils/content';
import { getHighlights, HIGHLIGHT_COLORS, saveHighlight, type LocalHighlight, type HighlightColor } from '@/utils/highlights';

type VerseRow = { verse: number; text: string };
type SearchResult = { book_id: number; chapter: number; verse: number; text: string };

// ---- tiny helper: parse "John 3:16" / "1 John 4:7-8" to {book, chapter, verse} (first verse if range)
function parseSimpleRef(refRaw: string | undefined): {
  book?: string;
  chapter?: number;
  verse?: number;
} {
  if (!refRaw) return {};
  const ref = refRaw.trim().replace(/\s+/g, ' ');
  // split into book name + "chapter:verse"
  const m = /(.*)\s+(\d+):(\d+)/i.exec(ref);
  if (!m) return {};
  const [, bookPart, chStr, vStr] = m;
  const chapter = parseInt(chStr, 10);
  const verse = parseInt(vStr, 10);

  // try to match book by startsWith (case-insensitive) against known names
  const target = bookPart.toLowerCase();
  const found =
    BOOKS.find((b) => b.name.toLowerCase() === target) ||
    BOOKS.find((b) => b.name.toLowerCase().startsWith(target));
  return { book: found?.name, chapter, verse };
}

export default function BibleScreen() {
  useTheme();
  const { ref: refParam, jump, planDay } = useLocalSearchParams<{ ref?: string; jump?: string; planDay?: string }>();
  const appDb = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { width: viewportWidth, height: viewportHeight } = useWindowDimensions();
  const router = useRouter();
  const { isSignedIn, getToken } = useAuth();
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState<SavedVerse[]>([]);
  const [actionVerse, setActionVerse] = useState<VerseRow | null>(null);
  const [noteVerse, setNoteVerse] = useState<VerseRow | null>(null);
  const [fontSize, setFontSize] = useState(17);
  const [notice, setNotice] = useState('');
  const [completedDays, setCompletedDays] = useState<number[]>([]);
  const [retry, setRetry] = useState(0);
  const [translation, setTranslation] = useState<Translation>('BSB');
  const [versionOpen, setVersionOpen] = useState(false);
  const [sizeOpen, setSizeOpen] = useState(false);
  const [testament, setTestament] = useState<'All' | 'Old' | 'New'>('All');
  const [colored, setColored] = useState<LocalHighlight[]>([]);
  const highlightDotSize = Math.min(64, Math.max(40, Math.floor((viewportWidth - spacing.xl * 2 - spacing.sm * 5) / 6)));
  const actionSheetMinHeight = Math.min(
    viewportHeight - insets.top - 8,
    viewportWidth > 720 ? 760 : Math.round(viewportHeight * 0.86),
  );
  useEffect(() => { AsyncStorage.getItem('bible.translation.v1').then(value => { if (value && value in TRANSLATIONS) setTranslation(value as Translation); }).catch(() => {}); }, []);
  useFocusEffect(useCallback(() => { getHighlights().then(setColored).catch(() => setNotice('Couldn’t load highlight colours.')); }, []));
  const highlightId = (verse: number) => `bible:${bookName}:${chapter}:${verse}`;
  async function colorVerse(color: HighlightColor) {
    if (!actionVerse) return;
    try {
      await saveHighlight({ id: highlightId(actionVerse.verse), color, book: bookName, text: actionVerse.text, reference: `${bookName} ${chapter}:${actionVerse.verse}` });
      if (!saved.some(s => s.book === bookName && s.chapter === chapter && s.verse === actionVerse.verse && s.kind === 'highlight')) await toggleSavedVerse(appDb, { book: bookName, chapter, ...actionVerse, kind: 'highlight' }, false);
      setColored(await getHighlights()); setSaved(await getSavedVerses(appDb)); setActionVerse(null);
    } catch { setNotice('Couldn’t save this highlight. Please try again.'); }
  }
  useEffect(() => {
    AsyncStorage.getItem('bible.readingFontSize.v1').then(value => {
      const parsed = Number(value);
      if (Number.isFinite(parsed) && parsed >= 14 && parsed <= 28) setFontSize(parsed);
    }).catch(() => {});
  }, []);
  const planIndex = planDay === undefined ? -1 : Number(planDay);
  const planEntry = Number.isInteger(planIndex) ? READING_PLAN[planIndex] : undefined;
  const pendingTarget = useRef<number | null>(null);
  const visibleMeta = useRef<{ book: string; chapter: number } | null>(null);
  const lastVisible = useRef('');
  const positionQueue = useRef(Promise.resolve());
  const persistPosition = (book: string, ch: number, verse: number) => {
    positionQueue.current = positionQueue.current.then(() => savePosition(appDb, { book, chapter: ch, verse }))
      .catch(() => setNotice('We couldn’t save your reading position. Tap a verse to try again.'));
  };
  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: { item: VerseRow }[] }) => {
    const meta = visibleMeta.current;
    if (!meta || !viewableItems.length) return;
    const target = pendingTarget.current;
    if (target && !viewableItems.some(v => v.item.verse === target)) return;
    const verse = target || viewableItems[0].item.verse;
    pendingTarget.current = null;
    const key = `${meta.book}-${meta.chapter}-${verse}`;
    if (lastVisible.current === key) return;
    lastVisible.current = key;
    persistPosition(meta.book, meta.chapter, verse);
  }).current;
  useFocusEffect(useCallback(() => {
    getSavedVerses(appDb).then(setSaved).catch(() => setNotice('We couldn’t load your saved verses. Reopen the Bible to try again.'));
    getStudySummary(appDb).then(s => setCompletedDays(s.plan.completed)).catch(() => setNotice('We couldn’t load your reading progress.'));
  }, [appDb]));
  async function saveMark(kind: SavedVerse['kind']) {
    if (!actionVerse) return;
    const item: SavedVerse = { book: bookName, chapter, ...actionVerse, kind };
    const remove = saved.some(s => s.book === bookName && s.chapter === chapter && s.verse === item.verse && s.kind === kind);
    setSaved(current => remove
      ? current.filter(s => !(s.book === item.book && s.chapter === item.chapter && s.verse === item.verse && s.kind === kind))
      : [...current.filter(s => !(s.book === item.book && s.chapter === item.chapter && s.verse === item.verse && s.kind === kind)), item]);
    try {
      await toggleSavedVerse(appDb, item, remove);
      if (kind === 'highlight') {
        await saveHighlight({ id: highlightId(item.verse), color: 'Yellow', book: bookName, text: item.text, reference: `${bookName} ${chapter}:${item.verse}` }, remove);
        setColored(await getHighlights());
      }
      setSaved(await getSavedVerses(appDb));
      setNotice(`${kind === 'bookmark' ? 'Bookmark' : 'Highlight'} ${remove ? 'removed' : 'saved'}.`);
      setActionVerse(null);
    } catch {
      setSaved(await getSavedVerses(appDb).catch(() => saved));
      setNotice('We couldn’t save that change. Please try again.');
    }
  }

  // ===== Full Bible Search =====
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openSearch = () => {
    setSearchQuery('');
    setSearchResults([]);
    setSearchOpen(true);
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setSearchQuery('');
    setSearchResults([]);
  };

  const runSearch = async (q: string) => {
    const term = q.trim();
    if (!term || !db) {
      setSearchResults([]);
      return;
    }
    setSearchLoading(true);
    try {
      let results: SearchResult[] = [];
      if (translation !== 'KJV') {
        const text = await loadTranslation(translation);
        for (let b = 0; b < text.length && results.length < 100; b++) {
          for (let c = 0; c < text[b].length && results.length < 100; c++) {
            for (const [verse, value] of Object.entries(text[b][c] || {})) {
              if (results.length < 100 && value.toLowerCase().includes(term.toLowerCase())) results.push({ book_id: BOOKS[b].id, chapter: c + 1, verse: Number(verse), text: value });
            }
          }
        }
      } else {
      try {
        results = await db.getAllAsync<SearchResult>(
          'SELECT b.book_reference_id AS book_id,v.chapter,v.verse,v.text FROM verse v JOIN book b ON b.id=v.book_id WHERE b.id<=66 AND v.text LIKE ? LIMIT 100',
          [`%${term}%`]
        );
      } catch {
        results = await db.getAllAsync<SearchResult>(
          'SELECT b.book_reference_id AS book_id,v.chapter,v.verse,v.text FROM verses v JOIN book b ON b.id=v.book_id WHERE b.id<=66 AND v.text LIKE ? LIMIT 100',
          [`%${term}%`]
        );
      }
      }
      setSearchResults(results);
    } catch {
      setSearchResults([]);
    } finally {
      setSearchLoading(false);
    }
  };

  const onSearchChange = (text: string) => {
    setSearchQuery(text);
    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => runSearch(text), 300);
  };

  const onSelectSearchResult = (result: SearchResult) => {
    const name = BOOK_ID_TO_NAME[result.book_id];
    if (name) {
      setBookName(name);
      setChapter(result.chapter);
      setChapterInput(String(result.chapter));
      setHighlightVerse(result.verse);
      pendingTarget.current = result.verse;
      setQuery('');
    }
    closeSearch();
  };

  const handleCopyVerse = async (verseNum: number, text: string) => {
    const formatted = `${bookName} ${chapter}:${verseNum} — "${text}"`;
    await Clipboard.setStringAsync(formatted);
    Alert.alert('Copied', 'Verse copied.');
  };

  const handleSaveVerse = async (verseNum: number, content: string) => {
    const reference = `${bookName} ${chapter}:${verseNum}`;
    try {
      await saveStudyNote(appDb, !!isSignedIn, getToken, { content, source: 'bible', reference });
      setNotice(isSignedIn ? 'Note synced to your account.' : 'Note saved on this device.');
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Couldn’t save note. Please try again.');
      throw caught;
    }
  };

  const updateFontSize = (next: number) => {
    const value = Math.max(14, Math.min(28, next));
    setFontSize(value);
    void AsyncStorage.setItem('bible.readingFontSize.v1', String(value)).catch(() =>
      setNotice('Font size changed for this session but could not be saved.'),
    );
  };

  const onVerseLongPress = (verseNum: number, text: string) => {
    persistPosition(bookName, chapter, verseNum);
    setActionVerse({ verse: verseNum, text });
  };

  // DB + loading
  const [db, setDb] = useState<SQLite.SQLiteDatabase | null>(null);
  const [loadingDb, setLoadingDb] = useState(true);
  const [error, setError] = useState<string>('');

  // Current reference
  const [bookName, setBookName] = useState<string>('Genesis');
  const [chapter, setChapter] = useState<number>(1);
  const [chapterInput, setChapterInput] = useState<string>('1'); // 🔹 input text for chapter
  const activePlan = planEntry && refParam === planEntry.reference && parseSimpleRef(planEntry.reference).book === bookName && parseSimpleRef(planEntry.reference).chapter === chapter;

  // Highlighted verse (when navigated via ?ref=)
  const [highlightVerse, setHighlightVerse] = useState<number | null>(null);

  // In-chapter search
  const [query, setQuery] = useState<string>('');

  // Verses
  const [rows, setRows] = useState<VerseRow[]>([]);
  const [loadingVerses, setLoadingVerses] = useState(false);

  // flatlist ref to scroll to verse
  const listRef = useRef<FlatList<VerseRow>>(null);
  const headerHeight = useRef(0);

  // ===== Books & Chapters modal (searchable) =====
  const [libOpen, setLibOpen] = useState(false);
  const [libBook, setLibBook] = useState<string>(bookName);
  const [libSearch, setLibSearch] = useState('');

  const filteredBooks = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    return BOOKS.filter((b, i) => (testament === 'All' || (testament === 'Old' ? i < 39 : i >= 39)) && (!q || b.name.toLowerCase().includes(q)));
  }, [libSearch, testament]);

  const openLibrary = () => {
    Keyboard.dismiss();
    setLibBook(bookName);
    setLibSearch('');
    setLibOpen(true);
  };

  const applyRef = (bname: string, ch: number) => {
    visibleMeta.current = null;
    pendingTarget.current = null;
    setHighlightVerse(null);
    setBookName(bname);
    setChapter(ch);
    setChapterInput(String(ch)); // 🔹 keep the input synced
    setQuery('');
    setLibOpen(false);
  };

  // Open DB
  useEffect(() => {
    (async () => {
      try {
        setLoadingDb(true);
        const dbase = await openBibleDb();
        setDb(dbase);
        setError('');
      } catch (e: any) {
        console.error(e);
        setError(e?.message || 'We couldn’t open the Bible. Please try again.');
      } finally {
        setLoadingDb(false);
      }
    })();
  }, [retry]);

  useEffect(() => {
    let cancelled = false;
    getStudySummary(appDb).then(({ position }) => {
      if (cancelled) return;
      const parsed = parseSimpleRef(refParam);
      const p = parsed.book && parsed.chapter
        ? { book: parsed.book, chapter: parsed.chapter, verse: parsed.verse || 1 }
        : position;
      if (p) {
        setBookName(p.book); setChapter(p.chapter); setChapterInput(String(p.chapter));
        setHighlightVerse(p.verse); pendingTarget.current = p.verse;
      }
      setReady(true);
    }).catch(() => setError('We couldn’t restore your reading position. Reopen the Bible to try again.'));
    return () => { cancelled = true; };
    // Only hydrate once. Explicit navigation is handled below after hydration.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appDb]);

  // Clamp chapter when book changes, and sync the input
  useEffect(() => {
    const meta = BOOKS.find((b) => b.name === bookName);
    if (!meta) return;

    let next = chapter;
    if (next > meta.chapters) next = meta.chapters;
    if (next < 1) next = 1;

    if (next !== chapter) {
      setChapter(next);
    }
    setChapterInput(String(next)); // 🔹 ensure the input shows a valid chapter for that book
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookName]);

  // If a ?ref= is provided, jump to it (book + chapter), and remember verse to highlight.
  useEffect(() => {
    if (!ready) return;
    const { book, chapter: ch, verse } = parseSimpleRef(refParam);
    if (book && ch) {
      visibleMeta.current = null;
      setQuery('');
      setBookName(book);
      setChapter(ch);
      setChapterInput(String(ch)); // 🔹 sync input with deep link
      setHighlightVerse(Number.isFinite(verse as number) ? (verse as number) : null);
      pendingTarget.current = verse || 1;
    }
  }, [refParam, jump, ready]);

  // Load verses on ref change
  useEffect(() => {
    if (!db || !ready) return;
    let cancelled = false;
    visibleMeta.current = null;
    (async () => {
      try {
        setLoadingVerses(true);
        const bookId = await bibleStorageBookId(db, BOOK_NAME_TO_ID[bookName]);
        let out: VerseRow[] = [];
        try {
          out = await db.getAllAsync<VerseRow>(
            'SELECT verse, text FROM verse WHERE book_id = ? AND chapter = ? ORDER BY verse',
            [bookId, chapter]
          );
        } catch {
          out = await db.getAllAsync<VerseRow>(
            'SELECT verse, text FROM verses WHERE book_id = ? AND chapter = ? ORDER BY verse',
            [bookId, chapter]
          );
        }
        if (translation !== 'KJV') {
          const text = await loadTranslation(translation);
          const index = BOOKS.findIndex(b => b.name === bookName);
          out = Object.entries(text[index]?.[chapter - 1] || {}).map(([verse, text]) => ({ verse: Number(verse), text }));
        }
        if (cancelled) return;
        setRows(out);
        visibleMeta.current = { book: bookName, chapter };
        persistPosition(bookName, chapter, pendingTarget.current || 1);
        setError('');
      } catch (e: any) {
        if (cancelled) return;
        console.error(e);
        setRows([]);
        setError(e?.message || 'We couldn’t load these verses. Please try again.');
      } finally {
        if (!cancelled) setLoadingVerses(false);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, ready, bookName, chapter, refParam, jump, translation, retry]);

  // After verses load, scroll to the highlighted verse (if any)
  useEffect(() => {
    if (!highlightVerse || rows.length === 0) return;
    const index = rows.findIndex((r) => r.verse === highlightVerse);
    if (index >= 0) {
      requestAnimationFrame(() => {
        listRef.current?.scrollToIndex({ index, animated: false, viewPosition: 0, viewOffset: headerHeight.current + 8 });
      });
    }
  }, [rows, highlightVerse]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.text.toLowerCase().includes(q));
  }, [rows, query]);

  return (
    <View style={styles.page}>
      {!!notice && <Text accessibilityLiveRegion="polite" style={{ color: Colors.coralSoft, paddingHorizontal: 20, paddingVertical: 6 }}>{notice}</Text>}
        {activePlan && <TouchableOpacity style={{ paddingVertical: 12 }} disabled={completedDays.includes(planIndex)}
          onPress={async () => {
            try { await completePlanDay(appDb, planIndex); setCompletedDays([...completedDays, planIndex]); setNotice('Plan reading completed. Return to Today for the next day.'); }
            catch { setNotice('We couldn’t mark this reading as complete. Please try again.'); }
          }}>
          <Text style={{ color: Colors.coralSoft, fontWeight: '700' }}>{completedDays.includes(planIndex) ? 'Reading completed' : `Mark day ${planIndex + 1} complete · ${planEntry?.reference}`}</Text>
        </TouchableOpacity>}
      <Stack.Screen
        options={{
          headerTitle: () => <HeaderDropDown title="Bible" />,
          headerShadowVisible: false,
          headerStyle: { backgroundColor: Colors.header_bg },
          headerTintColor: Colors.header_txt,
          headerRight: () => (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Search all Bible verses"
              onPress={openSearch}
              style={{ width: 44, height: 44, marginRight: 8, alignItems: 'center', justifyContent: 'center' }}
            >
              <Ionicons name="search-outline" size={22} color={Colors.header_txt} />
            </TouchableOpacity>
          ),
        }}
      />

      {/* Main list with a sticky header for controls */}
      <FlatList
        ref={listRef}
        data={filtered}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={{ itemVisiblePercentThreshold: 50, minimumViewTime: 250 }}
        onScrollToIndexFailed={({ index, averageItemLength }) => {
          listRef.current?.scrollToOffset({ offset: Math.max(0, averageItemLength * index), animated: false });
          setTimeout(() => {
            if (index < rows.length) listRef.current?.scrollToIndex({ index, animated: false, viewPosition: 0, viewOffset: headerHeight.current + 8 });
          }, 150);
        }}
        keyExtractor={(item) => String(item.verse)}
        keyboardShouldPersistTaps="handled"
        stickyHeaderIndices={[0]}
        contentContainerStyle={[styles.listContent, { paddingBottom: spacing.lg + insets.bottom }]}
        ListHeaderComponent={
          <View style={styles.readerBar} onLayout={event => { headerHeight.current = event.nativeEvent.layout.height; }}>
            <View style={styles.readerTop}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Choose Bible book. Current book: ${bookName}`} onPress={openLibrary} style={styles.readerTitleButton}>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={styles.readerTitle}>{bookName} {chapter} <Text style={{ fontSize: 19 }}>⌄</Text></Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={`Bible version: ${TRANSLATIONS[translation][0]}`} onPress={() => setVersionOpen(true)} style={styles.translationPill}><Text style={styles.versionText}>{translation} ⌄</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Bible text appearance" onPress={() => setSizeOpen(!sizeOpen)} style={styles.readerIcon}><Text style={{ color: Colors.text, fontFamily: scriptureFontFamily, fontSize: 20 }}>Aa</Text></Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Search all Bible verses" onPress={openSearch} style={styles.readerIcon}><Ionicons name="search-outline" size={20} color={Colors.text} /></Pressable>
            </View>
            {sizeOpen && <View style={{ paddingVertical: 10, gap: 8 }}>
                <Text style={styles.label}>Text size</Text>
                <View style={styles.fontControlRow}>
                  <Pressable accessibilityRole="button" accessibilityLabel="Decrease Bible text size" disabled={fontSize <= 14}
                    onPress={() => updateFontSize(fontSize - 1)} style={[styles.fontButton, fontSize <= 14 && styles.controlDisabled]}>
                    <Text style={styles.fontButtonText}>A−</Text>
                  </Pressable>
                  <Text accessibilityLabel={`Bible text size ${fontSize}`} style={styles.fontSizeLabel}>{fontSize}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Increase Bible text size" disabled={fontSize >= 28}
                    onPress={() => updateFontSize(fontSize + 1)} style={[styles.fontButton, fontSize >= 28 && styles.controlDisabled]}>
                    <Text style={styles.fontButtonText}>A+</Text>
                  </Pressable>
                </View>
            </View>}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              {([-1, 1] as const).map(direction => <Pressable key={direction} accessibilityRole="button" accessibilityLabel={direction < 0 ? 'Previous chapter' : 'Next chapter'} disabled={direction < 0 ? bookName === BOOKS[0].name && chapter === 1 : bookName === BOOKS[65].name && chapter === BOOKS[65].chapters} style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }} onPress={() => {
                let index = BOOKS.findIndex(b => b.name === bookName); let next = chapter + direction;
                if (next < 1) { if (!index) return; index--; next = BOOKS[index].chapters; }
                else if (next > BOOKS[index].chapters) { if (index === BOOKS.length - 1) return; index++; next = 1; }
                applyRef(BOOKS[index].name, next); listRef.current?.scrollToOffset({ offset: 0, animated: false });
              }}><Text style={{ color: Colors.coral, fontSize: 26 }}>{direction < 0 ? '‹' : '›'}</Text></Pressable>)}
              <Pressable accessibilityRole="button" accessibilityLabel="Choose chapter" onPress={openLibrary} style={{ position: 'absolute', left: '30%', right: '30%', alignItems: 'center', minHeight: 44, justifyContent: 'center' }}><Text style={{ color: Colors.textMuted }}>Chapters</Text></Pressable>
            </View>
          </View>
        }
        renderItem={({ item }) => {
          const isHit = item.verse === highlightVerse;
          return (
            <Pressable
              style={{ paddingHorizontal: 14 }}
              accessibilityRole="button"
              accessibilityLabel={`Open actions for ${bookName} ${chapter}:${item.verse}`}
              onPress={() => onVerseLongPress(item.verse, item.text)}
              onLongPress={() => onVerseLongPress(item.verse, item.text)}
            >
              <View style={[styles.verseCard, isHit && styles.verseCardHit, saved.some(s => s.book === bookName && s.chapter === chapter && s.verse === item.verse && s.kind === 'highlight') && { backgroundColor: HIGHLIGHT_COLORS[colored.find(h => h.id === highlightId(item.verse))?.color || 'Yellow'] }]}>
                <Text style={[styles.verseNum, isHit && styles.verseNumHit]}>{item.verse}</Text>
                <Text style={[styles.verseText, { fontSize, lineHeight: Math.round(fontSize * 1.6) }, isHit && styles.verseTextHit, saved.some(s => s.book === bookName && s.chapter === chapter && s.verse === item.verse && s.kind === 'highlight') && { color: '#213237' }]}>{item.text}</Text>
                {saved.some(s => s.book === bookName && s.chapter === chapter && s.verse === item.verse && s.kind === 'bookmark') && <Ionicons name="bookmark" size={18} color={Colors.coral} />}
              </View>
            </Pressable>
          );
        }}
        ListFooterComponent={
          loadingDb || loadingVerses ? (
            <View style={styles.loading}>
              <ActivityIndicator size="small" color={Colors.primary} />
              <Text style={styles.dimText}>Loading the Bible…</Text>
            </View>
          ) : null
        }
      />
      <Modal visible={!!actionVerse} transparent animationType="slide" presentationStyle="overFullScreen" onRequestClose={() => setActionVerse(null)}>
          <View style={[styles.actionBackdrop, viewportWidth > 720 && { paddingHorizontal: spacing.sm }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            accessibilityRole="button"
            accessibilityLabel="Close verse actions"
            onPress={() => setActionVerse(null)}
          />
          <View style={[styles.actionSheet, {
            minHeight: actionSheetMinHeight,
            paddingHorizontal: viewportWidth > 720 ? spacing.xxl : spacing.xl,
            paddingTop: viewportWidth > 720 ? spacing.xl : spacing.md,
            paddingBottom: Math.max(insets.bottom, spacing.lg),
          }]}>
            <View style={[styles.actionHandle, viewportWidth > 720 && styles.actionHandleRoomy]} />
            <Text style={styles.actionEyebrow}>SELECTED VERSE</Text>
            <Text style={[styles.actionTitle, viewportWidth > 720 && styles.actionTitleRoomy]}>{bookName} {chapter}:{actionVerse?.verse} · {translation}</Text>
            <View style={[styles.actionHighlightRow, viewportWidth > 720 && styles.actionHighlightRowWide]}>
              {(Object.keys(HIGHLIGHT_COLORS) as HighlightColor[]).map(color => (
                <Pressable
                  key={color}
                  accessibilityRole="button"
                  accessibilityLabel={`Highlight verse in ${color}`}
                  accessibilityState={{ selected: colored.find(item => item.id === (actionVerse ? highlightId(actionVerse.verse) : ''))?.color === color }}
                  testID={`verse-highlight-${color.toLowerCase()}`}
                  onPress={() => void colorVerse(color)}
                  style={({ pressed }) => [
                    styles.actionHighlightButton,
                    { width: highlightDotSize, height: highlightDotSize, borderRadius: highlightDotSize / 2 },
                    pressed && styles.actionHighlightPressed,
                  ]}
                >
                  <View style={[
                    styles.actionHighlightDot,
                    { width: highlightDotSize, height: highlightDotSize, borderRadius: highlightDotSize / 2, backgroundColor: HIGHLIGHT_COLORS[color] },
                    colored.find(item => item.id === (actionVerse ? highlightId(actionVerse.verse) : ''))?.color === color && styles.actionHighlightSelected,
                  ]} />
                </Pressable>
              ))}
            </View>
            <View style={[styles.actionRows, viewportWidth > 720 && styles.actionRowsWide]}>
              {(() => {
                const exists = saved.some(s => s.book === bookName && s.chapter === chapter && s.verse === actionVerse?.verse && s.kind === 'bookmark');
                return (
                  <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel={`${exists ? 'Remove' : 'Add'} bookmark${actionVerse ? ` for ${bookName} ${chapter}:${actionVerse.verse}` : ''}`}
                    onPress={() => saveMark('bookmark')}
                    style={styles.actionRow}
                  >
                    <Ionicons name="flag" size={22} color={Colors.coral} />
                    <Text style={styles.actionRowText}>{exists ? 'Remove bookmark' : 'Add bookmark'}</Text>
                  </TouchableOpacity>
                );
              })()}
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Author insights"
                onPress={() => {
                  if (!actionVerse) return;
                  const verse = actionVerse.verse;
                  setActionVerse(null);
                  router.push({ pathname: '/(auth)/(drawer)/library', params: {
                    book: String(BOOK_NAME_TO_ID[bookName]), chapter: String(chapter), verse: String(verse),
                    jump: String(Date.now()),
                  } });
                }}
                style={styles.actionRow}
              >
                <Ionicons name="reader-outline" size={22} color={Colors.coral} />
                <Text style={styles.actionRowText}>Author insights</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Ask GospelAI about this verse"
                onPress={() => {
                  if (!actionVerse) return;
                  const draft = verseDraft(`${bookName} ${chapter}:${actionVerse.verse}`, actionVerse.text).replace('(KJV)', `(${translation})`);
                  setActionVerse(null);
                  router.push({ pathname: '/(auth)/(drawer)/(chat)/new', params: { draft, draftId: String(Date.now()) } });
                }}
                style={styles.actionRow}
              >
                <Ionicons name="sparkles-outline" size={22} color={Colors.coral} />
                <Text style={styles.actionRowText}>Ask GospelAI about this verse</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Write a note"
                onPress={() => {
                  if (!actionVerse) return;
                  setNoteVerse(actionVerse);
                  setActionVerse(null);
                }}
                style={styles.actionRow}
              >
                <Ionicons name="pencil-outline" size={22} color={Colors.coral} />
                <Text style={styles.actionRowText}>Write a note</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Copy verse"
                onPress={async () => {
                  if (!actionVerse) return;
                  try { await handleCopyVerse(actionVerse.verse, actionVerse.text); setNotice('Verse copied.'); setActionVerse(null); }
                  catch { setNotice('We couldn’t copy the verse. Please try again.'); }
                }}
                style={styles.actionRow}
              >
                <Ionicons name="copy-outline" size={22} color={Colors.coral} />
                <Text style={styles.actionRowText}>Copy verse</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close verse actions" onPress={() => setActionVerse(null)} style={[styles.actionClose, viewportWidth > 720 && styles.actionCloseWide]}>
              <Text style={styles.actionCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <StudyNoteEditor
        visible={!!noteVerse}
        reference={noteVerse ? `${bookName} ${chapter}:${noteVerse.verse}` : undefined}
        scriptureText={noteVerse?.text}
        onClose={() => setNoteVerse(null)}
        onSave={content => noteVerse ? handleSaveVerse(noteVerse.verse, content) : Promise.resolve()}
      />

      {/* Non-blocking error box */}
      {!!error && !loadingDb && !loadingVerses && (
        <View style={styles.errorBox}>
          <Text style={styles.dimText}>{error}</Text>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Try loading the Bible again" onPress={() => setRetry(r => r + 1)}><Text style={{ color: Colors.coralSoft, padding: 12 }}>Try again</Text></TouchableOpacity>
        </View>
      )}

      {/* ===== Full Bible Search modal ===== */}
      <Modal
        visible={searchOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={closeSearch}
      >
        <View style={styles.drawerRoot}>
          <View style={styles.drawerHeader}>
            <Text style={styles.drawerTitle}>Search the Bible</Text>
            <TouchableOpacity onPress={closeSearch}>
              <Text style={styles.drawerClose}>Done</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.drawerSearch}>
            <Text style={styles.label}>Find in {bookName} {chapter}</Text>
            <TextInput accessibilityLabel="Find words in this chapter" value={query} onChangeText={setQuery} placeholder="Find words in this chapter…" placeholderTextColor={Colors.textMuted} style={styles.drawerSearchInput} />
            <TouchableOpacity accessibilityRole="button" onPress={closeSearch} style={styles.actionItem}><Text style={{ color: Colors.coral }}>Show chapter matches</Text></TouchableOpacity>
            <TextInput
              placeholder="Search all verses (for example, love one another)…"
              accessibilityLabel="Search all Bible verses"
              value={searchQuery}
              onChangeText={onSearchChange}
              autoFocus
              style={styles.drawerSearchInput}
              placeholderTextColor={Colors.textMuted}
              clearButtonMode="while-editing"
              returnKeyType="search"
            />
          </View>

          {searchLoading ? (
            <View style={styles.searchCenter}>
              <ActivityIndicator size="small" color={Colors.primary} />
              <Text style={styles.searchDim}>Searching…</Text>
            </View>
          ) : searchQuery.trim().length > 0 && searchResults.length === 0 ? (
            <View style={styles.searchCenter}>
              <Ionicons name="search-outline" size={36} color="#3a3d4a" />
              <Text style={styles.searchDim}>No results found</Text>
            </View>
          ) : searchQuery.trim().length === 0 ? (
            <View style={styles.searchCenter}>
              <Ionicons name="book-outline" size={36} color="#3a3d4a" />
              <Text style={styles.searchDim}>Type a word or phrase to search the {translation} Bible</Text>
            </View>
          ) : (
            <FlatList
              data={searchResults}
              keyExtractor={(item, idx) => `${item.book_id}-${item.chapter}-${item.verse}-${idx}`}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 30 }}
              renderItem={({ item }) => {
                const bookName = BOOK_ID_TO_NAME[item.book_id] || `Book ${item.book_id}`;
                const ref = `${bookName} ${item.chapter}:${item.verse}`;
                return (
                  <Pressable onPress={() => onSelectSearchResult(item)} style={styles.searchRow}>
                    <View style={styles.searchRefPill}>
                      <Text style={styles.searchRefText}>{ref}</Text>
                    </View>
                    <Text style={styles.searchVerseText} numberOfLines={3}>{item.text}</Text>
                  </Pressable>
                );
              }}
              ListHeaderComponent={
                <Text style={styles.searchCount}>
                  {searchResults.length === 100
                    ? 'Top 100 results'
                    : `${searchResults.length} result${searchResults.length === 1 ? '' : 's'}`}
                </Text>
              }
            />
          )}
        </View>
      </Modal>

      {/* ===== Searchable Books & Chapters modal ===== */}
      <Modal visible={versionOpen} animationType="slide" onRequestClose={() => setVersionOpen(false)}>
        <View style={styles.drawerRoot}><View style={styles.drawerHeader}><Text style={styles.drawerTitle}>Bible translation</Text><TouchableOpacity onPress={() => setVersionOpen(false)}><Text style={styles.drawerClose}>Close</Text></TouchableOpacity></View>
          {(Object.keys(TRANSLATIONS) as Translation[]).map(code => <Pressable key={code} accessibilityRole="button" accessibilityState={{ selected: translation === code }} onPress={() => { setTranslation(code); setVersionOpen(false); void AsyncStorage.setItem('bible.translation.v1', code).catch(() => setNotice('Translation changed for this session only.')); }} style={styles.searchRow}><Text style={styles.heading}>{code} · {TRANSLATIONS[code][0]}</Text><Text style={styles.dimText}>{TRANSLATIONS[code][1]}</Text></Pressable>)}
        </View>
      </Modal>
      <Modal
        visible={libOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setLibOpen(false)}
      >
        <View style={styles.drawerRoot}>
          {/* Header */}
          <View style={styles.drawerHeader}>
            <Text style={styles.drawerTitle}>Books & Chapters</Text>
            <TouchableOpacity onPress={() => setLibOpen(false)}>
              <Text style={styles.drawerClose}>Close</Text>
            </TouchableOpacity>
          </View>

          {/* Search box */}
          <View style={styles.drawerSearch}>
            <TextInput
              placeholder="Search books (e.g., John, Romans)…"
              placeholderTextColor={Colors.textMuted}
              value={libSearch}
              onChangeText={setLibSearch}
              autoFocus
              style={styles.drawerSearchInput}
            />
          </View>

          {/* Two-pane content */}
          <View style={{ flexDirection: 'row', paddingHorizontal: 12, gap: 12 }}>{(['All', 'Old', 'New'] as const).map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: testament === value }} onPress={() => setTestament(value)} style={{ paddingVertical: 14 }}><Text style={{ color: Colors.coral, fontWeight: testament === value ? '800' : '400' }}>{value === 'All' ? 'All books' : `${value} Testament`}</Text></Pressable>)}</View>
          <View style={styles.drawerBody}>
            {/* Left: books list */}
            <View style={styles.booksPane}>
              <FlatList
                data={filteredBooks}
                keyExtractor={(b) => String(b.id)}
                keyboardShouldPersistTaps="handled"
                renderItem={({ item }) => {
                  const active = item.name === libBook;
                  return (
                    <TouchableOpacity
                      onPress={() => setLibBook(item.name)}
                      style={[styles.bookRow, active && styles.bookRowActive]}
                    >
                      <Text style={[styles.bookText, active && styles.bookTextActive]}>
                        {item.name}
                      </Text>
                    </TouchableOpacity>
                  );
                }}
              />
            </View>

            {/* Right: chapters grid */}
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 12 }}>
              <Text style={styles.chaptersTitle}>{libBook}</Text>
              <TextInput accessibilityLabel="Chapter number" keyboardType="number-pad" value={chapterInput} onChangeText={setChapterInput} onSubmitEditing={() => applyRef(libBook, Math.max(1, Math.min(BOOKS.find(b => b.name === libBook)?.chapters || 1, Number(chapterInput) || 1)))} style={[styles.input, { marginBottom: 12 }]} returnKeyType="go" />
              <View style={styles.chaptersGrid}>
                {Array.from(
                  { length: BOOKS.find((b) => b.name === libBook)?.chapters || 1 },
                  (_, i) => i + 1
                ).map((ch) => {
                  const active = libBook === bookName && ch === chapter;
                  return (
                    <TouchableOpacity
                      key={ch}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => applyRef(libBook, ch)}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {ch}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = themedStyles({
  readerBar: { paddingHorizontal: 20, paddingTop: 12, backgroundColor: Colors.background, borderBottomWidth: 1, borderColor: Colors.border, marginBottom: 12 },
  readerTop: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  readerTitleButton: { flex: 1, minWidth: 0, minHeight: 48, justifyContent: 'center' },
  readerTitle: { color: Colors.text, fontFamily: scriptureFontFamily, fontSize: 27, lineHeight: 34 },
  translationPill: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: 18, paddingHorizontal: 10, minHeight: 36, justifyContent: 'center' },
  readerIcon: { minWidth: 36, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  page: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  pageIntro: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 4,
  },
  phonePageIntro: {
    paddingVertical: 4,
    gap: 2,
  },
  phoneIntroText: {
    fontSize: 12,
    lineHeight: 16,
  },
  phoneIntroLink: {
    minHeight: 36,
    paddingVertical: 4,
  },
  listContent: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
  },

  // top controls (sticky header)
  controls: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 10,
    backgroundColor: Colors.surfaceSubtle,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
  },
  phoneControls: {
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 8,
    gap: 6,
  },
  field: { flex: 1, minWidth: 140 },
  fieldSmall: { width: 84 },
  fontControls: { minWidth: 128 },
  phoneFontControls: { minWidth: 128 },
  fontControlRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 },
  fontButton: { minWidth: 40, minHeight: 40, borderRadius: 10, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surfaceRaised, alignItems: 'center', justifyContent: 'center' },
  fontButtonText: { color: Colors.text, fontWeight: '800', fontSize: 14 },
  fontSizeLabel: { minWidth: 24, textAlign: 'center', color: Colors.textMuted, fontWeight: '700' },
  controlDisabled: { opacity: 0.45 },
  versionChoice: { height: 44, justifyContent: 'center', paddingHorizontal: 12 },
  versionText: { color: Colors.text, fontSize: 14, fontWeight: '700' },
  chapterSearch: { width: '100%' },
  phoneChapterSearch: { width: 'auto', flex: 1, minWidth: 150 },
  label: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 6,
    fontWeight: '600',
  },
  phoneHeading: {
    marginTop: 8,
    marginBottom: 6,
  },
  selectLike: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.plum,
  },
  input: {
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceRaised,
    color: Colors.text,
  },

  heading: {
    marginTop: 12,
    marginBottom: 8,
    fontSize: 20,
    fontWeight: '800',
    color: Colors.text,
  },

  verseCard: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    padding: 12,
    backgroundColor: Colors.background,
    borderRadius: 6,
    borderWidth: 0,
    borderColor: Colors.border,
    marginBottom: 8,
  },
  verseCardHit: {
    backgroundColor: Colors.plum,
    borderColor: Colors.borderStrong,
  },
  verseNum: {
    width: 26,
    height: 26,
    borderRadius: 13,
    textAlign: 'center',
    textAlignVertical: 'center',
    fontWeight: '800',
    color: Colors.textMuted,
    backgroundColor: Colors.surfaceRaised,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  verseNumHit: {
    backgroundColor: Colors.coral,
    color: Colors.onCoral,
    borderColor: 'transparent',
  },
  verseText: {
    flex: 1,
    color: Colors.scripture,
    lineHeight: 22,
    fontSize: 16,
    fontFamily: scriptureFontFamily,
  },
  verseTextHit: {
    fontWeight: '700',
  },

  loading: {
    padding: 14,
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  dimText: {
    color: Colors.textMuted,
    fontSize: 14,
  },
  errorBox: { paddingHorizontal: 14, paddingVertical: 10 },
  actionItem: { minHeight: 44, justifyContent: 'center', paddingVertical: 10 },
  actionBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: 'rgba(4,20,19,0.46)',
  },
  actionSheet: {
    width: '100%',
    maxWidth: 1024,
    alignSelf: 'center',
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
  },
  actionHandle: {
    alignSelf: 'center',
    width: 58,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.textMuted,
    marginBottom: spacing.lg,
  },
  actionHandleRoomy: {
    marginBottom: spacing.xxl,
  },
  actionEyebrow: {
    color: Colors.coral,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 3,
    marginBottom: spacing.md,
  },
  actionTitle: {
    color: Colors.text,
    fontSize: 27,
    lineHeight: 34,
    fontWeight: '700',
  },
  actionTitleRoomy: {
    marginTop: spacing.md,
  },
  actionHighlightRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  actionHighlightRowWide: {
    maxWidth: 800,
    alignSelf: 'flex-start',
  },
  actionHighlightButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionHighlightDot: {
    borderWidth: 1,
    borderColor: 'rgba(24,47,45,0.12)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 3,
    elevation: 2,
  },
  actionHighlightPressed: {
    opacity: 0.76,
    transform: [{ scale: 0.94 }],
  },
  actionHighlightSelected: {
    borderWidth: 2,
    borderColor: Colors.coral,
  },
  actionRows: {
    flexGrow: 1,
    justifyContent: 'space-evenly',
  },
  actionRowsWide: {
    width: '100%',
    maxWidth: 880,
    alignSelf: 'flex-start',
  },
  actionRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  actionRowText: {
    color: Colors.coral,
    fontSize: 20,
    fontWeight: '600',
  },
  actionClose: {
    minHeight: 60,
    marginTop: spacing.lg,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceRaised,
  },
  actionCloseText: {
    color: Colors.coral,
    fontSize: 18,
    fontWeight: '700',
  },
  actionCloseWide: {
    width: '100%',
    maxWidth: 880,
    alignSelf: 'flex-start',
  },
  code: {
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace' }),
  },

  // ===== modal drawer styles =====
  drawerRoot: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  drawerHeader: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  drawerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.text,
  },
  drawerClose: {
    minHeight: 44,
    minWidth: 44,
    textAlignVertical: 'center',
    color: Colors.coral,
    fontWeight: '700',
  },
  drawerSearch: { padding: 12 },
  drawerSearchInput: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    backgroundColor: Colors.surfaceRaised,
    color: Colors.text,
  },
  drawerBody: { flex: 1, flexDirection: 'row' },

  booksPane: {
    width: '43%',
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: Colors.border,
    backgroundColor: Colors.surfaceSubtle,
  },
  bookRow: { paddingVertical: 12, paddingHorizontal: 12 },
  bookRowActive: { backgroundColor: Colors.plum },
  bookText: {
    fontSize: 14,
    color: Colors.text,
  },
  bookTextActive: { fontWeight: '700' },

  chaptersPane: { flex: 1, padding: 12 },
  chaptersTitle: {
    fontWeight: '700',
    marginBottom: 8,
    fontSize: 15,
    color: Colors.text,
  },
  chaptersGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },

  chip: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surfaceRaised,
  },
  chipActive: {
    backgroundColor: Colors.plum,
  },
  chipText: {
    color: Colors.text,
    fontWeight: '600',
  },
  chipTextActive: {
    color: Colors.text,
  },

  searchCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 12,
  },
  searchDim: {
    color: Colors.textMuted,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  searchCount: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 12,
    color: '#8a90a2',
    fontWeight: '600',
  },
  searchRow: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
    gap: 6,
  },
  searchRefPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(143,215,229,0.13)',
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  searchRefText: {
    color: Colors.coralSoft,
    fontWeight: '700',
    fontSize: 12,
  },
  searchVerseText: {
    color: Colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
});