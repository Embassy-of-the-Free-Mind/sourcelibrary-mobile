import { fetch as expoFetch } from 'expo/fetch';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomTabInset, Colors, Fonts, Spacing } from '@/constants/theme';
import { BASE_URL } from '@/lib/api';

interface Source {
  book_id: string;
  bookTitle: string;
  bookAuthor?: string;
  thumbnail?: string;
  snippet?: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sources?: Source[];
  status?: string;
}

/**
 * Ask the Librarian — streams from /api/embassy/chat (SSE over expo/fetch,
 * which supports response-body streaming; React Native's built-in fetch
 * does not). Anonymous access is server-gated (a few questions per hour).
 */
export default function LibrarianScreen() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const insets = useSafeAreaInsets();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const threadId = useRef<string | null>(null);
  const listRef = useRef<FlatList>(null);
  const counter = useRef(0);

  const send = useCallback(async () => {
    const message = input.trim();
    if (!message || busy) return;
    setInput('');
    setBusy(true);

    const history = messages.map(m => ({ role: m.role, content: m.content }));
    const userMsg: ChatMessage = { id: `u${counter.current++}`, role: 'user', content: message };
    const assistantId = `a${counter.current++}`;
    setMessages(prev => [
      ...prev,
      userMsg,
      { id: assistantId, role: 'assistant', content: '', status: 'Thinking…' },
    ]);

    const update = (patch: Partial<ChatMessage>, append?: string) =>
      setMessages(prev =>
        prev.map(m =>
          m.id === assistantId
            ? { ...m, ...patch, content: append != null ? m.content + append : (patch.content ?? m.content) }
            : m,
        ),
      );

    try {
      const res = await expoFetch(`${BASE_URL}/api/embassy/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Client': 'SourceLibraryApp/0.1' },
        body: JSON.stringify({ message, history, threadId: threadId.current, stream: true }),
      });
      if (!res.ok || !res.body) {
        throw new Error(`HTTP ${res.status}`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalText = '';
      const fixes: { from: string; to: string }[] = [];

      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const frames = buffer.split('\n\n');
        buffer = frames.pop() ?? '';
        for (const frame of frames) {
          const line = frame.split('\n').find(l => l.startsWith('data: '));
          if (!line) continue;
          let event: any;
          try {
            event = JSON.parse(line.slice(6));
          } catch {
            continue;
          }
          switch (event.type) {
            case 'threadId':
              threadId.current = event.threadId;
              break;
            case 'thinking':
              update({ status: 'Searching the library…' });
              break;
            case 'tool_call':
              update({ status: event.query ? `Searching: ${event.query}` : 'Searching…' });
              break;
            case 'chunk':
              finalText += event.text ?? '';
              update({ status: undefined }, event.text ?? '');
              break;
            case 'sources':
              update({ sources: event.sources ?? [] });
              break;
            case 'citation_fixes':
              for (const f of event.fixes ?? []) fixes.push(f);
              break;
            case 'error':
              update({ status: undefined, content: event.message ?? 'Something went wrong.' });
              break;
          }
        }
      }

      // Apply server-side citation repairs to the final text, if any.
      if (fixes.length && finalText) {
        let repaired = finalText;
        for (const f of fixes) {
          if (f.from && f.to) repaired = repaired.split(f.from).join(f.to);
        }
        update({ content: repaired, status: undefined });
      } else {
        update({ status: undefined });
      }
    } catch {
      update({
        status: undefined,
        content: 'The Librarian seems to be away — please try again in a moment.',
      });
    } finally {
      setBusy(false);
    }
  }, [input, busy, messages]);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={m => m.id}
        contentContainerStyle={{
          paddingTop: insets.top + Spacing.three,
          paddingHorizontal: Spacing.three,
          paddingBottom: Spacing.three,
          gap: Spacing.three,
        }}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={
          <View style={{ marginTop: Spacing.six }}>
            <Text style={[styles.emptyTitle, { color: colors.text, fontFamily: Fonts?.serif }]}>
              Ask the Librarian
            </Text>
            <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
              Ask about alchemy, Hermetica, early modern science — the Librarian
              searches the library and answers from the sources themselves.
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <View
            style={[
              styles.bubble,
              item.role === 'user'
                ? [styles.userBubble, { backgroundColor: colors.backgroundSelected }]
                : { backgroundColor: 'transparent' },
            ]}>
            {item.status ? (
              <View style={styles.statusRow}>
                <ActivityIndicator size="small" color={colors.accent} />
                <Text style={[styles.statusText, { color: colors.textSecondary }]}>{item.status}</Text>
              </View>
            ) : null}
            {item.content ? (
              <Text style={[styles.messageText, { color: colors.text }]}>{item.content}</Text>
            ) : null}
            {item.sources && item.sources.length > 0 && (
              <View style={{ marginTop: Spacing.two, gap: Spacing.two }}>
                {item.sources.slice(0, 5).map((s: Source) => (
                  <Pressable
                    key={s.book_id}
                    style={[styles.sourceCard, { borderColor: colors.border, backgroundColor: colors.backgroundElement }]}
                    onPress={() => router.push({ pathname: '/book/[id]', params: { id: s.book_id } })}>
                    {s.thumbnail && (
                      <Image source={{ uri: s.thumbnail }} style={styles.sourceThumb} contentFit="cover" />
                    )}
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={[styles.sourceTitle, { color: colors.text, fontFamily: Fonts?.serif }]}>
                        {s.bookTitle}
                      </Text>
                      {s.bookAuthor ? (
                        <Text numberOfLines={1} style={[styles.sourceAuthor, { color: colors.textSecondary }]}>
                          {s.bookAuthor}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        )}
      />
      <View
        style={[
          styles.inputRow,
          {
            borderTopColor: colors.border,
            paddingBottom: BottomTabInset + Spacing.two,
            backgroundColor: colors.background,
          },
        ]}>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Ask the Librarian…"
          placeholderTextColor={colors.textSecondary}
          multiline
          style={[
            styles.input,
            { backgroundColor: colors.backgroundElement, color: colors.text, borderColor: colors.border },
          ]}
        />
        <Pressable
          onPress={send}
          disabled={busy || !input.trim()}
          style={[styles.sendButton, { backgroundColor: colors.accent, opacity: busy || !input.trim() ? 0.4 : 1 }]}>
          <Text style={styles.sendLabel}>{busy ? '…' : 'Ask'}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  emptyTitle: { fontSize: 26, textAlign: 'center' },
  emptyBody: { fontSize: 14, textAlign: 'center', marginTop: Spacing.two, lineHeight: 20, paddingHorizontal: Spacing.four },
  bubble: { maxWidth: '92%' },
  userBubble: { alignSelf: 'flex-end', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statusText: { fontSize: 13, fontStyle: 'italic' },
  messageText: { fontSize: 15, lineHeight: 22 },
  sourceCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 8,
  },
  sourceThumb: { width: 34, height: 46 },
  sourceTitle: { fontSize: 13 },
  sourceAuthor: { fontSize: 12, marginTop: 1 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  input: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    fontSize: 15,
    maxHeight: 120,
  },
  sendButton: {
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  sendLabel: { color: '#FFF8E7', fontWeight: '600', fontSize: 15 },
});
