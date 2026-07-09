import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ZoomableImage } from '@/components/zoomable-image';
import { Colors, Fonts, Spacing } from '@/constants/theme';
import {
  fetchBook,
  fetchPageText,
  getBookThumb,
  getPageImage,
  type BookPage,
} from '@/lib/api';
import { getRecent, saveRecent } from '@/lib/storage';

/**
 * The facsimile reader: horizontal pager of page scans with pinch-zoom.
 * Tapping a page toggles the chrome; the Text button opens the
 * wrapper-stripped translation/OCR for the current page.
 */
export default function ReaderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const [index, setIndex] = useState(0);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [textVisible, setTextVisible] = useState(false);
  const [initialIndex, setInitialIndex] = useState<number | null>(null);
  const listRef = useRef<FlatList>(null);

  const bookQuery = useQuery({
    queryKey: ['book', id],
    queryFn: () => fetchBook(id),
    enabled: !!id,
  });
  const book = bookQuery.data;
  // Pages with negative page_number are deliberately soft-hidden — skip them.
  const pages = (book?.pages ?? []).filter(p => p.page_number > 0 && getPageImage(p));

  // Resume from the saved position once, before first render of the list.
  useEffect(() => {
    if (!id) return;
    getRecent(id).then(r => setInitialIndex(r ? r.pageIndex : 0));
  }, [id]);

  // Persist position (debounced by page settle).
  useEffect(() => {
    if (!book || pages.length === 0) return;
    saveRecent({
      id: book.id,
      title: book.display_title || book.title,
      author: book.author,
      thumb: getBookThumb(book),
      pageIndex: index,
      pagesCount: pages.length,
      updatedAt: Date.now(),
    });
  }, [book, index, pages.length]);

  const currentPage: BookPage | undefined = pages[index];

  const textQuery = useQuery({
    queryKey: ['pageText', id, currentPage?.page_number],
    queryFn: () => fetchPageText(id, currentPage!.page_number),
    enabled: !!id && !!currentPage && textVisible,
    staleTime: Infinity,
  });

  const onMomentumEnd = useCallback(
    (offsetX: number) => {
      const i = Math.round(offsetX / width);
      if (i >= 0 && i < pages.length) setIndex(i);
    },
    [width, pages.length],
  );

  if (bookQuery.isLoading || initialIndex === null) {
    return (
      <View style={[styles.center, { backgroundColor: '#000' }]}>
        <ActivityIndicator color="#C9A45C" />
      </View>
    );
  }
  if (!book || pages.length === 0) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.textSecondary }}>No readable pages.</Text>
        <Pressable onPress={() => router.back()} style={{ marginTop: 16 }}>
          <Text style={{ color: colors.accent }}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const clampedInitial = Math.min(initialIndex, pages.length - 1);
  const pageText = textQuery.data;

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <FlatList
        ref={listRef}
        data={pages}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        initialScrollIndex={clampedInitial}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        keyExtractor={p => p.id}
        onMomentumScrollEnd={e => onMomentumEnd(e.nativeEvent.contentOffset.x)}
        windowSize={5}
        maxToRenderPerBatch={3}
        renderItem={({ item }) => (
          <View style={{ width, height }}>
            <ZoomableImage
              uri={getPageImage(item)!}
              onSingleTap={() => setChromeVisible(v => !v)}
            />
          </View>
        )}
      />

      {chromeVisible && (
        <View style={[styles.topBar, { paddingTop: insets.top + 4 }]}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Text style={styles.chromeAction}>Close</Text>
          </Pressable>
          <Text numberOfLines={1} style={[styles.chromeTitle, { fontFamily: Fonts?.serif }]}>
            {book.display_title || book.title}
          </Text>
          <View style={{ width: 44 }} />
        </View>
      )}

      {chromeVisible && (
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 8 }]}>
          <Text style={styles.pageIndicator}>
            {index + 1} / {pages.length}
          </Text>
          <Pressable
            onPress={() => setTextVisible(v => !v)}
            style={[styles.textButton, textVisible && styles.textButtonActive]}>
            <Text style={styles.chromeAction}>{textVisible ? 'Hide text' : 'Text'}</Text>
          </Pressable>
        </View>
      )}

      {textVisible && (
        <View
          style={[
            styles.textPanel,
            {
              backgroundColor: colors.background,
              maxHeight: height * 0.45,
              paddingBottom: insets.bottom + 8,
            },
          ]}>
          <ScrollView contentContainerStyle={{ padding: Spacing.three }}>
            {textQuery.isLoading ? (
              <ActivityIndicator color={colors.accent} />
            ) : pageText?.translation ? (
              <>
                <Text style={[styles.textLabel, { color: colors.textSecondary }]}>Translation</Text>
                <Text style={[styles.textBody, { color: colors.text }]}>{pageText.translation}</Text>
              </>
            ) : pageText?.ocr ? (
              <>
                <Text style={[styles.textLabel, { color: colors.textSecondary }]}>Original text</Text>
                <Text style={[styles.textBody, { color: colors.text }]}>{pageText.ocr}</Text>
              </>
            ) : (
              <Text style={{ color: colors.textSecondary }}>
                No text yet for this page.
              </Text>
            )}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingBottom: 10,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  chromeTitle: { color: '#EDE7DB', fontSize: 15, flex: 1, textAlign: 'center', marginHorizontal: 8 },
  chromeAction: { color: '#EDE7DB', fontSize: 15 },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
    paddingTop: 10,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  pageIndicator: { color: '#EDE7DB', fontSize: 14 },
  textButton: { paddingHorizontal: 12, paddingVertical: 6 },
  textButtonActive: { backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 6 },
  textPanel: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  textLabel: { fontSize: 12, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 },
  textBody: { fontSize: 15, lineHeight: 23 },
});
