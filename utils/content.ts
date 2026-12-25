// Bundled Bible translations and study material (gzipped JSON assets), loaded on demand.
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { gunzipSync, strFromU8 } from 'fflate';
import { Platform } from 'react-native';

const ASSETS = {
  'bible-bsb': require('@/assets/content/bible-bsb.dat'),
  'bible-webbe': require('@/assets/content/bible-webbe.dat'),
  'bible-msb': require('@/assets/content/bible-msb.dat'),
  'bible-asv': require('@/assets/content/bible-asv.dat'),
  'bible-ylt': require('@/assets/content/bible-ylt.dat'),
  'study-notes': require('@/assets/content/study-notes.dat'),
  'study-intros': require('@/assets/content/study-intros.dat'),
  'study-articles': require('@/assets/content/study-articles.dat'),
  'study-stories': require('@/assets/content/study-stories.dat'),
};
const cache = new Map<string, Promise<unknown>>();

function load<T>(name: keyof typeof ASSETS): Promise<T> {
  let pending = cache.get(name);
  if (!pending) {
    pending = (async () => {
      const asset = Asset.fromModule(ASSETS[name]);
      let bytes: Uint8Array;
      if (Platform.OS === 'web') {
        const response = await fetch(asset.uri);
        if (!response.ok) throw new Error('This content could not be loaded. Please retry.');
        bytes = new Uint8Array(await response.arrayBuffer());
      } else {
        await asset.downloadAsync();
        bytes = await new File(asset.localUri!).bytes();
      }
      return JSON.parse(strFromU8(gunzipSync(bytes)));
    })();
    // A failed load must remain retryable.
    pending.catch(() => cache.delete(name));
    cache.set(name, pending);
  }
  return pending as Promise<T>;
}

export const TRANSLATIONS = {
  BSB: ['Berean Standard Bible', 'Everyday reading'],
  WEBBE: ['World English Bible British Edition', 'Modern English for Ireland and Britain'],
  MSB: ['Majority Standard Bible', 'Majority Text tradition'],
  ASV: ['American Standard Version', 'Traditional Bible study'],
  YLT: ['Young’s Literal Translation', 'In-depth literal study'],
  KJV: ['King James Version', 'Classic English'],
} as const;
export type Translation = keyof typeof TRANSLATIONS;

/** [canonical book index 0-65][chapter - 1][verse] = text. KJV is read from SQLite instead. */
export type BibleText = Record<number, string>[][];
export const loadTranslation = (code: Exclude<Translation, 'KJV'>) =>
  load<BibleText>(`bible-${code.toLowerCase()}` as keyof typeof ASSETS);

/** Indexed by canonical book index. Row: [startChapter, startVerse, endChapter, endVerse, paragraphs]. */
export const loadStudyNotes = () => load<[number, number, number, number, string[]][][]>('study-notes');
/** Indexed by canonical book index: paragraphs. */
export const loadStudyIntros = () => load<string[][]>('study-intros');
/** [character profiles, topical articles, dictionary], each [title, paragraphs][]. */
export const loadStudyArticles = () => load<[string, string[]][][]>('study-articles');
/** [name, scripture reference, [imageId, caption][]][]. Images: https://cdn.door43.org/obs/jpg/360px/obs-en-{id}.jpg */
export const loadStories = () => load<[string, string, [string, string][]][]>('study-stories');
