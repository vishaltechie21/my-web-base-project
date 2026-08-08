import {
  View,
  Text,
  StyleSheet,
  useWindowDimensions,
  Animated,
  Easing,
  Platform,
  Pressable,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';

import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';

/* ===== AUTH SCREENS ===== */
import Login from '../components/login/Login';
import RegisterScreen from './register';
import OnboardingScreen from './Onboarding';
import ForgotPasswordEmail from './ForgotPasswordEmail';
import ForgotPasswordOtp from './ForgotPasswordOtp';
import ForgotPasswordReset from './ForgotPasswordReset';
import SplashScreen from '../components/login/Splash';
import { useAuth } from '../hooks/useAuth';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';

/* ===== BRAND ===== */
const BRAND = {
  primary: '#20B2AA',
  softBg: '#f6f8ff',
  blob1: '#e0e7ff',
  blob2: '#dbeafe',
  dark: '#0f172a',
  text: '#475569',
};

const FEATURES = ['Inventory', 'Leads', 'Site Visits', 'Sales', 'Reports'];

export default function WelcomeScreen({ navigation }: { navigation: any }) {
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width >= 1024;
  const { user, loading } = useAuth();

  /* ================= DESKTOP STATE FLOW ================= */
  const [step, setStep] = useState<
    'login' | 'roleSelection' | 'register' | 'onboarding' | 'email' | 'otp' | 'reset'
  >('login');

  type WebRole = 'broker' | 'owner' | 'buyer';
  type AffiliateSubRole = 'independent' | 'channel';
  const [selectedWebRole, setSelectedWebRole] = useState<WebRole | null>(null);
  const [affiliateViewMode, setAffiliateViewMode] = useState<'main' | 'affiliate'>('main');
  const [selectedWebSubRole, setSelectedWebSubRole] = useState<AffiliateSubRole | null>(null);
  const [webUserData, setWebUserData] = useState<any>(null);

  const resetRoleState = () => {
    setSelectedWebRole(null);
    setAffiliateViewMode('main');
    setSelectedWebSubRole(null);
  };

  const handleWebRoleContinue = () => {
    if (affiliateViewMode === 'main') {
      if (!selectedWebRole) return;
      if (selectedWebRole === 'broker') {
        setAffiliateViewMode('affiliate');
      } else {
        setStep('onboarding');
      }
    } else {
      if (!selectedWebSubRole) return;
      setStep('register');
    }
  };

  const WEB_ROLES = [
    { id: 'broker' as WebRole, title: 'Affiliate', description: 'Manage listings and facilitate deals', icon: 'handshake-outline' },
    { id: 'owner' as WebRole, title: 'Seller', description: 'List your property and manage tenants', icon: 'home-account' },
    { id: 'buyer' as WebRole, title: 'Buyer', description: 'Find your dream home or commercial space', icon: 'cart-outline' },
  ];

  const WEB_SUB_ROLES = [
    { id: 'independent' as AffiliateSubRole, title: 'Independent Agent', subtitle: 'Individual', description: 'Work independently and manage your own portfolio', icon: 'account-outline' },
    { id: 'channel' as AffiliateSubRole, title: 'Channel Partner', subtitle: 'Groups / Partner', description: 'Collaborate as a team or organization', icon: 'account-group-outline' },
  ];

  /* ================= ANIMATIONS ================= */
  const blobAnim = useRef(new Animated.Value(0)).current;
  const lightAnim = useRef(new Animated.Value(0)).current;

  // Check for existing session and auto-navigate based on role
  useEffect(() => {
    if (!loading && user) {
      if (user.role === 'buyer' || user.role === 'owner') {
        console.log('[Welcome] Client user found, navigating to home');
        navigation.replace('home');
      } else {
        console.log('[Welcome] CRM user found, navigating to dashboard');
        navigation.replace('dashboard');
      }
    }
  }, [user, loading, navigation]);

  useEffect(() => {
    // Only run animations on desktop
    if (!isDesktop) return;
    
    Animated.loop(
      Animated.sequence([
        Animated.timing(blobAnim, {
          toValue: 1,
          duration: 9000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(blobAnim, {
          toValue: 0,
          duration: 9000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();

    Animated.loop(
      Animated.timing(lightAnim, {
        toValue: 1,
        duration: 12000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    ).start();
  }, [blobAnim, lightAnim, isDesktop]);

  /* ================= MOBILE / TABLET ================= */
  if (!isDesktop) {
    // Show loading state while checking session
    if (loading) {
      return (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' }}>
          <StatusBar style="dark" />
          <Text style={{ fontSize: 18, color: BRAND.primary }}>Loading...</Text>
        </View>
      );
    }
    
    return (
      <View style={{ flex: 1 }}>
        <StatusBar style="dark" />
        <SplashScreen onGetStarted={() => navigation.navigate('login')} />
      </View>
    );
  }

  return (
    <View style={styles.page}>
      <StatusBar style="dark" />

      {/* ================= LEFT SECTION ================= */}
      <View style={styles.leftSection}>
        <Animated.View
          style={[
            styles.blobLarge,
            {
              transform: [
                {
                  translateY: blobAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, -40],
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
              transform: [
                {
                  translateY: blobAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, 30],
                  }),
                },
              ],
            },
          ]}
        />

        <Animated.View
          pointerEvents="none"
          style={[
            styles.lightSweep,
            {
              transform: [
                {
                  translateX: lightAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-300, 600],
                  }),
                },
              ],
            },
          ]}
        />

        <View style={styles.heroContent}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <MaterialCommunityIcons name="office-building-cog" size={32} color="#20B2AA" />
            <Text style={[styles.brand, { marginBottom: 0 }]}>VISHRAY</Text>
          </View>

          <Text style={styles.heading}>
            Real Estate CRM &{'\n'}
            HRMS Platform
          </Text>

          <Text style={styles.subText}>
            An integrated Real Estate ERP platform designed for property teams to manage inventory,
            leads, site visits, sales, attendance, leaves, and payroll — all from one powerful system.
          </Text>

          <View style={styles.pills}>
            {FEATURES.map((item, i) => (
              <FloatingPill key={i} label={item} delay={i * 300} />
            ))}
          </View>
        </View>
      </View>

      {/* ================= RIGHT SECTION ================= */}
      <View style={styles.rightSection}>
        <View style={styles.loginBox}>
          {step === 'login' && (
            <Login
              onLogin={(loggedInUser: any) => {
                if (loggedInUser && (loggedInUser.role === 'buyer' || loggedInUser.role === 'owner')) {
                  navigation.replace('home');
                } else {
                  navigation.replace('dashboard');
                }
              }}
              onForgotPassword={() => setStep('email')}
              onRegister={() => { resetRoleState(); setStep('roleSelection'); }}
              onNewUserOnboarding={(user: any) => {
                setWebUserData(user);
                resetRoleState();
                setStep('roleSelection');
              }}
            />
          )}

          {step === 'roleSelection' && (
            <ScrollView
              contentContainerStyle={webStyles.roleScrollContent}
              showsVerticalScrollIndicator={false}
            >
              <TouchableOpacity
                style={webStyles.backBtn}
                onPress={() => {
                  if (affiliateViewMode === 'affiliate') {
                    setAffiliateViewMode('main');
                    setSelectedWebSubRole(null);
                  } else {
                    setStep('login');
                    resetRoleState();
                  }
                }}
              >
                <Ionicons name="return-up-back" size={22} color="#1c8468" />
              </TouchableOpacity>

              <Text style={webStyles.roleTitle}>
                {affiliateViewMode === 'main' ? 'Choose your role' : 'Sign up as Affiliate'}
              </Text>
              <Text style={webStyles.roleSubtitle}>
                {affiliateViewMode === 'main'
                  ? 'Select the role that best describes you'
                  : 'Select the option that best describes your professional setup'}
              </Text>

              <View style={webStyles.roleCards}>
                {affiliateViewMode === 'main'
                  ? WEB_ROLES.map((role) => (
                      <TouchableOpacity
                        key={role.id}
                        style={[
                          webStyles.roleCard,
                          selectedWebRole === role.id && webStyles.roleCardSelected,
                        ]}
                        onPress={() => setSelectedWebRole(role.id)}
                        activeOpacity={0.8}
                      >
                        <View style={[
                          webStyles.roleIcon,
                          selectedWebRole === role.id && webStyles.roleIconSelected,
                        ]}>
                          <MaterialCommunityIcons
                            name={role.icon as any}
                            size={28}
                            color={selectedWebRole === role.id ? '#fff' : '#20B2AA'}
                          />
                        </View>
                        <View style={webStyles.roleTextWrap}>
                          <Text style={webStyles.roleCardTitle}>{role.title}</Text>
                          <Text style={webStyles.roleCardDesc}>{role.description}</Text>
                        </View>
                      </TouchableOpacity>
                    ))
                  : WEB_SUB_ROLES.map((role) => (
                      <TouchableOpacity
                        key={role.id}
                        style={[
                          webStyles.roleCard,
                          selectedWebSubRole === role.id && webStyles.roleCardSelected,
                        ]}
                        onPress={() => setSelectedWebSubRole(role.id)}
                        activeOpacity={0.8}
                      >
                        <View style={[
                          webStyles.roleIcon,
                          selectedWebSubRole === role.id && webStyles.roleIconSelected,
                        ]}>
                          <MaterialCommunityIcons
                            name={role.icon as any}
                            size={28}
                            color={selectedWebSubRole === role.id ? '#fff' : '#20B2AA'}
                          />
                        </View>
                        <View style={webStyles.roleTextWrap}>
                          <Text style={webStyles.roleCardTitle}>{role.title}</Text>
                          <Text style={[webStyles.roleCardDesc, { color: '#20B2AA', fontWeight: '600' }]}>{role.subtitle}</Text>
                          <Text style={webStyles.roleCardDesc}>{role.description}</Text>
                        </View>
                      </TouchableOpacity>
                    ))}
              </View>

              <TouchableOpacity
                style={[
                  webStyles.continueBtn,
                  (affiliateViewMode === 'main' ? !selectedWebRole : !selectedWebSubRole) && webStyles.continueBtnDisabled,
                ]}
                onPress={handleWebRoleContinue}
                disabled={affiliateViewMode === 'main' ? !selectedWebRole : !selectedWebSubRole}
              >
                <Text style={webStyles.continueBtnText}>Continue</Text>
                <Ionicons name="arrow-forward" size={18} color="#fff" style={{ marginLeft: 8 }} />
              </TouchableOpacity>

              <View style={webStyles.loginLinkRow}>
                <Text style={webStyles.loginLinkText}>Already have an account? </Text>
                <TouchableOpacity onPress={() => { setStep('login'); resetRoleState(); }}>
                  <Text style={webStyles.loginLink}>Sign In</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          )}

          {step === 'register' && (
            <RegisterScreen
              onBack={() => { setStep('roleSelection'); setAffiliateViewMode('affiliate'); }}
              onLogin={() => { setStep('login'); resetRoleState(); }}
              onSignupSuccess={() => { setStep('login'); resetRoleState(); }}
              agentStatus={selectedWebSubRole ?? undefined}
              userData={webUserData}
            />
          )}

          {step === 'onboarding' && (
            <OnboardingScreen
              route={{ params: { role: selectedWebRole as 'owner' | 'buyer', userData: webUserData } }}
              navigation={{
                goBack: () => setStep('roleSelection'),
                replace: (screen: string) => {
                  if (screen === 'login') { setStep('login'); resetRoleState(); }
                },
              }}
            />
          )}

          {step === 'email' && (
            <ForgotPasswordEmail
              onNext={() => setStep('otp')}
              onBackWeb={() => setStep('login')}
            />
          )}

          {step === 'otp' && (
            <ForgotPasswordOtp
              onNext={() => setStep('reset')}
              onBack={() => setStep('email')}
            />
          )}

          {step === 'reset' && (
            <ForgotPasswordReset
              onSubmit={() => setStep('login')}
              onBack={() => setStep('otp')}
            />
          )}
        </View>
      </View>
    </View>
  );
}

/* ================= FLOATING PILL ================= */

function FloatingPill({ label, delay }: { label: string; delay: number }) {
  const floatAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(floatAnim, {
          toValue: 1,
          duration: 3000,
          delay,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(floatAnim, {
          toValue: 0,
          duration: 3000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ])
    ).start();
  }, [delay, floatAnim]);

  return (
    <Pressable>
      <Animated.View
        style={[
          styles.pill,
          {
            transform: [
              {
                translateY: floatAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0, -6],
                }),
              },
            ],
          },
        ]}
      >
        <Text style={styles.pillText}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

/* ================= STYLES ================= */

const styles = StyleSheet.create({
  page: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: '#fff',
  },

  leftSection: {
    flex: 1.3,
    backgroundColor: BRAND.softBg,
    paddingLeft: 90,
    paddingRight: 60,
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },

  heroContent: {
    maxWidth: 560,
  },

  brand: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.4,
    color: BRAND.primary,
    marginBottom: 18,
  },

  heading: {
    fontSize: 46,
    fontWeight: '800',
    color: BRAND.dark,
    lineHeight: 56,
    marginBottom: 18,
  },

  subText: {
    fontSize: 16,
    color: BRAND.text,
    lineHeight: 26,
    marginBottom: 28,
  },

  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },

  pill: {
    backgroundColor: '#fff',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 999,
    elevation: 6,
  },

  pillText: {
    fontSize: 13,
    fontWeight: '600',
    color: BRAND.dark,
  },

  blobLarge: {
    position: 'absolute',
    width: 420,
    height: 420,
    borderRadius: 220,
    backgroundColor: BRAND.blob1,
    bottom: -140,
    left: -140,
    opacity: 0.65,
  },

  blobSmall: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 120,
    backgroundColor: BRAND.blob2,
    top: 80,
    right: -80,
    opacity: 0.55,
  },

  lightSweep: {
    position: 'absolute',
    top: 0,
    left: -200,
    width: 300,
    height: '100%',
    backgroundColor: 'rgba(255,255,255,0.22)',
    transform: [{ rotate: '12deg' }],
  },

  rightSection: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  loginBox: {
    width: '100%',
    maxWidth: 520,
    flex: 1,
    justifyContent: 'center',
  },
});

const webStyles = StyleSheet.create({
  roleScrollContent: {
    paddingTop: 114,
    paddingBottom: 32,
    paddingHorizontal: 8,
    flexGrow: 1,
  },
  backBtn: {
    position: 'absolute',
    top: 50,
    left: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#D8F1EA',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 10,
    zIndex: 50,
  },
  roleTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0f172a',
    marginBottom: 6,
  },
  roleSubtitle: {
    fontSize: 14,
    color: '#475569',
    marginBottom: 24,
  },
  roleCards: {
    gap: 12,
    marginBottom: 28,
  },
  roleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
    backgroundColor: '#fff',
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  roleCardSelected: {
    borderColor: '#20B2AA',
    backgroundColor: '#f0fdfb',
  },
  roleIcon: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: '#f0fdfb',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  roleIconSelected: {
    backgroundColor: '#20B2AA',
  },
  roleTextWrap: {
    flex: 1,
  },
  roleCardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 2,
  },
  roleCardDesc: {
    fontSize: 13,
    color: '#64748b',
  },
  continueBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#20B2AA',
    borderRadius: 12,
    paddingVertical: 15,
    marginBottom: 20,
  },
  continueBtnDisabled: {
    opacity: 0.4,
  },
  continueBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#fff',
  },
  loginLinkRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loginLinkText: {
    fontSize: 14,
    color: '#475569',
  },
  loginLink: {
    fontSize: 14,
    fontWeight: '700',
    color: '#20B2AA',
  },
});
