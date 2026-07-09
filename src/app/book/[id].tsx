import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';

import { Colors, Fonts, Spacing } from '@/constants/theme';
import { getBookThumb, getBookUrl } from '@/lib/api';
import {
  IMAGE_KB_ESTIMATE,
  downloadBook,
  fetchBookOfflineFirst,
  removeDownload,
  type DownloadProgress,
} from '@/lib/downloads';
import { getRecent } from '@/lib/storage';

export default function BookScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const queryClient = useQueryClient();
  const [resumePage, setResumePage] = useState<number | null>(null);
  const [progress, setProgress] = useState<DownloadProgress | null>(null);

  const query = useQuery({
    queryKey: ['book-offline', id],
    queryFn: () => fetchBookOfflineFirst(id),
    enabled: !!id,
  });

  useEffect(() => {
    if (id) getRecent(id).then(r => setResumePage(r ? r.pageIndex : null));
  }, [id]);

  const book = query.data?.book;
  const download = query.data?.download;

  if (query.isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (!book && !download) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.textSecondary, fontFamily: Fonts.body }}>
          Couldn’t load this book — you may be offline.
        </Text>
      </View>
    );
  }

  const title = book?.display_title || book?.title || download?.title || '';
  const author = book?.author || download?.author;
  const thumb = book ? getBookThumb(book) : undefined;
  const pagesCount = book?.pages_count ?? download?.pagesCount ?? 0;
  const readable = pagesCount > 0 && ((book?.pages?.length ?? 0) > 0 || !!download);
  const showFirstTranslation =
    book?.is_first_translation && (book.pages_translated ?? 0) > 0;
  const summary = book?.reading_summary || book?.summary || book?.description;
  const credit =
    book?.image_source?.contributing_library || book?.image_source?.provider_name;

  const startDownload = (mode: 'text' | 'full') => {
    if (!book) return;
    setProgress({ phase: 'text', done: 0, total: 1 });
    downloadBook(book, mode, setProgress)
      .then(entry => {
        setProgress(null);
        queryClient.invalidateQueries({ queryKey: ['book-offline', id] });
        if (entry.truncated) {
          Alert.alert(
            'Partially downloaded',
            `The free daily limit was reached — ${entry.textPages} of ${entry.pagesCount} pages of text are saved. Download again tomorrow to finish.`,
          );
        }
      })
      .catch(() => {
        setProgress(null);
        Alert.alert('Download failed', 'Check your connection and try again.');
      });
  };

  const askDownload = () => {
    const mb = Math.max(1, Math.round((pagesCount * IMAGE_KB_ESTIMATE) / 1024));
    Alert.alert('Download for offline reading', 'Choose what to keep on this device.', [
      { text: 'Translation only (~1 MB)', onPress: () => startDownload('text') },
      { text: `Full facsimile (~${mb} MB)`, onPress: () => startDownload('full') },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const confirmRemove = () => {
    Alert.alert('Remove download?', 'The book stays in the library — only the offline copy is deleted.', [
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () =>
          removeDownload(id).then(() =>
            queryClient.invalidateQueries({ queryKey: ['book-offline', id] }),
          ),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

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
          <Text style={[styles.title, { color: colors.text, fontFamily: Fonts.serif }]}>{title}</Text>
          {book?.display_title && book.display_title !== book.title && (
            <Text style={[styles.originalTitle, { color: colors.textSecondary, fontFamily: Fonts.body }]}>
              {book.title}
            </Text>
          )}
          {author ? (
            <Text style={[styles.author, { color: colors.text, fontFamily: Fonts.bodyMedium }]}>{author}</Text>
          ) : null}
          <Text style={[styles.meta, { color: colors.textSecondary, fontFamily: Fonts.body }]}>
            {[book?.language, book?.published, pagesCount ? `${pagesCount} pages` : null]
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
          onPress={() => router.push({ pathname: '/reader/[id]', params: { id } })}>
          <Text style={[styles.readLabel, { fontFamily: Fonts.bodyMedium }]}>
            {resumePage != null ? `Continue reading · page ${resumePage + 1}` : 'Read'}
          </Text>
        </Pressable>
      )}

      {progress ? (
        <View style={[styles.progressBox, { borderColor: colors.border }]}>
          <Text style={[styles.progressLabel, { color: colors.text, fontFamily: Fonts.body }]}>
            {progress.phase === 'text'
              ? `Downloading text… ${progress.done}/${progress.total} pages`
              : progress.phase === 'images'
                ? `Downloading pages… ${progress.done}/${progress.total}`
                : 'Finishing…'}
          </Text>
          <View style={[styles.progressTrack, { backgroundColor: colors.backgroundSelected }]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: colors.accent,
                  width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%`,
                },
              ]}
            />
          </View>
        </View>
      ) : download ? (
        <View style={[styles.downloadedRow, { borderColor: colors.border }]}>
          <Text style={[styles.downloadedText, { color: colors.textSecondary, fontFamily: Fonts.body }]}>
            Available offline · {download.mode === 'full' ? 'facsimile + text' : 'translation'} ·{' '}
            {(download.sizeBytes / (1024 * 1024)).toFixed(1)} MB
            {download.truncated ? ' · partial' : ''}
          </Text>
          <Pressable onPress={confirmRemove} hitSlop={8}>
            <Text style={[styles.removeLink, { color: colors.accentRust, fontFamily: Fonts.body }]}>Remove</Text>
          </Pressable>
        </View>
      ) : book && readable ? (
        <Pressable
          style={[styles.downloadButton, { borderColor: colors.accent }]}
          onPress={askDownload}>
          <Text style={[styles.downloadLabel, { color: colors.accent, fontFamily: Fonts.bodyMedium }]}>
            Download for offline
          </Text>
        </Pressable>
      ) : null}

      {summary ? (
        <>
          <Text style={[styles.section, { color: colors.text, fontFamily: Fonts.serif }]}>About</Text>
          <Text style={[styles.body, { color: colors.text, fontFamily: Fonts.body }]}>{summary}</Text>
        </>
      ) : null}

      {book && (book.pages_translated ?? 0) > 0 && (
        <Text style={[styles.statLine, { color: colors.textSecondary, fontFamily: Fonts.body }]}>
          {book.pages_translated} of {book.pages_count} pages translated to English
        </Text>
      )}

      {credit ? (
        <Text style={[styles.credit, { color: colors.textSecondary, fontFamily: Fonts.body }]}>
          From {credit}
        </Text>
      ) : null}

      {book && (
        <Pressable onPress={() => WebBrowser.openBrowserAsync(getBookUrl(book))}>
          <Text style={[styles.webLink, { color: colors.accent, fontFamily: Fonts.body }]}>
            View on sourcelibrary.org
          </Text>
        </Pressable>
      )}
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
  title: { fontSize: 24, lineHeight: 28 },
  originalTitle: { fontSize: 14, marginTop: 4, fontStyle: 'italic' },
  author: { fontSize: 16, marginTop: 6 },
  meta: { fontSize: 14, marginTop: 4 },
  ftBadge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, marginTop: 8 },
  ftText: { fontSize: 12, fontWeight: '600' },
  readButton: {
    marginTop: Spacing.four,
    paddingVertical: 14,
    alignItems: 'center',
  },
  readLabel: { color: '#fdfcf9', fontSize: 17 },
  downloadButton: {
    marginTop: Spacing.two,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
  },
  downloadLabel: { fontSize: 15 },
  progressBox: {
    marginTop: Spacing.two,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  progressLabel: { fontSize: 14 },
  progressTrack: { height: 6, overflow: 'hidden' },
  progressFill: { height: 6 },
  downloadedRow: {
    marginTop: Spacing.two,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.three,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
  downloadedText: { fontSize: 13, flex: 1 },
  removeLink: { fontSize: 14 },
  section: { fontSize: 22, marginTop: Spacing.five, marginBottom: Spacing.two },
  body: { fontSize: 16, lineHeight: 25 },
  statLine: { fontSize: 14, marginTop: Spacing.four },
  credit: { fontSize: 14, marginTop: Spacing.two },
  webLink: { fontSize: 15, marginTop: Spacing.four },
});
