import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCard } from '@/components/book-card';
import { BottomTabInset, Colors, Fonts, Spacing } from '@/constants/theme';
import { fetchCollections, fetchLibrary } from '@/lib/api';
import { getDownloads, getLocalCoverUri, type DownloadedBook } from '@/lib/downloads';
import { getRecents, type RecentBook } from '@/lib/storage';

export default function HomeScreen() {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const insets = useSafeAreaInsets();
  const [recents, setRecents] = useState<RecentBook[]>([]);
  const [downloads, setDownloads] = useState<DownloadedBook[]>([]);

  useFocusEffect(
    useCallback(() => {
      getRecents().then(setRecents);
      getDownloads().then(setDownloads);
    }, []),
  );

  const collectionsQuery = useQuery({
    queryKey: ['collections'],
    queryFn: fetchCollections,
  });
  const featuredQuery = useQuery({
    queryKey: ['library', 'featured'],
    queryFn: () => fetchLibrary({ limit: 12 }),
  });

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{
        paddingTop: insets.top + Spacing.four,
        paddingBottom: BottomTabInset + Spacing.five,
      }}>
      <Text style={[styles.wordmark, { color: colors.text, fontFamily: Fonts?.serif }]}>
        Source Library
      </Text>
      <Text style={[styles.tagline, { color: colors.textSecondary }]}>
        Historical primary sources, readable and citable
      </Text>

      {downloads.length > 0 && (
        <>
          <SectionTitle color={colors.text}>On this device</SectionTitle>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
            {downloads.map(d => (
              <Pressable
                key={d.id}
                style={styles.recentCard}
                onPress={() => router.push({ pathname: '/book/[id]', params: { id: d.id } })}>
                <View style={[styles.recentCover, { borderColor: colors.border, backgroundColor: colors.backgroundElement }]}>
                  <Image source={{ uri: getLocalCoverUri(d.id) }} style={{ flex: 1 }} contentFit="cover" />
                </View>
                <Text numberOfLines={2} style={[styles.recentTitle, { color: colors.text, fontFamily: Fonts.serif }]}>
                  {d.title}
                </Text>
                <Text style={[styles.recentMeta, { color: colors.textSecondary, fontFamily: Fonts.body }]}>
                  {d.mode === 'full' ? 'Facsimile + text' : 'Translation'}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </>
      )}

      {recents.length > 0 && (
        <>
          <SectionTitle color={colors.text}>Continue reading</SectionTitle>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
            {recents.map(r => (
              <Pressable
                key={r.id}
                style={styles.recentCard}
                onPress={() => router.push({ pathname: '/reader/[id]', params: { id: r.id } })}>
                <View style={[styles.recentCover, { borderColor: colors.border, backgroundColor: colors.backgroundElement }]}>
                  {r.thumb && <Image source={{ uri: r.thumb }} style={{ flex: 1 }} contentFit="cover" />}
                </View>
                <Text numberOfLines={2} style={[styles.recentTitle, { color: colors.text, fontFamily: Fonts?.serif }]}>
                  {r.title}
                </Text>
                <Text style={[styles.recentMeta, { color: colors.textSecondary }]}>
                  Page {r.pageIndex + 1} of {r.pagesCount}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </>
      )}

      <SectionTitle color={colors.text}>Collections</SectionTitle>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.rail}>
        {(collectionsQuery.data?.collections ?? []).slice(0, 12).map(c => {
          const img =
            c.featured_images?.[0]?.thumbnail_url ||
            c.featured_images?.[0]?.extracted_url ||
            c.featured_images?.[0]?.image_url;
          return (
            <Pressable
              key={c.slug}
              style={styles.collectionCard}
              onPress={() =>
                router.push({
                  pathname: '/(tabs)/library',
                  params: { collection: c.slug, collectionTitle: c.title },
                })
              }>
              <View style={[styles.collectionImage, { borderColor: colors.border, backgroundColor: colors.backgroundElement }]}>
                {img && <Image source={{ uri: img }} style={{ flex: 1 }} contentFit="cover" transition={150} />}
              </View>
              <Text numberOfLines={2} style={[styles.collectionTitle, { color: colors.text, fontFamily: Fonts?.serif }]}>
                {c.title}
              </Text>
              {typeof c.book_count === 'number' && (
                <Text style={[styles.recentMeta, { color: colors.textSecondary }]}>
                  {c.book_count} works
                </Text>
              )}
            </Pressable>
          );
        })}
      </ScrollView>

      <SectionTitle color={colors.text}>From the library</SectionTitle>
      <View style={styles.grid}>
        {(featuredQuery.data?.books ?? []).map(b => (
          <BookCard key={b.id} book={b} width={CARD_WIDTH} />
        ))}
      </View>
    </ScrollView>
  );
}

const CARD_WIDTH = 110;

function SectionTitle({ children, color }: { children: string; color: string }) {
  return (
    <Text style={[styles.section, { color, fontFamily: Fonts?.serif }]}>{children}</Text>
  );
}

const styles = StyleSheet.create({
  wordmark: { fontSize: 30, paddingHorizontal: Spacing.three },
  tagline: { fontSize: 13, paddingHorizontal: Spacing.three, marginTop: 2 },
  section: {
    fontSize: 20,
    paddingHorizontal: Spacing.three,
    marginTop: Spacing.five,
    marginBottom: Spacing.three,
  },
  rail: { paddingHorizontal: Spacing.three, gap: Spacing.three },
  recentCard: { width: 110 },
  recentCover: {
    aspectRatio: 3 / 4,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  recentTitle: { marginTop: 6, fontSize: 13, lineHeight: 17 },
  recentMeta: { marginTop: 2, fontSize: 11 },
  collectionCard: { width: 150 },
  collectionImage: {
    aspectRatio: 4 / 3,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  collectionTitle: { marginTop: 6, fontSize: 14, lineHeight: 18 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
  },
});
