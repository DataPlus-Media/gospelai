import Colors from '@/constants/Colors';
import { themedStyles, useTheme } from '@/utils/theme';
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { TextInput } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export type Props = {
  onShouldSend: (message: string) => Promise<boolean>;
  draft?: string;
  draftId?: string;
  disabled?: boolean;
};


const MessageInput = ({ onShouldSend, draft, draftId, disabled }: Props) => {
  const { colors } = useTheme();
  const [message, setMessage] = useState('');
  const [inputHeight, setInputHeight] = useState(44);
  useEffect(() => { setMessage(draft || ''); }, [draft, draftId]);
  const { bottom } = useSafeAreaInsets();

  const sending = useRef(false);
  const onSend = async () => {
    const text = message.replace(/\s*\n+\s*/g, ' ').trim();
    if (!text || disabled || sending.current) return;
    sending.current = true;
    try { if (await onShouldSend(text)) setMessage(''); }
    finally { sending.current = false; }
  };

  const canSend = !disabled && !!message.trim();

  return (
    <View style={[styles.dock, { paddingBottom: Math.min(bottom, 8) + 8 }]}>
      <View style={styles.pill}>
        <TextInput
          placeholder="Ask GospelAI"
          placeholderTextColor={Colors.textMuted}
          accessibilityLabel="Write a message"
          autoFocus={false}
          editable={!disabled}
          style={[styles.messageInput, { height: inputHeight }]}
          onContentSizeChange={event => setInputHeight(Math.min(120, Math.max(44, event.nativeEvent.contentSize.height)))}
          onChangeText={setMessage}
          value={message}
          multiline
        />
        <Pressable accessibilityRole="button" accessibilityLabel="Send message" accessibilityState={{ disabled: !canSend }} disabled={!canSend} onPress={onSend}
          style={[styles.send, { backgroundColor: colors.accent, opacity: canSend ? 1 : 0.35 }]}>
          <Ionicons name="arrow-up" size={24} color={colors.background} />
        </Pressable>
      </View>
    </View>
  );
};

const styles = themedStyles({
  dock: { width: '100%', maxWidth: 926, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 10 },
  pill: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 8, paddingLeft: 20, borderRadius: 32, borderWidth: 1, borderColor: Colors.border, backgroundColor: Colors.surface },
  messageInput: { flex: 1, maxHeight: 120, paddingHorizontal: 0, paddingVertical: 11, fontSize: 16, lineHeight: 22, color: Colors.text },
  send: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
});

export default MessageInput;
