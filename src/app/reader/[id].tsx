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
import { Colors, Fonts, MaxContentWidth, Spacing } from '@/constants/theme';
import { fetchPageText, getBookThumb, getPageImage } from '@/lib/api';
import {
  fetchBookOfflineFirst,
  getLocalPageImageUri,
  type StoredPageText,
} from '@/lib/downloads';
import { getRecent, saveRecent } from '@/lib/storage';

interface ReaderPage {
  n: number; // page_number
  imageUri?: string; // remote or local file
  text?: StoredPageText; // present when the book text is downloaded
}

type ReaderMode = 'facsimile' | 'text';

/**
 * The reader. Two modes:
 *  - facsimile — horizontal pager of page scans, pinch-zoom, per-page text panel
 *  - text      — continuous scroll of the translation (site-like typography);
 *                available when the book's text is downloaded
 * Works fully offline for downloaded books.
 */
export default function ReaderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<ReaderMode | null>(null);
  const [chromeVisible, setChromeVisible] = useState(true);
  const [panelVisible, setPanelVisible] = useState(false);
  const [initialIndex, setInitialIndex] = useState<number | null>(null);
  const pagerRef = useRef<FlatList>(null);

  const query = useQuery({
    queryKey: ['book-offline', id],
    queryFn: () => fetchBookOfflineFirst(id),
    enabled: !!id,
  });
  const book = query.data?.book;
  const download = query.data?.download;
  const localText = query.data?.localText;

  // Build the unified page list from whatever we have.
  const textByN = new Map((localText ?? []).map(t => [t.n, t]));
  let pages: ReaderPage[] = [];
  if (book?.pages?.length) {
    pages = book.pages
      .filter(p => p.page_number > 0 && getPageImage(p))
      .map(p => ({
        n: p.page_number,
        imageUri:
          download?.mode === 'full'
            ? getLocalPageImageUri(id, p.page_number)
            : getPageImage(p),
        text: textByN.get(p.page_number),
      }));
  } else if (localText?.length) {
    // Fully offline: reconstruct from the stored text.
    pages = localText.map(t => ({
      n: t.n,
      imageUri: download?.mode === 'full' ? getLocalPageImageUri(id, t.n) : undefined,
      text: t,
    }));
  }
  const hasImages = pages.some(p => p.imageUri);
  const hasText = (localText?.length ?? 0) > 0;

  useEffect(() => {
    if (!id) return;
    getRecent(id).then(r => setInitialIndex(r ? r.pageIndex : 0));
  }, [id]);

  // Pick the initial mode once data is in.
  useEffect(() => {
    if (mode === null && (hasImages || hasText)) {
      setMode(hasImages ? 'facsimile' : 'text');
    }
  }, [mode, hasImages, hasText]);

  // Persist reading position.
  useEffect(() => {
    if (!pages.length || (!book && !download)) return;
    saveRecent({
      id,
      title: book?.display_title || book?.title || download?.title || '',
      author: book?.author || download?.author,
      thumb: book ? getBookThumb(book) : undefined,
      pageIndex: index,
      pagesCount: pages.length,
      updatedAt: Date.now(),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, pages.length]);

  const currentPage = pages[index];

  // Online per-page text (only when we don't have a local copy).
  const onlineTextQuery = useQuery({
    queryKey: ['pageText', id, currentPage?.n],
    queryFn: () => fetchPageText(id, currentPage!.n),
    enabled: !!id && !!currentPage && panelVisible && !currentPage.text,
    staleTime: Infinity,
  });

  const onMomentumEnd = useCallback(
    (offsetX: number) => {
      const i = Math.round(offsetX / width);
      if (i >= 0 && i < pages.length) setIndex(i);
    },
    [width, pages.length],
  );

  if (query.isLoading || initialIndex === null || mode === null) {
    if (!query.isLoading && !(hasImages || hasText)) {
      return (
        <View style={[styles.center, { backgroundColor: colors.background }]}>
          <Text style={{ color: colors.textSecondary, fontFamily: Fonts.body }}>
            No readable pages{book ? '' : ' — you may be offline'}.
          </Text>
          <Pressable onPress={() => router.back()} style={{ marginTop: 16 }}>
            <Text style={{ color: colors.accent, fontFamily: Fonts.body }}>Go back</Text>
          </Pressable>
        </View>
      );
    }
    return (
      <View style={[styles.center, { backgroundColor: '#1a1612' }]}>
        <ActivityIndicator color="#c9a86c" />
      </View>
    );
  }

  const clampedInitial = Math.min(initialIndex, Math.max(0, pages.length - 1));
  const title = book?.display_title || book?.title || download?.title || '';
  const panelText = currentPage?.text
    ? { translation: currentPage.text.t, ocr: currentPage.text.o }
    : onlineTextQuery.data
      ? { translation: onlineTextQuery.data.translation, ocr: onlineTextQuery.data.ocr }
      : null;

  const switchMode = (next: ReaderMode) => {
    setMode(next);
    setPanelVisible(false);
  };

  return (
    <View style={{ flex: 1, backgroundColor: mode === 'text' ? colors.background : '#000' }}>
      {mode === 'facsimile' ? (
        <FlatList
          ref={pagerRef}
          data={pages}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={clampedInitial}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          keyExtractor={p => String(p.n)}
          onMomentumScrollEnd={e => onMomentumEnd(e.nativeEvent.contentOffset.x)}
          windowSize={5}
          maxToRenderPerBatch={3}
          renderItem={({ item }) => (
            <View style={{ width, height }}>
              <ZoomableImage
                uri={item.imageUri!}
                onSingleTap={() => setChromeVisible(v => !v)}
              />
            </View>
          )}
        />
      ) : (
        <FlatList
          data={pages.filter(p => p.text?.t || p.text?.o)}
          keyExtractor={p => String(p.n)}
          initialScrollIndex={undefined}
          contentContainerStyle={{
            paddingTop: insets.top + 56,
            paddingBottom: insets.bottom + 72,
            paddingHorizontal: Spacing.four,
            maxWidth: MaxContentWidth,
            alignSelf: 'center',
            width: '100%',
          }}
          onViewableItemsChanged={undefined}
          renderItem={({ item }) => (
            <View style={{ marginBottom: Spacing.five }}>
              <View style={styles.pageRule}>
                <View style={[styles.rule, { backgroundColor: colors.border }]} />
                <Text style={[styles.pageNum, { color: colors.textSecondary, fontFamily: Fonts.body }]}>
                  {item.n}
                </Text>
                <View style={[styles.rule, { backgroundColor: colors.border }]} />
              </View>
              <Text style={[styles.textBody, { color: colors.text, fontFamily: Fonts.body }]}>
                {item.text?.t || item.text?.o}
              </Text>
            </View>
          )}
        />
      )}

      {(chromeVisible || mode === 'text') && (
        <View
          style={[
            styles.topBar,
            {
              paddingTop: insets.top + 4,
              backgroundColor: mode === 'text' ? colors.background : 'rgba(0,0,0,0.55)',
              borderBottomColor: mode === 'text' ? colors.border : 'transparent',
              borderBottomWidth: mode === 'text' ? StyleSheet.hairlineWidth : 0,
            },
          ]}>
          <Pressable onPress={() => router.back()} hitSlop={12}>
            <Text style={[styles.chromeAction, mode === 'text' && { color: colors.accent }]}>Close</Text>
          </Pressable>
          <Text
            numberOfLines={1}
            style={[
              styles.chromeTitle,
              { fontFamily: Fonts.serif },
              mode === 'text' && { color: colors.text },
            ]}>
            {title}
          </Text>
          {hasImages && hasText ? (
            <Pressable onPress={() => switchMode(mode === 'text' ? 'facsimile' : 'text')} hitSlop={12}>
              <Text style={[styles.chromeAction, mode === 'text' && { color: colors.accent }]}>
                {mode === 'text' ? 'Scans' : 'Aa'}
              </Text>
            </Pressable>
          ) : (
            <View style={{ width: 44 }} />
          )}
        </View>
      )}

      {mode === 'facsimile' && chromeVisible && (
        <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 8 }]}>
          <Text style={styles.pageIndicator}>
            {index + 1} / {pages.length}
          </Text>
          <Pressable
            onPress={() => setPanelVisible(v => !v)}
            style={[styles.textButton, panelVisible && styles.textButtonActive]}>
            <Text style={styles.chromeAction}>{panelVisible ? 'Hide text' : 'Text'}</Text>
          </Pressable>
        </View>
      )}

      {mode === 'facsimile' && panelVisible && (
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
            {!panelText && onlineTextQuery.isLoading ? (
              <ActivityIndicator color={colors.accent} />
            ) : panelText?.translation ? (
              <>
                <Text style={[styles.textLabel, { color: colors.textSecondary }]}>Translation</Text>
                <Text style={[styles.textBody, { color: colors.text, fontFamily: Fonts.body }]}>
                  {panelText.translation}
                </Text>
              </>
            ) : panelText?.ocr ? (
              <>
                <Text style={[styles.textLabel, { color: colors.textSecondary }]}>Original text</Text>
                <Text style={[styles.textBody, { color: colors.text, fontFamily: Fonts.body }]}>
                  {panelText.ocr}
                </Text>
              </>
            ) : (
              <Text style={{ color: colors.textSecondary, fontFamily: Fonts.body }}>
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
  },
  chromeTitle: { color: '#e9e1d0', fontSize: 17, flex: 1, textAlign: 'center', marginHorizontal: 8 },
  chromeAction: { color: '#e9e1d0', fontSize: 15 },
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
  pageIndicator: { color: '#e9e1d0', fontSize: 14 },
  textButton: { paddingHorizontal: 12, paddingVertical: 6 },
  textButtonActive: { backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 6 },
  textPanel: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  textLabel: { fontSize: 12, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 8 },
  textBody: { fontSize: 17, lineHeight: 27 },
  pageRule: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: Spacing.three },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  pageNum: { fontSize: 12 },
});
