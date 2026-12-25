import { useTheme } from '@/utils/theme';
import { Image, type ImageProps, type ImageStyle, type StyleProp } from 'react-native';

/** The GospelAI bookmark mark, in the variant that suits the current appearance. */
export default function BrandLogo({ style, ...props }: Omit<ImageProps, 'source' | 'style'> & { style?: StyleProp<ImageStyle> }) {
  const { mode } = useTheme();
  return (
    <Image
      {...props}
      resizeMode="contain"
      source={mode === 'dark'
        ? require('@/assets/images/logo-mark-dark.png')
        : require('@/assets/images/logo-mark-light.png')}
      style={style}
    />
  );
}
