import { StatusBar } from 'expo-status-bar';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  useWindowDimensions,
  Animated,
  Easing,
  Image,
  SafeAreaView,
} from 'react-native';
import { useEffect, useRef } from 'react';
import { useTheme } from '../../context/ThemeContext';
import VLogoLoader from './VLogoLoader';

const FEATURES = ['Inventory', 'Leads', 'HRMS', 'Sales'];

type Props = {
  onGetStarted?: () => void;
};

export default function SplashScreen({ onGetStarted }: Props) {
  const { width } = useWindowDimensions();
  const { colors, theme: currentTheme } = useTheme();
  const isTablet = width >= 768;

  /* ===== Animations ===== */
  const blobAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(blobAnim, {
          toValue: 1,
          duration: 7000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(blobAnim, {
          toValue: 0,
          duration: 7000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, [blobAnim]);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar style={currentTheme === 'dark' ? "light" : "dark"} />

      {/* ===== Background blobs ===== */}
      <Animated.View
        style={[
          styles.blobLarge,
          {
            backgroundColor: colors.primary + '20',
            transform: [
              {
                translateY: blobAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -28],
                }),
              },
            ],
          },
        ]}
      />

      <Animated.View
        style={[
          styles.blobSmall,
          {
            backgroundColor: colors.primary + '15',
            transform: [
              {
                translateY: blobAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, 20],
                }),
              },
            ],
          },
        ]}
      />

      {/* ===== Content ===== */}
      <View style={[styles.content, isTablet && styles.tabletContent]}>
        {/* Logo */}
        <View style={{ alignSelf: 'center', marginBottom: 20 }}>
          <VLogoLoader size={isTablet ? 120 : 96} />
        </View>

        {/* Brand Label */}
        <Text style={{ alignSelf: 'center', fontSize: 13, fontWeight: '800', color: colors.primary, letterSpacing: 3, marginBottom: 8 }}>
          VISHRAY
        </Text>

        {/* Heading */}
        <Text style={[styles.heading, isTablet && styles.headingTablet, { color: colors.text, textAlign: 'center' }]}>
          Real Estate CRM &{'\n'}HRMS Platform
        </Text>

        {/* Sub text */}
        <Text style={[styles.subText, isTablet && styles.subTextTablet, { color: colors.subText, textAlign: 'center' }]}>
          An integrated Real Estate ERP platform designed for property teams to manage inventory,
          leads, site visits, sales, attendance, leaves, and payroll.
        </Text>

        {/* Pills */}
        <View style={styles.pillsRow}>
          {FEATURES.map((item, i) => (
            <FloatingPill
              key={i}
              label={item}
              delay={i * 200}
              isTablet={isTablet}
            />
          ))}
        </View>

        {/* CTA */}
        <TouchableOpacity
          style={[styles.button, { backgroundColor: colors.primary }]}
          onPress={onGetStarted}
          activeOpacity={0.85}
        >
          <Text style={[styles.buttonText, { color: colors.white }]}>Get Started</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

/* ================= FLOATING PILL ================= */

function FloatingPill({
  label,
  delay,
  isTablet,
}: {
  label: string;
  delay: number;
  isTablet: boolean;
}) {
  const { colors } = useTheme();
  const floatAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(floatAnim, {
            toValue: 1,
            duration: 2600,
            delay,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(scaleAnim, {
            toValue: 1.04,
            duration: 2600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(floatAnim, {
            toValue: 0,
            duration: 2600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(scaleAnim, {
            toValue: 1,
            duration: 2600,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ])
    ).start();
  }, [delay, floatAnim, scaleAnim]);

  return (
    <Animated.View
      style={[
        styles.pill,
        !isTablet && styles.pillMobile,
        {
          backgroundColor: colors.cardBackground,
          borderColor: colors.primary + '40',
          shadowColor: colors.primary,
          shadowOpacity: 0.12,
          shadowRadius: 10,
          shadowOffset: { width: 0, height: 6 },
          transform: [
            {
              translateY: floatAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, -6],
              }),
            },
            { scale: scaleAnim },
          ],
        },
      ]}
    >
      <Text style={[styles.pillText, { color: colors.primary }]}>{label}</Text>
    </Animated.View>
  );
}

/* ================= STYLES ================= */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    overflow: 'hidden',
  },

  content: {
    paddingHorizontal: 24,
  },

  tabletContent: {
    paddingHorizontal: 100,
  },

  logo: {
    width: 130,
    height: 130,
    resizeMode: 'contain',
    marginBottom: 18,
    alignSelf: 'center',
  },

  logoTablet: {
    width: 220,
    height: 86,
    marginBottom: 22,
  },

  heading: {
    fontSize: 30,
    fontWeight: '800',
    lineHeight: 38,
    marginBottom: 16,
  },

  headingTablet: {
    fontSize: 36,
    lineHeight: 44,
  },

  subText: {
    fontSize: 15,
    lineHeight: 24,
    marginBottom: 22,
  },

  subTextTablet: {
    fontSize: 16,
    lineHeight: 26,
  },

  /* ===== Pills Layout ===== */
  pillsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between', // ✅ 4 pills one row
    marginBottom: 34,
  },

  pill: {
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    elevation: 4,
    alignItems: 'center',
  },

  pillMobile: {
    width: '23%', // ✅ 4 pills fit perfectly
  },

  pillText: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },

  button: {
    paddingVertical: 15,
    borderRadius: 30,
    alignItems: 'center',
  },

  buttonText: {
    fontSize: 15,
    fontWeight: '600',
  },

  blobLarge: {
    position: 'absolute',
    width: 360,
    height: 360,
    borderRadius: 200,
    bottom: -160,
    left: -160,
    opacity: 0.7,
  },

  blobSmall: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 100,
    top: -30,
    right: -80,
    opacity: 0.6,
  },
});
