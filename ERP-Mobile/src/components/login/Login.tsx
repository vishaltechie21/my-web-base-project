import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Image,
  ActivityIndicator,
  Alert,
  SafeAreaView,
} from 'react-native';
import { COLORS } from '../../constants/theme';
import { AppInput, useForm } from '../form';
import { useAuth } from '../../hooks/useAuth';
import { useGoogleAuth } from '../../hooks/useGoogleAuth';
import type { ValidatorName } from '../form/validators';
import { vibrate } from '../../utils/haptics';

/* ================= PROPS ================= */

type Props = {
  onRegister?: () => void;
  onForgotPassword?: () => void;
  onLogin?: (user: any) => void;
  onTryFirst?: () => void;
  onNewUserOnboarding?: (user: any) => void; // Pass user data for new users
};

/* ================= FORM SCHEMA ================= */

const loginSchema = {
  email: {
    rules: ['required', 'email'] as ValidatorName[],
  },
  password: {
    rules: ['required'] as ValidatorName[],
  },
};

/* ================= SCREEN ================= */

export default function LoginScreen({
  onRegister,
  onForgotPassword,
  onLogin,
  onTryFirst,
  onNewUserOnboarding,
}: Props) {
  const { values, handleChange, isValid } = useForm(loginSchema);
  const { login } = useAuth();
  const { handleGoogleAuth, loading: googleLoading } = useGoogleAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    if (!isValid) return;

    try {
      setLoading(true);
      setError(null);

      const user = await login(values.email, values.password);

      // Success - navigate
      onLogin?.(user);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Login failed. Please try again.';
      setError(errorMessage);

      Alert.alert(
        'Login Failed',
        errorMessage,
        [{ text: 'OK' }]
      );
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      console.log('🔵 [LOGIN] Google Sign-In button clicked');
      setError(null);

      console.log('🔵 [LOGIN] Calling handleGoogleAuth...');
      const result = await handleGoogleAuth();

      console.log('🔵 [LOGIN] User Info received:', {
        email: result.user?.email,
        name: result.user?.name,
        role: result.user?.role,
        id: result.user?.id,
        isNewUser: result.isNewUser,
        needsApproval: result.needsApproval,
      });

      // Check if user needs approval
      if (result.needsApproval) {
        console.log('⚠️ [LOGIN] User needs approval - blocking login');
        Alert.alert(
          'Login Failed',
          'Your account is pending admin approval. Please wait for approval before logging in.',
          [{ text: 'OK' }]
        );
        return;
      }

      if (result.user) {
        // Check if this is a new user
        if (result.isNewUser) {
          console.log('🆕 [LOGIN] New user detected - redirecting to onboarding');
          console.log('📤 [LOGIN] Passing user data:', { name: result.user.name, email: result.user.email, id: result.user.id });
          onNewUserOnboarding?.(result.user);
        } else {
          console.log('✅ [LOGIN] Existing user - proceeding to dashboard');
          onLogin?.(result.user);
        }
      }
    } catch (err) {
      console.error('❌ [LOGIN] Google Sign-In error:', err);
      const errorMessage = err instanceof Error ? err.message : 'Google sign-in failed. Please try again.';
      setError(errorMessage);

      Alert.alert(
        'Google Sign-In Failed',
        errorMessage,
        [{ text: 'OK' }]
      );
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
        scrollEnabled={true}
        nestedScrollEnabled={false}
      >
        {/* Top Decorative Circle */}
        <View style={styles.decorativeCircleTop} pointerEvents="none" />

        {/* Logo */}
        <View style={styles.headerSection}>
          <Image
            source={require('@/assets/images/Maxpine_logo.png')}
            style={styles.logo}
          />
        </View>

        {/* Form */}
        <View style={styles.formContainer}>
          {/* EMAIL */}
          <AppInput
            label="Email"
            type="email"
            value={values.email}
            onChange={(v) => handleChange('email', v)}
            rules={loginSchema.email.rules as ValidatorName[]}
            maxLength={70}
          />

          {/* PASSWORD */}
          <AppInput
            label="Password"
            type="password"
            value={values.password}
            onChange={(v) => handleChange('password', v)}
            rules={loginSchema.password.rules as ValidatorName[]}
          />

          {/* Forgot Password */}
          <TouchableOpacity
            style={styles.forgotPassword}
            onPress={() => {
              vibrate();
              onForgotPassword?.();
            }}
          >
            <Text style={styles.forgotPasswordText}>
              Forgot Password?
            </Text>
          </TouchableOpacity>

          {/* Error Message */}
          {error && (
            <View style={styles.errorContainer}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {/* Login Button */}
          <TouchableOpacity
            style={[
              styles.loginButton,
              (!isValid || loading) && styles.loginButtonDisabled,
            ]}
            onPress={() => {
              vibrate();
              handleLogin();
            }}
            disabled={!isValid || loading}
          >
            {loading ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <Text style={styles.loginButtonText}>Login</Text>
            )}
          </TouchableOpacity>

          {/* Divider */}
          <View style={styles.dividerContainer}>
            <View style={styles.divider} />
            <Text style={styles.dividerText}>Or continue with</Text>
            <View style={styles.divider} />
          </View>

          {/* Google Login */}
          <TouchableOpacity
            style={styles.googleButton}
            onPress={() => {
              vibrate();
              handleGoogleLogin();
            }}
            disabled={googleLoading}
          >
            {googleLoading ? (
              <ActivityIndicator color={COLORS.primary} />
            ) : (
              <>
                <Image
                  source={require('@/assets/images/google.png')}
                  style={styles.googleIcon}
                />
                <Text style={styles.googleButtonText}>Sign in with Google</Text>
              </>
            )}
          </TouchableOpacity>

          {/* Register */}
          <View style={styles.signupContainer}>
            <Text style={styles.signupText}>
              Don&apos;t have an account?{' '}
            </Text>
            <TouchableOpacity onPress={onRegister}>
              <Text style={styles.signupLink}>Sign Up</Text>
            </TouchableOpacity>
          </View>

          {/* Try First */}
          <TouchableOpacity
            style={styles.tryFirstButton}
            onPress={() => {
              vibrate();
              onTryFirst?.();
            }}
          >
            <Text style={styles.tryFirstButtonText}>Try first</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView >
  );
}

/* ================= STYLES ================= */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'white',
  },
  scrollContent: {
    flexGrow: 1,
    paddingTop: 114,
    paddingHorizontal: 20,
  },
  decorativeCircleTop: {
    position: 'absolute',
    top: -50,
    right: -60,
    width: 130,
    height: 130,
    borderRadius: 100,
    backgroundColor: COLORS.primary,
  },
  headerSection: {
    alignItems: 'center',
    marginBottom: 15,
  },
  logo: {
    width: 250,
    height: 100,
    resizeMode: 'contain',
  },
  formContainer: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
  },
  subtitleText: {
    fontSize: 18,
    fontWeight: '600',
    color: COLORS.darkBlue,
    marginBottom: 20,
  },
  forgotPassword: {
    alignSelf: 'flex-end',
    marginBottom: 10,
  },
  forgotPasswordText: {
    fontSize: 14,
    color: COLORS.linkBlue,
    fontWeight: '600',
  },
  loginButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    borderRadius: 25,
    alignItems: 'center',
    marginBottom: 8,
    elevation: 5,
  },
  loginButtonDisabled: {
    opacity: 0.6,
  },
  loginButtonText: {
    color: COLORS.white,
    fontSize: 18,
    fontWeight: '700',
  },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
    marginTop: 10,
  },
  divider: {
    flex: 1,
    height: 1,
    backgroundColor: '#E0E0E0',
  },
  dividerText: {
    marginHorizontal: 10,
    fontSize: 12,
    color: COLORS.textLight,
  },
  googleButton: {
    backgroundColor: '#E9EEF1',
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: 25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 10,
  },
  googleIcon: {
    width: 22,
    height: 22,
  },
  googleButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
  },
  signupContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  signupText: {
    fontSize: 14,
    color: COLORS.textLight,
  },
  signupLink: {
    fontSize: 14,
    color: COLORS.primary,
    fontWeight: '700',
  },
  tryFirstButton: {
    marginTop: 20,
    backgroundColor: '#E9EEF1',
    paddingVertical: 12,
    borderRadius: 25,
    alignItems: 'center',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  tryFirstButtonText: {
    fontSize: 16,
    color: COLORS.linkBlue,
    fontWeight: '700',
  },
  contactText: {
    fontSize: 14,
    color: COLORS.textLight,
    fontWeight: '600',
  },
  errorContainer: {
    backgroundColor: '#FEE2E2',
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  errorText: {
    color: '#DC2626',
    fontSize: 14,
    textAlign: 'center',
  },
});
