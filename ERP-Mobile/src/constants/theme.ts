/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

const tintColorLight = '#0a7ea4';
const tintColorDark = '#fff';

export const COLORS = {
  primary: '#20B2AA',      // Teal
  secondary: '#008B8B',    // Dark Teal
  accent: '#7FFFD4',       // Light Teal (Aquamarine)
  background: '#F5F5F5',   // Light Grey
  surface: '#FFFFFF',      // White
  text: '#333333',         // Dark Grey
  textLight: '#666666',    // Medium Grey
  textLighter: '#999999',  // Light Grey (Placeholder)
  border: '#DDDDDD',       // Light Grey Border
  success: '#10B981',      // Green
  warning: '#FFA500',      // Orange
  error: '#FF0000',        // Red
  info: '#007AFF',         // Blue
  black: '#000000',
  white: '#FFFFFF',
  darkBlue: '#091130',
  backgroundLight: '#F8F9FA',
  placeholder: '#6A6A6A',
  borderDark: '#A3A3A3',
  inputBackground: '#F9F9F9',
  linkBlue: '#1F4C6B',
  disabled: '#878787',
  primaryFocus: '#20AE9B',
  textBlue: '#2B5F79',
  shadow: '#000000',
  blueBorder: '#2196F3',
  borderLight: '#EFEFEF',
  skyBlue: '#87CEEB',
  darkSkyBlue: '#0091EA',
  textMedium: '#555555',
};

export const Colors = {
  light: {
    text: '#11181C',
    background: '#fff',
    tint: tintColorLight,
    icon: '#687076',
    tabIconDefault: '#687076',
    tabIconSelected: tintColorLight,
  },
  dark: {
    text: '#ECEDEE',
    background: '#151718',
    tint: tintColorDark,
    icon: '#9BA1A6',
    tabIconDefault: '#9BA1A6',
    tabIconSelected: tintColorDark,
  },
};

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
