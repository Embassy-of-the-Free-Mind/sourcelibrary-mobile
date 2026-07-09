import { useInfiniteQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCard } from '@/components/book-card';
import { BottomTabInset, Colors, Fonts, Spacing } from '@/constants/theme';
import { fetchLibrary, type LibraryBook } from '@/lib/api';

const PAGE_SIZE = 24;
const COLUMNS = 3;

export default function LibraryScreen() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ collection?: string; collectionTitle?: string }>();

  const [search, setSearch] = useState('');
  const [submitted, setSubmitted] = useState('');

  const cardWidth =
    (width - Spacing.three * 2 - Spacing.three * (COLUMNS - 1)) / COLUMNS;

  const query = useInfiniteQuery({
    queryKey: ['library', submitted, params.collection ?? ''],
    queryFn: ({ pageParam }) =>
      fetchLibrary({
        page: pageParam,
        limit: PAGE_SIZE,
        search: submitted || undefined,
        collection: params.collection || undefined,
      }),
    initialPageParam: 1,
    getNextPageParam: (last, all) =>
      all.length * PAGE_SIZE < last.total ? all.length + 1 : undefined,
  });

  const books = useMemo(
    () => (query.data?.pages ?? []).flatMap(p => p.books),
    [query.data],
  );
  const total = query.data?.pages[0]?.total;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <FlatList
        data={books}
        keyExtractor={(b: LibraryBook) => b.id}
        numColumns={COLUMNS}
        columnWrapperStyle={{ gap: Spacing.three, paddingHorizontal: Spacing.three }}
        contentContainerStyle={{
          paddingTop: insets.top + Spacing.three,
          paddingBottom: BottomTabInset + Spacing.five,
          gap: Spacing.four,
        }}
        ListHeaderComponent={
          <View style={{ paddingHorizontal: Spacing.three, marginBottom: Spacing.two }}>
            <Text style={[styles.heading, { color: colors.text, fontFamily: Fonts?.serif }]}>
              {params.collectionTitle || 'Library'}
            </Text>
            <TextInput
              value={search}
              onChangeText={setSearch}
              onSubmitEditing={() => setSubmitted(search.trim())}
              placeholder="Search titles, authors…"
              placeholderTextColor={colors.textSecondary}
              returnKeyType="search"
              clearButtonMode="while-editing"
              style={[
                styles.search,
                {
                  backgroundColor: colors.backgroundElement,
                  color: colors.text,
                  borderColor: colors.border,
                },
              ]}
            />
            {typeof total === 'number' && (
              <Text style={[styles.count, { color: colors.textSecondary }]}>
                {total.toLocaleString()} works
              </Text>
            )}
          </View>
        }
        renderItem={({ item }) => <BookCard book={item} width={cardWidth} />}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) query.fetchNextPage();
        }}
        onEndReachedThreshold={1.5}
        ListFooterComponent={
          query.isFetching ? (
            <ActivityIndicator style={{ marginVertical: Spacing.four }} color={colors.accent} />
          ) : null
        }
        ListEmptyComponent={
          !query.isFetching ? (
            <Text style={[styles.empty, { color: colors.textSecondary }]}>
              No books found{submitted ? ` for “${submitted}”` : ''}.
            </Text>
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 26, marginBottom: Spacing.three },
  search: {
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    borderRadius: 8,
  },
  count: { fontSize: 12, marginTop: 6 },
  empty: { textAlign: 'center', marginTop: Spacing.six, fontSize: 14 },
});
