import { themedStyles, useTheme } from '@/utils/theme';
import Colors from '@/constants/Colors';
import UserAvatar from '@/components/UserAvatar';
import { saveStudyNote } from '@/utils/studyNotes';
import { Message, Role } from '@/utils/Interfaces';
import { useAuth, useUser } from '@clerk/clerk-expo';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import React from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  Text,
  View,
  Linking,
  Platform,
} from 'react-native';

function VerseLinkedText({ text, isUserMessage }: { text: string; isUserMessage: boolean }) {
  const router = useRouter();
  const parts: React.ReactNode[] = [];

  const re =
    /(https:\/\/[^\s<>()]+)|\[\[([^\]]+)\]\]|([1-3]?\s?[A-Z][a-z]+(?:\s[A-Z][a-z]+)*\s\d+:\d+(?:-\d+)?)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const start = m.index;
    const end = re.lastIndex;

    if (start > last) {
      parts.push(
        <Text key={`t-${last}`} style={styles.textSegment}>
          {text.slice(last, start)}
        </Text>,
      );
    }

    if (m[1]) {
      const url = m[1].replace(/[.,;:]+$/, '');
      const trailing = m[1].slice(url.length);
      if (isUserMessage) {
        parts.push(
          <Pressable key={`url-${start}`} accessibilityRole="link" accessibilityLabel={`Open source citation ${url}`}
            onPress={() => void Linking.openURL(url).catch(() => Alert.alert('Couldn’t open source', 'Check your internet connection and try again.'))}>
            <Text style={styles.verseRef}>{url}</Text>
          </Pressable>,
        );
      } else {
        parts.push(<Text key={`t-${start}`} style={styles.textSegment}>{url}</Text>);
      }
      if (trailing) parts.push(<Text key={`u-${end}`} style={styles.textSegment}>{trailing}</Text>);
      last = end;
      continue;
    }

    const ref = (m[2] || m[3] || '').trim();
    parts.push(
      <Pressable
        key={`v-${start}`}
        style={styles.versePressable}
        onPress={() =>
          router.navigate({
            pathname: '/(auth)/(drawer)/bible',
            params: { ref },
          })
        }
      >
        <Text style={styles.verseRef}>{ref}</Text>
      </Pressable>,
    );

    last = end;
  }

  if (last < text.length) {
    parts.push(
      <Text key={`t-${last}`} style={styles.textSegment}>
        {text.slice(last)}
      </Text>,
    );
  }

  return <View style={styles.inlineRow}>{parts}</View>;
}

const ChatMessage = ({
  content,
  role,
  imageUrl,
  prompt,
  loading,
}: Message & { loading?: boolean }) => {
  useTheme();
  const router = useRouter();
  const { isSignedIn, getToken } = useAuth();
  const { user } = useUser();
  const db = useSQLiteContext();
  const isBot = role === Role.Bot;
  const avatarProps = {
    isSignedIn,
    firstName: user?.firstName,
    lastName: user?.lastName,
    fallbackName: user?.username || user?.primaryEmailAddress?.emailAddress,
    size: 34,
    radius: 17,
    style: styles.avatar,
  };

  const handleCopy = async (text: string) => {
    await Clipboard.setStringAsync(text);
    Alert.alert('Copied', 'Text copied.');
  };

  const handleSaveNote = async (text: string) => {
    try {
      await saveStudyNote(db, !!isSignedIn, getToken, { content: text, source: 'chat', reference: 'AI Response' });
      Alert.alert('Saved', isSignedIn ? 'Note synced to your account.' : 'Note saved on this device.');
    } catch (error) {
      Alert.alert('Couldn’t save note', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const goToImageModal = () => {
    if (!imageUrl) return;
    const url = `/(auth)/(modal)/image/${encodeURIComponent(
      imageUrl,
    )}?prompt=${encodeURIComponent(prompt || '')}`;
    router.push(url as `/(${string})`);
  };

  const paragraphs =
    isBot
      ? content
          .split(/\n\s*\n/)
          .map((p) => p.trim())
          .filter(Boolean)
      : [content];

  if (loading) {
    return (
      <View style={[styles.loadingRow, Platform.OS === 'web' && styles.webBotRow]}>
        {isBot && (
          <View style={styles.botAvatarWrap}>
            <Image
              source={require('@/assets/images/logo-white.png')}
              style={styles.botLogo}
            />
          </View>
        )}
        <ActivityIndicator color={Colors.primary} size="small" />
      </View>
    );
  }

  if (imageUrl && content === '') {
    return (
      <View style={isBot ? [styles.rowBot, Platform.OS === 'web' && styles.webBotRow] : styles.rowUser}>
        {isBot && (
          <View style={styles.botAvatarWrap}>
            <Image
              source={require('@/assets/images/logo-white.png')}
              style={styles.botLogo}
            />
          </View>
        )}
        <Pressable onPress={goToImageModal}>
          <Image source={{ uri: imageUrl }} style={styles.previewImage} />
        </Pressable>
        {!isBot && <UserAvatar {...avatarProps} />}
      </View>
    );
  }

  return (
    <>
      {paragraphs.map((p, idx) => {
        if (isBot) {
          return (
            <View key={idx} style={[styles.rowBot, Platform.OS === 'web' && styles.webBotRow]}>
              <View style={styles.botAvatarWrap}>
                <Image
                  source={require('@/assets/images/logo-white.png')}
                  style={styles.botLogo}
                />
              </View>
              <Pressable
                style={[styles.bubble, styles.botBubble]}
                onLongPress={() => {
                  Alert.alert('Message options', undefined, [
                    { text: 'Copy text', onPress: () => handleCopy(p) },
                    { text: 'Save to notes', onPress: () => handleSaveNote(p) },
                    { text: 'Cancel', style: 'cancel' },
                  ]);
                }}
              >
                <VerseLinkedText text={p} isUserMessage={false} />
              </Pressable>
            </View>
          );
        }

        return (
          <View key={idx} style={styles.rowUser}>
            <Pressable
              style={[styles.bubble, styles.userBubble]}
              onLongPress={() => handleCopy(p)}
            >
              <VerseLinkedText text={p} isUserMessage />
            </Pressable>
            <UserAvatar {...avatarProps} />
          </View>
        );
      })}
    </>
  );
};

const styles = themedStyles({
  rowBot: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 14,
    marginVertical: 6,
  },
  webBotRow: {
    justifyContent: 'center',
  },
  rowUser: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
    paddingHorizontal: 14,
    marginVertical: 6,
  },

  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    marginVertical: 6,
    gap: 8,
  },

  botAvatarWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  botLogo: {
    width: 36,
    height: 36,
    resizeMode: 'contain',
  },

  avatar: {
    marginLeft: 8,
  },

  bubble: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 18,
    maxWidth: '80%',
  },
  botBubble: {
    backgroundColor: Colors.surfaceRaised,
    borderTopLeftRadius: 6,
  },
  userBubble: {
    backgroundColor: Colors.plum,
    borderTopRightRadius: 6,
  },

  text: {
    color: Colors.text,
    fontSize: 16,
    lineHeight: 22,
  },

  inlineRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  textSegment: {
    color: Colors.text,
    fontSize: 16,
    lineHeight: 22,
    textAlign: 'left',
  },

  versePressable: {
    backgroundColor: 'rgba(143,215,229,0.13)',
    borderWidth: 1,
    borderColor: '#754642',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginHorizontal: 4,
  },
  verseRef: {
    color: Colors.coralSoft,
    fontWeight: '700',
    textAlign: 'left',
  },

  previewImage: {
    width: 240,
    height: 240,
    borderRadius: 10,
  },
});

export default ChatMessage;
