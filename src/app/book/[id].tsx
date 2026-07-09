import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';

import { Colors, Fonts, Spacing } from '@/constants/theme';
import { fetchBook, getBookThumb, getBookUrl } from '@/lib/api';
import { getRecent } from '@/lib/storage';
import { useEffect, useState } from 'react';

export default function BookScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const [resumePage, setResumePage] = useState<number | null>(null);

  const query = useQuery({
    queryKey: ['book', id],
    queryFn: () => fetchBook(id),
    enabled: !!id,
  });

  useEffect(() => {
    if (id) getRecent(id).then(r => setResumePage(r ? r.pageIndex : null));
  }, [id]);

  const book = query.data;

  if (query.isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (!book) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.textSecondary }}>Couldn’t load this book.</Text>
      </View>
    );
  }

  const thumb = getBookThumb(book);
  const readable = (book.pages_count ?? 0) > 0 && (book.pages?.length ?? 0) > 0;
  const showFirstTranslation =
    book.is_first_translation && (book.pages_translated ?? 0) > 0;
  const summary = book.reading_summary || book.summary || book.description;
  const credit = book.image_source?.contributing_library || book.image_source?.provider_name;

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: Spacing.three, paddingBottom: Spacing.six }}>
      <Stack.Screen options={{ title: '' }} />
      <View style={styles.header}>
        <View style={[styles.cover, { borderColor: colors.border, backgroundColor: colors.backgroundElement }]}>
          {thumb && <Image source={{ uri: thumb }} style={{ flex: 1 }} contentFit="cover" transition={150} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: colors.text, fontFamily: Fonts?.serif }]}>
            {book.display_title || book.title}
          </Text>
          {book.display_title && book.display_title !== book.title && (
            <Text style={[styles.originalTitle, { color: colors.textSecondary }]}>{book.title}</Text>
          )}
          {book.author ? (
            <Text style={[styles.author, { color: colors.text }]}>{book.author}</Text>
          ) : null}
          <Text style={[styles.meta, { color: colors.textSecondary }]}>
            {[book.language, book.published, book.pages_count ? `${book.pages_count} pages` : null]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          {showFirstTranslation && (
            <View style={[styles.ftBadge, { backgroundColor: colors.backgroundSelected }]}>
              <Text style={[styles.ftText, { color: colors.accent }]}>First Translation</Text>
            </View>
          )}
        </View>
      </View>

      {readable && (
        <Pressable
          style={[styles.readButton, { backgroundColor: colors.accent }]}
          onPress={() =>
            router.push({
              pathname: '/reader/[id]',
              params: { id: book.id },
            })
          }>
          <Text style={styles.readLabel}>
            {resumePage != null ? `Continue reading · page ${resumePage + 1}` : 'Read'}
          </Text>
        </Pressable>
      )}

      {summary ? (
        <>
          <Text style={[styles.section, { color: colors.text, fontFamily: Fonts?.serif }]}>About</Text>
          <Text style={[styles.body, { color: colors.text }]}>{summary}</Text>
        </>
      ) : null}

      {(book.pages_translated ?? 0) > 0 && (
        <Text style={[styles.statLine, { color: colors.textSecondary }]}>
          {book.pages_translated} of {book.pages_count} pages translated to English
        </Text>
      )}

      {credit ? (
        <Text style={[styles.credit, { color: colors.textSecondary }]}>From {credit}</Text>
      ) : null}

      <Pressable onPress={() => WebBrowser.openBrowserAsync(getBookUrl(book))}>
        <Text style={[styles.webLink, { color: colors.accent }]}>View on sourcelibrary.org</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', gap: Spacing.three },
  cover: {
    width: 120,
    aspectRatio: 3 / 4,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  title: { fontSize: 21, lineHeight: 27 },
  originalTitle: { fontSize: 13, marginTop: 4, fontStyle: 'italic' },
  author: { fontSize: 15, marginTop: 6 },
  meta: { fontSize: 13, marginTop: 4 },
  ftBadge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, marginTop: 8 },
  ftText: { fontSize: 12, fontWeight: '600' },
  readButton: {
    marginTop: Spacing.four,
    paddingVertical: 14,
    alignItems: 'center',
    borderRadius: 8,
  },
  readLabel: { color: '#FFF8E7', fontSize: 16, fontWeight: '600' },
  section: { fontSize: 20, marginTop: Spacing.five, marginBottom: Spacing.two },
  body: { fontSize: 15, lineHeight: 23 },
  statLine: { fontSize: 13, marginTop: Spacing.four },
  credit: { fontSize: 13, marginTop: Spacing.two },
  webLink: { fontSize: 14, marginTop: Spacing.four },
});
