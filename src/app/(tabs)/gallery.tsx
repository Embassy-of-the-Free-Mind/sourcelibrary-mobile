import { useInfiniteQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomTabInset, Colors, Fonts, Spacing } from '@/constants/theme';
import { fetchGallery, type GalleryItem } from '@/lib/api';

const PAGE_SIZE = 30;

export default function GalleryScreen() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const query = useInfiniteQuery({
    queryKey: ['gallery'],
    queryFn: ({ pageParam }) => fetchGallery({ page: pageParam, limit: PAGE_SIZE }),
    initialPageParam: 1,
    getNextPageParam: (last, all) =>
      last.items.length === PAGE_SIZE ? all.length + 1 : undefined,
  });

  const items = useMemo(
    () => (query.data?.pages ?? []).flatMap(p => p.items),
    [query.data],
  );

  // Two-column masonry: place each image in the currently-shorter column,
  // using the aspect ratio the API provides.
  const colWidth = (width - Spacing.three * 3) / 2;
  const columns = useMemo(() => {
    const cols: { items: GalleryItem[]; height: number }[] = [
      { items: [], height: 0 },
      { items: [], height: 0 },
    ];
    for (const item of items) {
      const target = cols[0].height <= cols[1].height ? cols[0] : cols[1];
      target.items.push(item);
      target.height += 1 / (item.aspect || 1);
    }
    return cols;
  }, [items]);

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{
        paddingTop: insets.top + Spacing.three,
        paddingBottom: BottomTabInset + Spacing.five,
        paddingHorizontal: Spacing.three,
      }}
      onScroll={e => {
        const { layoutMeasurement, contentOffset, contentSize } = e.nativeEvent;
        const nearBottom =
          layoutMeasurement.height + contentOffset.y > contentSize.height - 1200;
        if (nearBottom && query.hasNextPage && !query.isFetchingNextPage) {
          query.fetchNextPage();
        }
      }}
      scrollEventThrottle={200}>
      <Text style={[styles.heading, { color: colors.text, fontFamily: Fonts?.serif }]}>
        Gallery
      </Text>
      <View style={styles.masonry}>
        {columns.map((col, i) => (
          <View key={i} style={{ width: colWidth, gap: Spacing.three }}>
            {col.items.map(item => {
              const uri = item.thumbnailUrl || item.extractedUrl || item.imageUrl;
              if (!uri) return null;
              return (
                <Pressable
                  key={`${item.pageId}-${item.detectionIndex ?? 0}`}
                  onPress={() =>
                    router.push({
                      pathname: '/gallery-viewer',
                      params: {
                        url: item.extractedUrl || item.imageUrl || uri,
                        title: item.bookTitle ?? '',
                        author: item.author ?? '',
                        year: item.year ? String(item.year) : '',
                        description: item.museumDescription || item.description || '',
                        bookId: item.bookId,
                      },
                    })
                  }>
                  <View style={[styles.imageWrap, { borderColor: colors.border, backgroundColor: colors.backgroundElement }]}>
                    <Image
                      source={{ uri }}
                      style={{ width: '100%', aspectRatio: item.aspect || 1 }}
                      contentFit="cover"
                      transition={150}
                    />
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      {query.isFetching && (
        <ActivityIndicator style={{ marginVertical: Spacing.four }} color={colors.accent} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 26, marginBottom: Spacing.three },
  masonry: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  imageWrap: { borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
});
