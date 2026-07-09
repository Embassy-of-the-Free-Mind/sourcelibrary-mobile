import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ZoomableImage } from '@/components/zoomable-image';
import { Fonts, Spacing } from '@/constants/theme';

/** Full-screen zoomable view of a gallery illustration. */
export default function GalleryViewerScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{
    url: string;
    title?: string;
    author?: string;
    year?: string;
    description?: string;
    bookId?: string;
  }>();

  return (
    <View style={styles.root}>
      <View style={{ flex: 1 }}>
        {params.url ? <ZoomableImage uri={params.url} /> : null}
      </View>

      <View style={[styles.caption, { paddingBottom: insets.bottom + Spacing.three }]}>
        <ScrollView style={{ maxHeight: 170 }}>
          {params.title ? (
            <Text style={[styles.title, { fontFamily: Fonts?.serif }]}>
              {params.title}
              {params.year ? ` (${params.year})` : ''}
            </Text>
          ) : null}
          {params.author ? <Text style={styles.author}>{params.author}</Text> : null}
          {params.description ? (
            <Text style={styles.description}>{params.description}</Text>
          ) : null}
        </ScrollView>
        {params.bookId ? (
          <Pressable
            onPress={() => {
              router.back();
              router.push({ pathname: '/book/[id]', params: { id: params.bookId! } });
            }}>
            <Text style={styles.link}>View source book</Text>
          </Pressable>
        ) : null}
      </View>

      <Pressable
        onPress={() => router.back()}
        style={[styles.close, { top: insets.top + 8 }]}
        hitSlop={12}>
        <Text style={styles.closeLabel}>Close</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  caption: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    backgroundColor: 'rgba(0,0,0,0.75)',
  },
  title: { color: '#EDE7DB', fontSize: 17 },
  author: { color: '#A89F8F', fontSize: 13, marginTop: 2 },
  description: { color: '#CFC7B8', fontSize: 13, lineHeight: 19, marginTop: 8 },
  link: { color: '#C9A45C', fontSize: 14, marginTop: 10 },
  close: {
    position: 'absolute',
    right: Spacing.three,
    backgroundColor: 'rgba(0,0,0,0.55)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  closeLabel: { color: '#EDE7DB', fontSize: 14 },
});
