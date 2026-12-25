// components/ChatPage.tsx
import ChatMessage from '@/components/ChatMessage';
import { themedStyles, useTheme } from '@/utils/theme';
import HeaderDropDown from '@/components/HeaderDropDown';
import MessageIdeas from '@/components/MessageIdeas';
import MessageInput from '@/components/MessageInput';

import { defaultStyles } from '@/constants/Styles';
import { addChat, addMessage, getMessages } from '@/utils/Database';
import { Message, Role } from '@/utils/Interfaces';

import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import Colors from '@/constants/Colors';
import Constants from 'expo-constants';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// ---- call your own backend (no client key) ----
const RAW_API_BASE =
  (Constants.expoConfig?.extra as any)?.API_BASE ||
  process.env.EXPO_PUBLIC_API_BASE ||
  'https://server-production-ef77.up.railway.app';
export const API_BASE = RAW_API_BASE.replace(/\/+$/, ''); // trim trailing slash

const APP_SECRET = 'your-mobile-app-secret';
type ChatTurn = { role: 'user' | 'assistant'; content: string };
type Idea = { title: string; text: string };

const FALLBACK_IDEAS: Idea[] = [
  { title: 'Explain the mustard seed', text: 'and why Jesus used it' },
  { title: 'Suggest Christian activities', text: 'to enjoy with friends this weekend' },
  { title: 'Share three Bible verses', text: 'for encouragement before a job interview' },
];

async function fetchIdeas(): Promise<Idea[]> {
  const res = await fetch(`${API_BASE}/api/ideas`, {
    headers: { 'x-app-secret': APP_SECRET },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  const ideas: Idea[] = (data.ideas ?? []).map((i: any) => ({
    title: String(i.title ?? ''),
    text: String(i.text ?? ''),
  }));
  if (ideas.length === 0) throw new Error('Empty ideas');
  return ideas;
}

async function askServerChat(message: string, history: ChatTurn[]) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
  const res = await fetch(`${API_BASE}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-app-secret': APP_SECRET },
    body: JSON.stringify({ message, history }),
    signal: controller.signal,
  });
  if (!res.ok) throw new Error((await res.text().catch(() => '')) || `HTTP ${res.status}`);
  const data = await res.json();
  const reply = String(data.reply ?? '').trim();
  if (!reply) throw new Error('Empty response');
  return reply;
  } finally { clearTimeout(timeout); }
}

const ChatPage = () => {
  useTheme();
  const db = useSQLiteContext();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id, draft, draftId, sourceDraft } = useLocalSearchParams<{ id: string; draft?: string; draftId?: string; sourceDraft?: string }>();

  const [messages, setMessages] = useState<Message[]>([]);
  const [pending, setPending] = useState(false);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [ideasLoading, setIdeasLoading] = useState(false);
  const [chatError, setChatError] = useState('');
  const [failedTurn, setFailedTurn] = useState<{ text: string; history: ChatTurn[]; chatId: number } | null>(null);
  const busy = useRef(false);

  const loadIdeas = useCallback(async () => {
    setIdeasLoading(true);
    try {
      const fetched = await fetchIdeas();
      setIdeas(fetched);
    } catch {
      setIdeas(FALLBACK_IDEAS);
    } finally {
      setIdeasLoading(false);
    }
  }, []);

  // keep a local chatId that is kept in sync with the route param
  const [chatId, _setChatId] = useState<string | undefined>(id);
  const chatIdRef = useRef<string | undefined>(chatId);
  const setChatId = (v: string | undefined) => {
    chatIdRef.current = v;
    _setChatId(v);
  };

  // 🔧 IMPORTANT: sync when the route `id` changes and load messages
  useEffect(() => {
    if (!db) return;
    let cancelled = false;
    setChatError('');
    setFailedTurn(null);
    if (id) {
      setChatId(id);
      getMessages(db, parseInt(id, 10)).then(rows => { if (!cancelled) setMessages(rows); })
        .catch(() => { if (!cancelled) setChatError('We couldn’t load this conversation. Close and reopen it to try again.'); });
    } else {
      setChatId(undefined);
      setMessages([]);
      loadIdeas();
    }
    return () => { cancelled = true; };
  }, [id, draftId, db, loadIdeas]);

  const requestReply = async (turn: { text: string; history: ChatTurn[]; chatId: number }) => {
    try {
      const reply = await askServerChat(turn.text, turn.history);
      await addMessage(db, turn.chatId, { content: reply, role: Role.Bot });
      setMessages(prev => [...prev.filter(m => !(m.role === Role.Bot && m.content === '')), { role: Role.Bot, content: reply }]);
      setFailedTurn(null);
      setChatError('');
    } catch {
      setMessages(prev => prev.filter(m => !(m.role === Role.Bot && m.content === '')));
      setFailedTurn(turn);
      setChatError('GospelAI couldn’t finish this reply. Check your connection and try again. Your message is saved on this device.');
    }
  };

  const getCompletion = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || busy.current || failedTurn) return false;
    busy.current = true;
    setPending(true);
    setChatError('');
    try {
    let currentId = chatIdRef.current ? Number(chatIdRef.current) : undefined;
    if (!chatIdRef.current) {
      // first message of a brand new chat
      const res = await addChat(db, sourceDraft === '1' ? trimmed.split('\n')[0].slice(0, 160) : trimmed);
      const newId = String(res.lastInsertRowId);
      setChatId(newId);
      currentId = Number(newId);
    }
      await addMessage(db, currentId!, { content: trimmed, role: Role.User });
      setMessages((prev) => [
        ...prev,
        { role: Role.User, content: trimmed },
        { role: Role.Bot, content: '' },
      ]);

    const history: ChatTurn[] = [
      ...messages.map(
        (m) =>
          ({
            role: m.role === Role.Bot ? 'assistant' : 'user',
            content: m.content,
          } as ChatTurn)
      ),
      { role: 'user', content: trimmed },
    ];

      await requestReply({ text: trimmed, history, chatId: currentId! });
      return true;
    } catch {
      setChatError('We couldn’t save your message on this device. Please try sending it again.');
      return false;
    } finally {
      busy.current = false;
      setPending(false);
    }
  };

  const handleNewChat = () => {
    loadIdeas();
    router.push('/(auth)/(drawer)/(chat)/new');
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : Platform.OS === 'android' ? 'height' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 82 : 0} style={[defaultStyles.pageContainer, Platform.OS === 'web' && styles.webScreen]}>
      <Stack.Screen
        options={{
          headerTitle: () => (
            <HeaderDropDown
              title="GospelAI"
              onPress={() => router.replace('/(auth)/(drawer)/today')}
            />
          ),
          headerStyle: { backgroundColor: Colors.header_bg },
          headerTintColor: Colors.header_txt,
          headerShadowVisible: false,
        }}
      />
      <View style={Platform.OS === 'web' ? styles.webNotice : undefined}>
        <Text style={Platform.OS === 'web' ? styles.webNoticeText : { width: '100%', maxWidth: 960, alignSelf: 'center', color: Colors.textMuted, backgroundColor: Colors.background, padding: 12, fontSize: 12 }}></Text>
      </View>
      {sourceDraft === '1' && (
        <View style={Platform.OS === 'web' ? [styles.webNotice, styles.webDraftNotice] : undefined}>
          <Text accessibilityRole="alert" style={Platform.OS === 'web' ? styles.webDraftNoticeText : { width: '100%', maxWidth: 960, alignSelf: 'center', color: Colors.coralSoft, backgroundColor: Colors.coralTint, padding: 12, fontSize: 12 }}>
            Review and edit this draft before sending. Sending shares its Scripture and source text with GospelAI’s AI service. The reply is AI-generated, not an original author quotation or a source-verified conclusion.
          </Text>
        </View>
      )}

      <View style={[styles.page, Platform.OS === 'web' && styles.webPage]}>
        {messages.length === 0 ? (
          <FlashList<{ key: string }>
            data={[{ key: 'empty-home' }]}
            renderItem={() => (
              <View style={[styles.emptyState, Platform.OS === 'web' && styles.webEmptyState]}>
                <View style={[styles.logoContainer, Platform.OS === 'web' && styles.webLogoContainer]}>
                  <Image
                    source={require('@/assets/images/logo-white.png')}
                    style={styles.image}
                  />
                </View>
                {Platform.OS === 'web' && (
                  <View style={styles.emptyCopy}>
                    <Text style={styles.emptyTitle}>What would you like to explore?</Text>
                    <Text style={styles.emptySubtitle}>Ask a question about Scripture, faith, or everyday life.</Text>
                  </View>
                )}
              </View>
            )}
            keyExtractor={(item) => item.key}
            {...({ estimatedItemSize: 300 } as any)}
            contentContainerStyle={Platform.OS === 'web'
              ? styles.webEmptyListContent
              : { width: '100%', maxWidth: 960, alignSelf: 'center', paddingTop: 30, paddingBottom: Math.max(260, insets.bottom + 180) }}
            keyboardDismissMode="on-drag"
          />
        ) : (
          <FlashList<Message>
            data={messages}
            maintainVisibleContentPosition={{ autoscrollToBottomThreshold: 0.2, startRenderingFromBottom: true, animateAutoScrollToBottom: false }}
            renderItem={({ item, index }: ListRenderItemInfo<Message>) => (
              <ChatMessage
                {...item}
                loading={
                  pending &&
                  index === messages.length - 1 &&
                  item.role === Role.Bot &&
                  item.content === ''
                }
              />
            )}
            keyExtractor={(_: Message, i: number) => String(i)}
            {...({ estimatedItemSize: 400 } as any)}
            contentContainerStyle={Platform.OS === 'web'
              ? styles.webMessageListContent
              : { width: '100%', maxWidth: 960, alignSelf: 'center', paddingTop: 24, paddingBottom: 24 }}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
          />
        )}
      </View>

      <View
        style={Platform.OS === 'web' ? styles.webKav : styles.kav}
      >
        {messages.length === 0 && !draft && (
          <MessageIdeas
            onSelectCard={(text) => { if (!pending && !failedTurn) void getCompletion(text); }}
            ideas={ideas}
            loading={ideasLoading}
          />
        )}
        {!!chatError && <View style={{ maxWidth: Platform.OS === 'web' ? 860 : 960, width: '100%', alignSelf: 'center', padding: 14, backgroundColor: Colors.coralTint }}>
          <Text accessibilityRole="alert" style={{ color: Colors.coralSoft, lineHeight: 20 }}>{chatError}</Text>
          {!!failedTurn && <View style={{ flexDirection: 'row', gap: 24 }}>
            <Pressable accessibilityRole="button" disabled={pending} style={{ paddingVertical: 12 }} onPress={async () => {
              if (!failedTurn || busy.current) return;
              busy.current = true; setPending(true); setChatError('');
              setMessages(prev => [...prev, { role: Role.Bot, content: '' }]);
              try { await requestReply(failedTurn); } finally { busy.current = false; setPending(false); }
            }}><Text style={{ color: Colors.coralSoft }}>{pending ? 'Trying again…' : 'Try again'}</Text></Pressable>
            <Pressable accessibilityRole="button" disabled={pending} style={{ minHeight: 44, justifyContent: 'center', paddingVertical: 12 }} onPress={() => { setFailedTurn(null); setChatError(''); }}><Text style={{ color: Colors.textMuted }}>Dismiss</Text></Pressable>
          </View>}
        </View>}
        <MessageInput onShouldSend={getCompletion} onNewChat={handleNewChat} draft={draft} draftId={draftId} disabled={pending || !!failedTurn} />
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = themedStyles({
  webScreen: {
    minHeight: 0,
    overflow: 'hidden',
  },

  // Chat background
  page: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  webPage: {
    minHeight: 0,
  },

  webNotice: {
    width: '100%',
    backgroundColor: Colors.background,
  },
  webNoticeText: {
    width: '100%',
    maxWidth: 860,
    alignSelf: 'center',
    color: Colors.textMuted,
    paddingHorizontal: 20,
    paddingVertical: 10,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
  },
  webDraftNotice: {
    backgroundColor: Colors.coralTint,
  },
  webDraftNoticeText: {
    width: '100%',
    maxWidth: 860,
    alignSelf: 'center',
    color: Colors.coralSoft,
    paddingHorizontal: 20,
    paddingVertical: 10,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
  },
  emptyState: {
    alignItems: 'center',
  },
  webEmptyState: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  webEmptyListContent: {
    width: '100%',
    maxWidth: 860,
    alignSelf: 'center',
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 18,
  },
  webMessageListContent: {
    width: '100%',
    maxWidth: 860,
    alignSelf: 'center',
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 24,
  },
  webLogoContainer: {
    marginTop: 0,
  },
  emptyCopy: {
    alignItems: 'center',
    maxWidth: 520,
    marginTop: 18,
  },
  emptyTitle: {
    color: Colors.text,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptySubtitle: {
    color: Colors.textMuted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
    textAlign: 'center',
  },

  // Centered logo when there are no messages
  logoContainer: {
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 80,
    width: 80,
    height: 80,
    borderRadius: 80,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 30,
    elevation: 8,
  },

  image: {
    width: 70,
    height: 70,
    resizeMode: 'cover',
  },

  // KeyboardAvoidingView wrapper at the bottom
  kav: {
    flexShrink: 0,
    width: '100%',
    // slight fade like .composer background
    backgroundColor: 'rgba(0, 0, 0, 0.0)',
  },
  webKav: {
    flexShrink: 0,
    width: '100%',
    zIndex: 1,
    backgroundColor: Colors.background,
  },
});

export default ChatPage;