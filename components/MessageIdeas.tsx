import { Pressable, Text, View } from 'react-native';
import Colors from '@/constants/Colors';
import { themedStyles, useTheme } from '@/utils/theme';

type Idea = { title: string; text: string };
type Props = { onSelectCard: (message: string) => void; ideas: Idea[]; loading: boolean };

export default function MessageIdeas({ onSelectCard, ideas, loading }: Props) {
  useTheme();
  if (loading) {
    return (
      <View style={styles.list}>
        {[280, 310, 220].map(width => <View key={width} style={[styles.pill, styles.skeleton, { width }]} />)}
      </View>
    );
  }
  return (
    <View style={styles.list}>
      {ideas.slice(0, 3).map((idea, index) => {
        const message = `${idea.title} ${idea.text}`.trim();
        // A lowercase start means the text only finishes the title's sentence.
        const label = !idea.text || /^[a-z]/.test(idea.text) ? message : idea.text;
        return (
          <Pressable key={index} accessibilityRole="button" onPress={() => onSelectCard(message)}
            style={({ pressed }) => [styles.pill, pressed && styles.pressed]}>
            <Text style={styles.text}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = themedStyles({
  list: { alignItems: 'center', gap: 12 },
  pill: { maxWidth: '100%', minHeight: 50, justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 25, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  text: { color: Colors.text, fontSize: 15, textAlign: 'center' },
  pressed: { opacity: 0.7 },
  skeleton: { maxWidth: '100%', opacity: 0.5 },
});
