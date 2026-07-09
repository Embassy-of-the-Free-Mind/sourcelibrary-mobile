/**
 * Design tokens mirrored from sourcelibrary.org (src/app/globals.css @theme):
 * cream/warm paper surfaces, warm ink, gold accent, Cormorant Garamond
 * headings with Newsreader body. Keep in sync with the website — the app
 * should feel like the site in your pocket.
 */

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#1a1612', // --color-dark
    background: '#fdfcf9', // --color-cream
    backgroundElement: '#f5f0e8', // --color-warm
    backgroundSelected: '#e8e4dc',
    textSecondary: '#6b6560', // --color-muted
    accent: '#9e7c3c', // --color-accent-gold-dark (readable on cream)
    accentRust: '#9e4a3a',
    border: '#e8e4dc', // --color-border-light
  },
  dark: {
    text: '#e9e1d0', // --color-cover-title
    background: '#1a1612',
    backgroundElement: '#2b2722', // --color-cover-bg
    backgroundSelected: '#46413a',
    textSecondary: '#b3a890', // --color-cover-muted
    accent: '#c9a86c', // --color-accent-gold
    accentRust: '#b86452',
    border: '#46413a', // --color-cover-rule
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/** Loaded in the root layout via useFonts — same faces as the website. */
export const Fonts = {
  serif: 'CormorantGaramond_600SemiBold',
  serifMedium: 'CormorantGaramond_500Medium',
  body: 'Newsreader_400Regular',
  bodyMedium: 'Newsreader_500Medium',
  sans: Platform.select({ ios: 'system-ui', default: 'normal' }),
};

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
