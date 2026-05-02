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
import { COLORS } from '@/src/constants/theme';
import { AppInput, useForm } from '@/src/components/form';
import type { ValidatorName } from '@/src/components/form/validators';

const DARK_TEAL = '#1c8468';

type Props = {
  onNext?: () => void;
  onBackWeb?: () => void;
};

/* ================= FORM SCHEMA ================= */

const forgotEmailSchema = {
  email: {
    rules: ['required', 'email'] as ValidatorName[],
  },
};

export default function ForgotPasswordEmailScreen({
  onNext,
  onBackWeb,
}: Props) {
  const { values, handleChange, isValid } =
    useForm(forgotEmailSchema);

  const handleNext = () => {
    if (!isValid) return;
    onNext?.();
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar style="dark" />
      <TouchableOpacity
        style={styles.webBackButtonCircle}
        onPress={onBackWeb}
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

          {/* ===== EMAIL (CENTRALIZED INPUT) ===== */}
          <AppInput
            label="Email"
            type="email"
            value={values.email}
            onChange={(v) => handleChange('email', v)}
            rules={forgotEmailSchema.email.rules}
            maxLength={70}
          />

          <TouchableOpacity
            style={[
              styles.nextButton,
              !isValid && styles.nextButtonDisabled,
            ]}
            onPress={handleNext}
            disabled={!isValid}
            activeOpacity={0.8}
          >
            <Text style={styles.nextButtonText}>Next</Text>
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
    backgroundColor: COLORS.backgroundLight,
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
    backgroundColor: COLORS.primary,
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
    color: COLORS.darkBlue,
    marginBottom: 24,
  },
  nextButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 14,
    borderRadius: 25,
    alignItems: 'center',
  },
  nextButtonDisabled: {
    backgroundColor: COLORS.disabled,
    opacity: 0.6,
  },
  nextButtonText: {
    color: COLORS.white,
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
    borderColor: COLORS.primary + '22',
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
