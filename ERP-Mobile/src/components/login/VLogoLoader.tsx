import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing } from 'react-native';

interface VLogoLoaderProps {
  size?: number;
  animate?: boolean;
}

export default function VLogoLoader({ size = 70, animate = true }: VLogoLoaderProps) {
  const leftDraw = useRef(new Animated.Value(0)).current;
  const rightDraw = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!animate) return;

    // Drawing animation for left & right arms of the V
    const startAnimations = () => {
      leftDraw.setValue(0);
      rightDraw.setValue(0);

      Animated.sequence([
        // Left arm draws down
        Animated.timing(leftDraw, {
          toValue: 1,
          duration: 700,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        // Right arm draws up
        Animated.timing(rightDraw, {
          toValue: 1,
          duration: 700,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        // Pulse effect when fully drawn
        Animated.sequence([
          Animated.timing(pulse, {
            toValue: 1.15,
            duration: 300,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulse, {
            toValue: 1,
            duration: 300,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ]).start(() => {
        // Wait 1.5 seconds and repeat
        setTimeout(startAnimations, 1500);
      });
    };

    startAnimations();
  }, [animate, leftDraw, rightDraw, pulse]);

  const scale = size / 64;

  return (
    <Animated.View style={[styles.container, { width: size, height: size, transform: [{ scale: pulse }] }]}>
      {/* Glow outer ring */}
      <View style={[styles.orbitRing, { width: size * 0.9, height: size * 0.9, borderRadius: (size * 0.9) / 2 }]} />

      {/* V Logo Vector Layout */}
      <View style={styles.vWrapper}>
        {/* Left arm: Diagonal line going top-left to bottom-center */}
        <Animated.View
          style={[
            styles.arm,
            styles.leftArm,
            {
              height: 28 * scale,
              width: 5 * scale,
              left: 20 * scale,
              top: 15 * scale,
              opacity: leftDraw,
              transform: [
                { rotate: '28deg' },
                {
                  translateY: leftDraw.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-15 * scale, 0],
                  }),
                },
              ],
            },
          ]}
        />

        {/* Right arm: Diagonal line going bottom-center to top-right */}
        <Animated.View
          style={[
            styles.arm,
            styles.rightArm,
            {
              height: 28 * scale,
              width: 5 * scale,
              left: 36 * scale,
              top: 15 * scale,
              opacity: rightDraw,
              transform: [
                { rotate: '-28deg' },
                {
                  translateY: rightDraw.interpolate({
                    inputRange: [0, 1],
                    outputRange: [15 * scale, 0],
                  }),
                },
              ],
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
    borderWidth: 1.5,
    borderColor: 'rgba(32, 178, 170, 0.25)',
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
