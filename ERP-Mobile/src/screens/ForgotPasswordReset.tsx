import { StatusBar } from 'expo-status-bar';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppInput, useForm } from '@/src/components/form';
import type { ValidatorName } from '@/src/components/form/validators';

const TEAL_COLOR = '#20B2AA';
const DARK_TEAL = '#1c8468';

type Props = {
  onSubmit?: () => void;
  onBack?: () => void;
};

/* ================= FORM SCHEMA ================= */

const resetPasswordSchema = {
  password: {
    rules: ['required', 'password'] as ValidatorName[],
  },
  confirmPassword: {
    rules: ['required', 'confirmPassword'] as ValidatorName[],
  },
};

export default function ForgotPasswordResetScreen({
  onSubmit,
  onBack,
}: Props) {
  const { values, handleChange, isValid } =
    useForm(resetPasswordSchema);

  const handleSubmit = () => {
    if (!isValid) return;
    onSubmit?.();
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar style="dark" />
      <TouchableOpacity
        style={styles.webBackButtonCircle}
        onPress={onBack}
        activeOpacity={0.85}
      >
        <Ionicons name="return-up-back" size={22} color={DARK_TEAL} />
      </TouchableOpacity>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.decorativeCircleTop} />

        <View style={styles.headerSection}>
          <Image
            source={require('@/assets/images/Maxpine_logo.png')}
            style={styles.logo}
          />
        </View>

        <View style={styles.formContainer}>
          <Text style={styles.title}>Forgot Password</Text>

          {/* ===== CREATE PASSWORD ===== */}
          <AppInput
            label="New Password"
            type="password"
            value={values.password}
            onChange={(v) => handleChange('password', v)}
            rules={resetPasswordSchema.password.rules}
          />

          {/* ===== CONFIRM PASSWORD (CENTRALIZED MATCH) ===== */}
          <AppInput
            label="Confirm Password"
            type="confirmPassword"
            value={values.confirmPassword}
            onChange={(v) =>
              handleChange('confirmPassword', v)
            }
            rules={resetPasswordSchema.confirmPassword.rules}
            compareWith={values.password}
            compareLabel="Password"
          />

          <TouchableOpacity
            style={[
              styles.nextButton,
              !isValid && styles.nextButtonDisabled,
            ]}
            onPress={handleSubmit}
            disabled={!isValid}
            activeOpacity={0.8}
          >
            <Text style={styles.nextButtonText}>
              Reset Password
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/* ================= STYLES (UNCHANGED) ================= */

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
  },
  scrollContent: {
    flexGrow: 1,
    paddingTop: 114,
    paddingBottom: 40,
    paddingHorizontal: 20,
  },
  decorativeCircleTop: {
    position: 'absolute',
    top: -50,
    right: -50,
    width: 150,
    height: 150,
    borderRadius: 100,
    backgroundColor: TEAL_COLOR,
  },
  headerSection: {
    alignItems: 'center',
    marginBottom: 40,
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
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: DARK_TEAL,
    marginBottom: 24,
  },
  nextButton: {
    backgroundColor: TEAL_COLOR,
    paddingVertical: 14,
    borderRadius: 25,
    alignItems: 'center',
  },
  nextButtonDisabled: {
    backgroundColor: '#878787',
    opacity: 0.6,
  },
  nextButtonText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  webBackButtonCircle: {
    position: 'absolute',
    top: 50,
    left: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: TEAL_COLOR + '22',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 50,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 10,
  },
});
