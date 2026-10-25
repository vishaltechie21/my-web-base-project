import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing } from 'react-native';

interface VLogoLoaderProps {
  size?: number;
  animate?: boolean;
}

export default function VLogoLoader({ size = 70, animate = true }: VLogoLoaderProps) {
  const spinAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!animate) return;

    // Slow continuous rotation for the outer dashed ring
    Animated.loop(
      Animated.timing(spinAnim, {
        toValue: 1,
        duration: 10000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ).start();

    // Smooth pulsing float effect for the logo
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.08,
          duration: 2000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0.96,
          duration: 2000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, [animate, spinAnim, pulseAnim]);

  const scale = size / 64;
  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <Animated.View style={[styles.container, { width: size, height: size, transform: [{ scale: pulseAnim }] }]}>
      {/* Dashed outer ring rotating slowly */}
      <Animated.View
        style={[
          styles.orbitRing,
          {
            width: size * 0.9,
            height: size * 0.9,
            borderRadius: (size * 0.9) / 2,
            transform: [{ rotate: spin }],
          },
        ]}
      />

      {/* Central V Shape - Both arms perfectly visible and matching Vishray web design */}
      <View style={styles.vWrapper}>
        {/* Left arm: Diagonal line going top-left to bottom-center */}
        <View
          style={[
            styles.arm,
            styles.leftArm,
            {
              height: 26 * scale,
              width: 5.5 * scale,
              left: 21 * scale,
              top: 17 * scale,
              transform: [{ rotate: '28deg' }],
            },
          ]}
        />

        {/* Right arm: Diagonal line going bottom-center to top-right */}
        <View
          style={[
            styles.arm,
            styles.rightArm,
            {
              height: 26 * scale,
              width: 5.5 * scale,
              left: 35.5 * scale,
              top: 17 * scale,
              transform: [{ rotate: '-28deg' }],
            },
          ]}
        />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  orbitRing: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: 'rgba(32, 178, 170, 0.3)',
    borderStyle: 'dashed',
  },
  vWrapper: {
    position: 'relative',
    width: '100%',
    height: '100%',
  },
  arm: {
    position: 'absolute',
    borderRadius: 4,
  },
  leftArm: {
    backgroundColor: '#20B2AA',
  },
  rightArm: {
    backgroundColor: '#17a692',
  },
});
