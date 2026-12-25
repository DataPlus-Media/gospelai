import { themeColor } from '@/utils/theme';
const legacy = {
  background: '#0B1719',
  surface: '#152629',
  surfaceRaised: '#1A3033',
  surfaceDeep: '#102124',
  border: '#294447',
  borderStrong: '#3A6263',
  text: '#F0F5F1',
  textMuted: '#A8B9B8',
  textSubtle: '#7E9695',
  mint: '#A5E3DA',
  mintDeep: '#173638',
  mintInk: '#10282A',
  teal: '#22565A',
  errorSurface: '#2A2020',
  errorBorder: '#684744',
  errorText: '#E8C4BE',
} as const;

export default new Proxy(legacy, { get(target, key: keyof typeof legacy) { return themeColor(target[key]); } });
