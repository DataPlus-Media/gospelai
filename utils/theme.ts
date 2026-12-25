import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

export const palettes = {
  light: { background: '#edf0eb', text: '#213237', accent: '#276f63', border: '#cbd9d1', surface: '#fafcf9', tint: '#dee8df', muted: '#4b6464' },
  dark: { background: '#0d171b', text: '#f1f5f1', accent: '#a9e3df', border: '#2b4147', surface: '#17262b', tint: '#24464a', muted: '#9db1b5' },
} as const;
export type ThemeMode = keyof typeof palettes;
let mode: ThemeMode = 'light';
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const getTheme = () => mode;
export const getPalette = () => palettes[mode];
let revision = 0;
export const getThemeRevision = () => revision;
function update(next: ThemeMode) {
  mode = next;
  revision++;
  listeners.forEach(fn => fn());
}
export async function restoreTheme() {
  try { const stored = await AsyncStorage.getItem('gospelai.appearance'); if (stored === 'light' || stored === 'dark') update(stored); } catch { /* Keep usable light mode when device storage is unavailable. */ }
}
export function setTheme(next: ThemeMode) {
  update(next);
  void AsyncStorage.setItem('gospelai.appearance', next).catch(() => {});
}
export function useTheme() {
  useSyncExternalStore(subscribe, getThemeRevision, getThemeRevision);
  return { mode, colors: getPalette(), toggleTheme: () => setTheme(mode === 'light' ? 'dark' : 'light') };
}

// Compatibility for existing screens: only colours change, not reader behaviour.
// Resolve styles on access, so switching appearance never remounts a conversation.
const roles: Record<string, keyof typeof palettes.light> = {};
function register(role: keyof typeof palettes.light, values: string[]) { values.forEach(value => { roles[value.toLowerCase()] = role; }); }
register('background', ['#0A1013', '#0D171B', '#0B1719', '#102124', '#0C191C', '#101F22', '#101820']);
register('surface', ['#111B20', '#152629', '#18262C', '#1A3033', '#1C3038', '#17262b']);
register('tint', ['#10252C', '#16333D', '#173638', '#211F19', '#24464a']);
register('border', ['#293B43', '#26363B', '#426571', '#294447', '#3A6263', '#2D464B', '#5B523D', '#2b4147']);
register('text', ['#F1F5F4', '#F0F5F1', '#E4EFED', '#E6F1EF', '#f1f5f1']);
register('muted', ['#B8C9CC', '#8AA2A9', '#A8B9B8', '#7E9695', '#9BB0B4', '#9db1b5']);
register('accent', ['#4C9AAA', '#8FD7E5', '#B5EAF0', '#72BED0', '#C5D9D2', '#559BB0', '#A5C9D6', '#72B8AA', '#BDA779', '#D5C59F', '#276273', '#A5E3DA', '#AAE5DE', '#a9e3df']);
register('background', ['#07171A', '#10282A']);
Object.entries(palettes.light).forEach(([role, value]) => { roles[value] = role as keyof typeof palettes.light; });
export function themeColor(value: string) {
  if (typeof value !== 'string') return value;
  const role = roles[value.toLowerCase()];
  return role ? getPalette()[role] : value;
}
export function themedPalette<T extends Record<string, string>>(source: T): T {
  return new Proxy(source, { get(target, key: string) { return themeColor(target[key]); } });
}
function styleColor(value: string, property: string) {
  if (roles[value.toLowerCase()]) return themeColor(value);
  if (!/^#[a-f\d]{6}$/i.test(value)) return value;
  const rgb = [1, 3, 5].map(index => parseInt(value.slice(index, index + 2), 16));
  // Legacy reader and modal neutrals used several local grey/warm-grey ramps.
  // Retain warning/highlight colours, but bring these neutrals onto the palette.
  if (Math.max(...rgb) - Math.min(...rgb) > 48) return value;
  const brightness = rgb.reduce((sum, n) => sum + n, 0) / 3;
  const palette = getPalette();
  if (/border/i.test(property)) return palette.border;
  if (property === 'color') return brightness > 215 ? palette.text : palette.muted;
  if (property === 'backgroundColor' && brightness < 95) return palette.surface;
  return value;
}
type Style = ViewStyle | TextStyle | ImageStyle;
export function themedStyles<T extends Record<string, Style>>(source: T): T {
  let cachedRevision = -1;
  let cached: T;
  return new Proxy(source, {
    get(_target, key: string) {
      if (cachedRevision !== revision) {
        const mapped = Object.fromEntries(Object.entries(source).map(([name, style]) => [
          name, Object.fromEntries(Object.entries(style).map(([property, value]) => [
            property, typeof value === 'string' && /color$/i.test(property) ? styleColor(value, property) : value,
          ])),
        ])) as T;
        cached = StyleSheet.create(mapped);
        cachedRevision = revision;
      }
      return cached[key];
    },
  });
}
