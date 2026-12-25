import { useTheme } from '@/utils/theme';
export function useColorScheme() { return useTheme().mode; }
