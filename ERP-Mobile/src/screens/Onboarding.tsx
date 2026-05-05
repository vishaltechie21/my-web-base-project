import React, { useEffect, useState } from 'react';
import {
    StyleSheet,
    View,
    Text,
    TouchableOpacity,
    SafeAreaView,
    ScrollView,
    TextInput,
    Alert,
    KeyboardAvoidingView,
    Keyboard,
    Platform,
    ActivityIndicator,
    Image,
    Pressable,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { vibrate } from '../utils/haptics';
import { hashPassword } from '../utils/hash';
import * as Crypto from 'expo-crypto';
import { supabase } from '../config/supabase';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';

type Role = 'owner' | 'buyer';

const THEME_GREEN = '#20B2AA';
const DARK_GREEN = '#1c8468ff';

type Props = {
    route: { params: { role: Role; userData?: any } }; // Add userData to params
    navigation: any;
};

export default function OnboardingScreen({ route, navigation }: Props) {
    const { role, userData } = route.params;
    const [step, setStep] = useState(1);
    const [isScrolled, setIsScrolled] = useState(false);
    const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    console.log('📥 [ONBOARDING] Received user data:', userData);
    console.log('📥 [ONBOARDING] Role:', role);

    // Initialize form data with Google user data if available
    const [formData, setFormData] = useState<Record<string, any>>({
        full_name: userData?.name || '', // Prefill from Google
        email: userData?.email || '', // Prefill from Google
        mobile_number: '',
        password: '',
        confirm_password: '',
        // Owner specific
        company_name: '',
        pan_number: '',
        gst_number: '',
        bank_account_number: '',
        bank_ifsc: '',
        business_documents: '',
        business_documents_name: '',
        // Buyer specific
        preferred_city: '',
        budget_range: '',
    });

    console.log('✅ [ONBOARDING] Form initialized with:', { 
        full_name: formData.full_name, 
        email: formData.email 
    });

    const updateField = (field: string, value: string) => {
        setFormData((prev) => ({ ...prev, [field]: value }));
    };

    const getPasswordStrength = (password: string) => {
        if (!password) {
            return {
                label: 'Password strength: N/A',
                color: '#8E8E93',
                width: '0%' as const,
            };
        }

        let score = 0;
        if (password.length >= 8) score += 1;
        if (/[A-Z]/.test(password)) score += 1;
        if (/[a-z]/.test(password)) score += 1;
        if (/[0-9]/.test(password)) score += 1;
        if (/[^A-Za-z0-9]/.test(password)) score += 1;

        if (score <= 2) {
            return {
                label: 'Password strength: Weak',
                color: '#E74C3C',
                width: '33%' as const,
            };
        }

        if (score <= 4) {
            return {
                label: 'Password strength: Medium',
                color: '#F39C12',
                width: '66%' as const,
            };
        }

        return {
            label: 'Password strength: Strong',
            color: '#2ECC71',
            width: '100%' as const,
        };
    };

    const passwordStrength = getPasswordStrength(formData.password || '');

    const handleDocumentUpload = async () => {
        try {
            const result = await DocumentPicker.getDocumentAsync({
                type: '*/*',
                copyToCacheDirectory: true,
            });

            if (!result.canceled && result.assets && result.assets.length > 0) {
                const fileUri = result.assets[0].uri;
                const fileName = result.assets[0].name;
                const base64 = await FileSystem.readAsStringAsync(fileUri, { encoding: 'base64' });
                const finalDoc = `data:${result.assets[0].mimeType || 'application/octet-stream'};base64,${base64}`;

                updateField('business_documents', finalDoc);
                updateField('business_documents_name', fileName);
            }
        } catch (err) {
            console.error('Document picker error:', err);
            Alert.alert('Error', 'Could not pick document.');
        }
    };

    const handleNextStep = () => {
        vibrate();
        if (step === 1) {
            if (!formData.full_name || !formData.mobile_number || !formData.email) {
                Alert.alert('Required Fields', 'Please fill all required fields in this step.');
                return;
            }
            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailRegex.test(formData.email)) {
                Alert.alert('Invalid Email', 'Please enter a valid email address.');
                return;
            }
            setStep(2);
        } else if (step === 2) {
            if (role === 'owner' && !formData.pan_number) {
                Alert.alert('Required Fields', 'Please fill all required fields including PAN.');
                return;
            }
            setStep(3);
        } else if (step === 3) {
            if (!formData.password || !formData.confirm_password) {
                Alert.alert('Required Fields', 'Please create a password.');
                return;
            }
            if (formData.password !== formData.confirm_password) {
                Alert.alert('Error', 'Passwords do not match.');
                return;
            }
            if (formData.password.length < 8) {
                Alert.alert('Error', 'Password must be at least 8 characters long.');
                return;
            }
            handleSignup();
        }
    };

    const handleSignup = async () => {
        setLoading(true);
        try {
            const passwordHash = await hashPassword(formData.password);

            // Check if user already exists (from Google signup)
            console.log('🔍 Checking if client already exists with email:', formData.email.trim().toLowerCase());
            const { data: existingClients, error: checkError } = await supabase
                .from('clients')
                .select('id, email, google_id, onboarding_status')
                .eq('email', formData.email.trim().toLowerCase())
                .limit(1);

            if (checkError) {
                console.error('❌ Error checking existing client:', checkError);
                throw checkError;
            }

            console.log('📊 Existing clients found:', existingClients?.length || 0);
            if (existingClients && existingClients.length > 0) {
                console.log('📋 Existing client details:', {
                    id: existingClients[0].id,
                    email: existingClients[0].email,
                    hasGoogleId: !!existingClients[0].google_id,
                    onboardingStatus: existingClients[0].onboarding_status
                });
            }

            let userId: string;
            let error: any;

            if (existingClients && existingClients.length > 0) {
                // User exists (from Google signup) - UPDATE instead of INSERT
                userId = existingClients[0].id;
                console.log('🔄 Existing client found - UPDATING client:', userId);
                console.log('📝 Client has Google ID:', !!existingClients[0].google_id);
                console.log('📝 Current onboarding status:', existingClients[0].onboarding_status);

                const updateData: Record<string, any> = {
                    role: role,
                    full_name: formData.full_name,
                    phone: formData.mobile_number,
                    password_hash: passwordHash,
                    status: 'active',
                    is_approved: true,
                    onboarding_status: 'completed',
                    updated_at: new Date().toISOString(),
                    ...(role === 'owner' && {
                        company_name: formData.company_name,
                        pan_number: formData.pan_number,
                        gst_number: formData.gst_number,
                        bank_account_number: formData.bank_account_number,
                        bank_ifsc: formData.bank_ifsc,
                        business_documents: formData.business_documents
                    }),
                    ...(role === 'buyer' && {
                        preferred_city: formData.preferred_city,
                        budget_range: formData.budget_range
                    })
                };

                console.log('📤 Updating client with data:', updateData);

                const updateResult = await supabase
                    .from('clients')
                    .update(updateData)
                    .eq('id', userId);

                error = updateResult.error;

                if (!error) {
                    console.log('✅ Client updated successfully');
                }
            } else {
                // New user - INSERT as before
                userId = Crypto.randomUUID();
                console.log('➕ New client (direct registration) - INSERTING client:', userId);

                const clientData: Record<string, any> = {
                    id: userId,
                    role: role,
                    full_name: formData.full_name,
                    email: formData.email,
                    phone: formData.mobile_number,
                    password_hash: passwordHash,
                    status: 'active',
                    is_approved: true,
                    onboarding_status: 'completed',
                    created_at: new Date().toISOString(),
                    updated_at: new Date().toISOString(),
                    ...(role === 'owner' && {
                        company_name: formData.company_name,
                        pan_number: formData.pan_number,
                        gst_number: formData.gst_number,
                        bank_account_number: formData.bank_account_number,
                        bank_ifsc: formData.bank_ifsc,
                        business_documents: formData.business_documents
                    }),
                    ...(role === 'buyer' && {
                        preferred_city: formData.preferred_city,
                        budget_range: formData.budget_range
                    })
                };

                console.log('📤 Inserting client with data:', clientData);

                const insertResult = await supabase.from('clients').insert([clientData]);
                error = insertResult.error;

                if (!error) {
                    console.log('✅ New client created successfully');
                }
            }

            if (error) throw error;

            Alert.alert('Success', 'Account created successfully!', [
                {
                    text: 'OK',
                    onPress: () => {
                        navigation.replace('login'); // Redirect to Login as requested
                    }
                }
            ]);
        } catch (error: any) {
            console.error(error);
            if (error?.code === '23505') {
                Alert.alert('Registration Failed', 'An account with this email or phone number already exists. Please go back to log in instead.');
            } else {
                Alert.alert('Error', 'Signup failed. Please try again.');
            }
        } finally {
            setLoading(false);
        }
    };



    const totalSteps = 3;
    const stepLabels = ['Contact Info', role === 'owner' ? 'Business Details' : 'Personal Details', 'Account Security'];

    const handleBack = () => {
        if (step > 1) {
            setStep(step - 1);
        } else {
            navigation.goBack();
        }
    };

    useEffect(() => {
        const showSub = Keyboard.addListener('keyboardDidShow', () => setIsKeyboardVisible(true));
        const hideSub = Keyboard.addListener('keyboardDidHide', () => setIsKeyboardVisible(false));

        return () => {
            showSub.remove();
            hideSub.remove();
        };
    }, []);

    useEffect(() => {
        setIsScrolled(false);
    }, [step]);

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar style="dark" />
            {step === 1 && !isScrolled && !isKeyboardVisible && (
                <TouchableOpacity onPress={handleBack} style={styles.backButtonTop} activeOpacity={0.85}>
                    <Ionicons name="return-up-back" size={24} color={DARK_GREEN} />
                </TouchableOpacity>
            )}
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={{ flex: 1 }}
            >

                <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.scroll}
                    scrollEventThrottle={16}
                    onScroll={(event) => {
                        const yOffset = event.nativeEvent.contentOffset.y;
                        setIsScrolled(yOffset > 8);
                    }}
                >
                    {/* Logo Section */}
                    <View style={styles.logoContainer}>
                        <Image
                            source={require('@/assets/images/Maxpine_logo.png')}
                            style={styles.logo}
                            resizeMode="contain"
                        />
                    </View>
                    <Text style={styles.welcomeText}>Create your account</Text>
                    <Text style={styles.subText}>Fill in the details below to get started</Text>

                    {/* Progress Bar */}
                    <View style={styles.stepperContainer}>
                        <View style={styles.stepperHeader}>
                            <Text style={styles.stepLabel}>Step {step} of {totalSteps}</Text>
                            <Text style={styles.stepName}>{stepLabels[step - 1]}</Text>
                        </View>
                        <View style={styles.stepperSteps}>
                            {Array.from({ length: totalSteps }, (_, i) => {
                                const stepNum = i + 1;
                                const isActive = stepNum === step;
                                const isCompleted = stepNum < step;
                                return (
                                    <View key={stepNum} style={styles.stepWrapper}>
                                        <View style={[styles.stepCircle, isActive && styles.stepCircleActive, isCompleted && styles.stepCircleCompleted]}>
                                            <Text style={[styles.stepNumber, (isActive || isCompleted) && styles.stepNumberActive]}>{stepNum}</Text>
                                        </View>
                                        {stepNum < totalSteps && <View style={[styles.stepLine, isCompleted && styles.stepLineCompleted]} />}
                                    </View>
                                );
                            })}
                        </View>
                    </View>

                    {/* Step 1: Contact Info */}
                    {step === 1 && (
                        <>
                            <InputField
                                label="Full Name *"
                                icon="person-outline"
                                value={formData.full_name}
                                onChange={(v: string) => updateField('full_name', v.replace(/[^A-Za-z\s]/g, ''))}
                                placeholder="e.g. John Doe"
                                maxLength={50}
                            />

                            <View style={styles.inputContainer}>
                                <View style={styles.labelRow}>
                                    <Text style={styles.label}>Mobile Number *</Text>
                                    <Text style={styles.charCount}>{formData.mobile_number.length}/10</Text>
                                </View>
                                <View style={styles.inputWrapper}>
                                    <Ionicons name="call-outline" size={20} color={THEME_GREEN} style={styles.inputIcon} />
                                    <TextInput
                                        style={styles.input}
                                        value={formData.mobile_number}
                                        onChangeText={(v: string) => updateField('mobile_number', v.replace(/[^0-9]/g, ''))}
                                        placeholder="Enter 10-digit number"
                                        placeholderTextColor="#999"
                                        keyboardType="phone-pad"
                                        maxLength={10}
                                    />
                                </View>
                            </View>

                            <InputField
                                label="Email Address *"
                                icon="mail-outline"
                                value={formData.email}
                                   onChange={(v: string) => updateField('email', v.trim())}
                                placeholder="john@example.com"
                                keyboardType="email-address"
                                maxLength={50}
                            />
                        </>
                    )}

                    {/* Step 2: Role Specific Info */}
                    {step === 2 && role === 'owner' && (
                        <>
                            <InputField
                                label="Company Name (Optional)"
                                icon="business-outline"
                                value={formData.company_name}
                                onChange={(v: string) => updateField('company_name', v)}
                                placeholder="e.g. Maxpine Technologies"
                                maxLength={50}
                            />
                            <InputField
                                label="PAN Card Number *"
                                icon="card-outline"
                                value={formData.pan_number}
                                onChange={(v: string) => updateField('pan_number', v.toUpperCase())}
                                placeholder="ABCDE1234F"
                                maxLength={10}
                            />
                            <InputField
                                label="GST Number (Optional)"
                                icon="document-text-outline"
                                value={formData.gst_number}
                                onChange={(v: string) => updateField('gst_number', v.toUpperCase())}
                                placeholder="e.g. 22AAAAA0000A1Z5"
                                maxLength={15}
                            />
                            <InputField
                                label="Bank Account Number (Optional)"
                                icon="wallet-outline"
                                value={formData.bank_account_number}
                                onChange={(v: string) => updateField('bank_account_number', v.replace(/[^0-9]/g, ''))}
                                placeholder="e.g. 123456789012"
                                keyboardType="numeric"
                                maxLength={18}
                            />
                            <InputField
                                label="Bank IFSC Code (Optional)"
                                icon="code-working-outline"
                                value={formData.bank_ifsc}
                                onChange={(v: string) => updateField('bank_ifsc', v.toUpperCase())}
                                placeholder="e.g. SBIN0001234"
                                maxLength={11}
                            />
                            <View style={styles.inputContainer}>
                                <Text style={styles.label}>Business Documents (Optional)</Text>
                                <TouchableOpacity
                                    style={styles.uploadBox}
                                    onPress={handleDocumentUpload}
                                >
                                    <Ionicons name="document-attach-outline" size={24} color={THEME_GREEN} />
                                    <Text style={styles.uploadText} numberOfLines={1} ellipsizeMode="middle">
                                        {formData.business_documents_name || 'Tap to Upload Documents'}
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        </>
                    )}

                    {step === 2 && role === 'buyer' && (
                        <>
                            <InputField
                                label="Preferred City (Optional)"
                                icon="location-outline"
                                value={formData.preferred_city}
                                onChange={(v: string) => updateField('preferred_city', v)}
                                placeholder="e.g. Mumbai"
                            />
                            <InputField
                                label="Budget Range (Optional)"
                                icon="cash-outline"
                                value={formData.budget_range}
                                onChange={(v: string) => updateField('budget_range', v)}
                                placeholder="e.g. 50L - 1Cr"
                            />
                        </>
                    )}

                    {/* Step 3: Password & Confirmation */}
                    {step === 3 && (
                        <>
                            <InputField
                                label="Password *"
                                icon="lock-closed-outline"
                                value={formData.password}
                                onChange={(v: string) => updateField('password', v)}
                                placeholder="Minimum 8 characters"
                                secureTextEntry={!showPassword}
                                showSecureToggle
                                onToggleSecure={() => setShowPassword((prev) => !prev)}
                                secureVisible={showPassword}
                                maxLength={20}
                            />

                            <View style={styles.passwordStrengthTrack}>
                                <View
                                    style={[
                                        styles.passwordStrengthFill,
                                        {
                                            width: passwordStrength.width,
                                            backgroundColor: passwordStrength.color,
                                        },
                                    ]}
                                />
                            </View>
                            <Text style={[styles.passwordStrengthText, { color: passwordStrength.color }]}>
                                {passwordStrength.label}
                            </Text>

                            <InputField
                                label="Confirm Password *"
                                icon="lock-closed-outline"
                                value={formData.confirm_password}
                                onChange={(v: string) => updateField('confirm_password', v)}
                                placeholder="Repeat your password"
                                secureTextEntry={!showConfirmPassword}
                                showSecureToggle
                                onToggleSecure={() => setShowConfirmPassword((prev) => !prev)}
                                secureVisible={showConfirmPassword}
                                maxLength={20}
                            />

                            {formData.password && formData.confirm_password && formData.password !== formData.confirm_password && (
                                <Text style={styles.errorText}>Passwords do not match</Text>
                            )}

                            <View style={styles.termsContainer}>
                                <Text style={styles.termsText}>
                                    By signing up, you agree to our <Text style={styles.link}>Terms of Service</Text> and <Text style={styles.link}>Privacy Policy</Text>
                                </Text>
                            </View>
                        </>
                    )}

                    <View style={styles.navigationContainer}>
                        {step > 1 && (
                            <TouchableOpacity style={styles.backButton} onPress={() => setStep(step - 1)}>
                                <Text style={styles.backButtonText}>Back</Text>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity
                            style={[styles.nextButton, loading && { opacity: 0.7 }]}
                            onPress={handleNextStep}
                            disabled={loading}
                        >
                            {loading ? <ActivityIndicator color="white" /> : <Text style={styles.nextButtonText}>{step === 3 ? 'Create Account' : 'Next'}</Text>}
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>

        </SafeAreaView>
    );
}

const InputField = ({
    label,
    icon,
    value,
    onChange,
    placeholder,
    secureTextEntry,
    keyboardType,
    maxLength,
    showSecureToggle,
    onToggleSecure,
    secureVisible,
}: any) => (
    <View style={styles.inputContainer}>
        <View style={styles.labelRow}>
            <Text style={styles.label}>{label}</Text>
            {!!maxLength && <Text style={styles.charCount}>{value?.length || 0}/{maxLength}</Text>}
        </View>
        <View style={styles.inputWrapper}>
            <Ionicons name={icon} size={20} color={THEME_GREEN} style={styles.inputIcon} />
            <TextInput
                key={`input-${secureTextEntry}`}
                style={styles.input}
                value={value}
                onChangeText={onChange}
                placeholder={placeholder}
                placeholderTextColor="#999"
                secureTextEntry={secureTextEntry}
                keyboardType={keyboardType}
                maxLength={maxLength}
            />
            {showSecureToggle && (
                <Pressable
                    hitSlop={25}
                    onPressIn={() => {
                        onToggleSecure();
                    }}
                    style={({ pressed }) => ({ opacity: pressed ? 0.4 : 1, padding: 12, justifyContent: 'center', alignItems: 'center', marginRight: -4 })}
                >
                    <Ionicons
                        name={secureVisible ? 'eye-off-outline' : 'eye-outline'}
                        size={22}
                        color={THEME_GREEN}
                        pointerEvents="none"
                    />
                </Pressable>
            )}
        </View>
    </View>
);

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#FAFAFA',
    },
    backButtonTop: {
        position: 'absolute',
        top: 50,
        left: 16,
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: 'white',
        borderWidth: 1,
        borderColor: '#D8F1EA',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 50,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 10,
        elevation: 10,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingTop: Platform.OS === 'android' ? 40 : 10,
        paddingBottom: 15,
        backgroundColor: 'white',
        borderBottomWidth: 1,
        borderBottomColor: '#f0f0f0',
    },
    backBtn: {
        padding: 5,
        marginLeft: -5,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: DARK_GREEN,
    },
    scroll: {
        paddingTop: 114,
        padding: 25,
    },
    welcomeText: {
        fontSize: 24,
        fontWeight: 'bold',
        color: DARK_GREEN,
        marginBottom: 8,
        textAlign: 'center',
    },
    logoContainer: {
        width: '100%',
        height: 100,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 5,
    },
    logo: {
        width: 250,
        height: 100,
        resizeMode: 'contain',
    },
    subText: {
        fontSize: 15,
        color: '#556B2F', // Olive green for subtitle
        marginBottom: 20,
        textAlign: 'center',
    },
    stepperContainer: {
        marginBottom: 25,
    },
    stepperHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    stepLabel: {
        fontSize: 14,
        fontWeight: 'bold',
        color: DARK_GREEN,
    },
    stepName: {
        fontSize: 14,
        color: '#666',
    },
    stepperSteps: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        width: 180,
        alignSelf: 'center',
    },
    stepWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    stepCircle: {
        width: 38,
        height: 38,
        borderRadius: 19,
        borderWidth: 2,
        borderColor: '#E8F5E9',
        backgroundColor: '#fff',
        justifyContent: 'center',
        alignItems: 'center',
    },
    stepCircleActive: {
        borderColor: THEME_GREEN,
        backgroundColor: THEME_GREEN,
    },
    stepCircleCompleted: {
        borderColor: THEME_GREEN,
        backgroundColor: THEME_GREEN,
    },
    stepNumber: {
        fontSize: 12,
        fontWeight: 'bold',
        color: '#999',
    },
    stepNumberActive: {
        color: '#fff',
    },
    stepLine: {
        height: 2,
        backgroundColor: '#E8F5E9',
        marginHorizontal: 2,
        width: 28,
    },
    stepLineCompleted: {
        backgroundColor: THEME_GREEN,
    },
    inputContainer: {
        marginBottom: 20,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        color: DARK_GREEN,
    },
    labelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    charCount: {
        fontSize: 11,
        color: '#888',
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: '#E8F5E9',
        borderRadius: 12,
        paddingHorizontal: 12,
        height: 55,
        backgroundColor: 'white',
    },
    inputIcon: {
        marginRight: 10,
    },
    input: {
        flex: 1,
        fontSize: 16,
        color: '#333',
    },
    passwordToggleBtn: {
        width: 28,
        height: 28,
        justifyContent: 'center',
        alignItems: 'center',
    },
    errorText: {
        color: '#E74C3C',
        fontSize: 12,
        fontWeight: '500',
        marginTop: 6,
        marginBottom: 12,
    },
    passwordStrengthTrack: {
        marginTop: -10,
        marginBottom: 6,
        height: 6,
        borderRadius: 6,
        backgroundColor: '#E8F5E9',
        overflow: 'hidden',
    },
    passwordStrengthFill: {
        height: '100%',
        borderRadius: 6,
    },
    passwordStrengthText: {
        fontSize: 12,
        fontWeight: '600',
        marginBottom: 12,
    },
    verifyBtn: {
        alignSelf: 'flex-end',
        marginTop: 6,
    },
    verifyText: {
        color: THEME_GREEN,
        fontSize: 13,
        fontWeight: 'bold',
    },
    termsContainer: {
        marginTop: 10,
        marginBottom: 30,
    },
    termsText: {
        fontSize: 13,
        color: '#888',
        lineHeight: 18,
        textAlign: 'center',
    },
    link: {
        color: THEME_GREEN,
        fontWeight: '600',
    },
    navigationContainer: {
        flexDirection: 'row',
        width: '100%',
        maxWidth: 400,
        alignSelf: 'center',
        alignItems: 'center',
        gap: 15,
        marginTop: 10,
    },
    backButton: {
        flex: 1,
        height: 55,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: THEME_GREEN,
    },
    backButtonText: {
        color: THEME_GREEN,
        fontSize: 16,
        fontWeight: 'bold',
    },
    nextButton: {
        flex: 2,
        backgroundColor: THEME_GREEN,
        height: 55,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: THEME_GREEN,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 5,
        elevation: 3,
    },
    nextButtonText: {
        color: 'white',
        fontSize: 18,
        fontWeight: 'bold',
    },
    modalOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 25,
    },
    modalContent: {
        width: '100%',
        backgroundColor: 'white',
        borderRadius: 20,
        padding: 30,
        alignItems: 'center',
    },
    modalTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        color: DARK_GREEN,
        marginBottom: 10,
    },

    modalSub: {
        fontSize: 14,
        color: '#666',
        marginBottom: 25,
        textAlign: 'center',
    },
    otpInput: {
        width: 200,
        fontSize: 32,
        fontWeight: 'bold',
        letterSpacing: 10,
        borderBottomWidth: 2,
        borderBottomColor: THEME_GREEN,
        paddingBottom: 5,
    },
    uploadBox: {
        borderWidth: 1.5,
        borderColor: '#E8F5E9',
        borderStyle: 'dashed',
        borderRadius: 12,
        height: 60,
        justifyContent: 'center',
        alignItems: 'center',
        flexDirection: 'row',
        backgroundColor: '#FAFAFA',
    },
    uploadText: {
        fontSize: 14,
        color: THEME_GREEN,
        fontWeight: '600',
        marginLeft: 8,
        flex: 1,
        paddingRight: 10,
    },
    dividerContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 10,
        marginBottom: 10,
    },
    divider: {
        flex: 1,
        height: 1,
        backgroundColor: '#E0E0E0',
    },
    dividerText: {
        marginHorizontal: 10,
        fontSize: 12,
        color: '#888',
    },
    googleButton: {
        backgroundColor: '#E9EEF1',
        paddingVertical: 12,
        borderRadius: 25,
        alignItems: 'center',
        marginBottom: 20,
    },
    googleIcon: {
        width: 20,
        height: 20,
    }
});
