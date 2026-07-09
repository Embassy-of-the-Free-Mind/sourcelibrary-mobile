import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';

import { Colors, Fonts } from '@/constants/theme';
import { getBookThumb, type LibraryBook } from '@/lib/api';

/** Cover card used in the Library grid and Home rails. */
export function BookCard({ book, width }: { book: LibraryBook; width: number }) {
  const scheme = useColorScheme();
  const colors = Colors[scheme === 'dark' ? 'dark' : 'light'];
  const thumb = getBookThumb(book);
  const showFirstTranslation =
    book.is_first_translation && (book.pages_translated ?? 0) > 0;

  return (
    <Pressable
      style={{ width }}
      onPress={() => router.push({ pathname: '/book/[id]', params: { id: book.id } })}>
      <View style={[styles.coverWrap, { borderColor: colors.border, backgroundColor: colors.backgroundElement }]}>
        {thumb ? (
          <Image source={{ uri: thumb }} style={styles.cover} contentFit="cover" transition={150} />
        ) : (
          <View style={styles.cover} />
        )}
        {showFirstTranslation && (
          <View style={styles.ftBadge}>
            <Text style={styles.ftBadgeText}>First Translation</Text>
          </View>
        )}
      </View>
      <Text numberOfLines={2} style={[styles.title, { color: colors.text, fontFamily: Fonts?.serif }]}>
        {book.display_title || book.title}
      </Text>
      <Text numberOfLines={1} style={[styles.meta, { color: colors.textSecondary }]}>
        {[book.author, book.published].filter(Boolean).join(' · ')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  coverWrap: {
    aspectRatio: 3 / 4,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  cover: { width: '100%', height: '100%' },
  ftBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(20,16,10,0.72)',
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  ftBadgeText: { color: '#F5EDD8', fontSize: 10, fontWeight: '600' },
  title: { marginTop: 6, fontSize: 14, lineHeight: 18 },
  meta: { marginTop: 2, fontSize: 12 },
});
