import AsyncStorage from '@react-native-async-storage/async-storage';
import { BOOKS } from '@/constants/bibleBooks';

export const HIGHLIGHT_COLORS = { Yellow: '#f2dc82', Mint: '#bce1cd', Blue: '#b9d9ed', Pink: '#efc2d0', Lavender: '#d6c9ec', Peach: '#efccae' };
export type HighlightColor = keyof typeof HIGHLIGHT_COLORS;
export type LocalHighlight = { id: string; color: HighlightColor; text: string; reference: string; book?: string; work?: string; section?: string; paragraph?: number };
const KEY = 'gospelai.highlights.v1';
export function highlightBook(title: string) {
  return [...BOOKS].sort((a, b) => b.name.length - a.name.length).find(b => title === b.name || title.startsWith(`${b.name} `))?.name;
}
let queue = Promise.resolve();
export async function getHighlights(): Promise<LocalHighlight[]> {
  return JSON.parse(await AsyncStorage.getItem(KEY) || '[]');
}
export function saveHighlight(item: LocalHighlight, remove = false) {
  const task = queue.then(async () => {
    const items = (await getHighlights()).filter(row => row.id !== item.id);
    if (!remove) items.push(item);
    await AsyncStorage.setItem(KEY, JSON.stringify(items));
  });
  queue = task.catch(() => {});
  return task;
}
