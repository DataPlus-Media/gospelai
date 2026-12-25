import { useEffect, useState } from 'react';
import { Pressable, Text, View, type StyleProp, type TextStyle } from 'react-native';
import { getHighlights, HIGHLIGHT_COLORS, saveHighlight, type LocalHighlight } from '@/utils/highlights';
import { useTheme } from '@/utils/theme';

export default function HighlightText({ item, style }: { item: Omit<LocalHighlight, 'color'>; style?: StyleProp<TextStyle> }) {
  const { colors } = useTheme();
  const [color, setColor] = useState<LocalHighlight['color']>();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { let active = true; getHighlights().then(rows => { if (active) setColor(rows.find(row => row.id === item.id)?.color); }).catch(() => setError('Couldn’t load highlighting. Tap to retry.')); return () => { active = false; }; }, [item.id]);
  async function apply(next?: LocalHighlight['color']) {
    try { await saveHighlight({ ...item, color: next || 'Yellow' }, !next); setColor(next); setOpen(false); setError(''); }
    catch { setError('Couldn’t save highlight. Please try again.'); }
  }
  return <View style={{ flex: 1 }}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Highlight paragraph: ${item.text.slice(0, 65)}`} onPress={() => setOpen(!open)}>
      <Text style={[style, color && { backgroundColor: HIGHLIGHT_COLORS[color], color: '#213237' }]}>{item.text}</Text>
    </Pressable>
    {open && <View style={{ paddingVertical: 10, gap: 8 }}>
      <Text style={{ color: colors.muted }}>Highlight paragraph</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{(Object.keys(HIGHLIGHT_COLORS) as LocalHighlight['color'][]).map(name => <Pressable key={name} accessibilityRole="button" accessibilityLabel={name} onPress={() => void apply(name)} style={{ backgroundColor: HIGHLIGHT_COLORS[name], minHeight: 44, padding: 10, borderRadius: 12 }}><Text style={{ color: '#213237' }}>{name}</Text></Pressable>)}</View>
      <Pressable accessibilityRole="button" onPress={() => void apply()} style={{ paddingVertical: 10 }}><Text style={{ color: colors.accent }}>Remove highlight</Text></Pressable>
    </View>}
    {!!error && <Text accessibilityRole="alert" style={{ color: colors.text }}>{error}</Text>}
  </View>;
}
