import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { useForm } from '../components/form/useForm';
import { registerSchema } from "./register.schema";
import { supabase } from '@/src/config/supabase';
import { hashPassword } from '@/src/utils/hash';
import * as Crypto from 'expo-crypto';

import { useState, useEffect } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Alert,
  Modal,
} from 'react-native';
import { Ionicons, Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { COLORS as baseColors } from '@/src/constants/theme';
const THEME_GREEN = '#1DB2A6';
const DARK_GREEN = '#1c8468';
const COLORS = { ...baseColors, primary: THEME_GREEN };

type Props = {
  onBack?: () => void;
  onLogin?: () => void;
  onSignupSuccess?: () => void;
  agentStatus?: 'independent' | 'channel';
  userData?: {
    name?: string;
    email?: string;
    id?: string;
  };
};

export default function RegisterScreen({ onBack, onLogin, onSignupSuccess, agentStatus, userData }: Props) {
  const [currentStep, setCurrentStep] = useState(1);
  const [isScrolled, setIsScrolled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [showDobPicker, setShowDobPicker] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [signupSuccess, setSignupSuccess] = useState(false);
  const [permissions, setPermissions] = useState({
    leadManagement: false,
    dealManagement: false,
    platformIntegrations: false,
    ruleManagement: false,
    teamManagement: false,
  });

  console.log('📥 [REGISTER] Received user data:', userData);
  console.log('📥 [REGISTER] Agent status:', agentStatus);



  const totalSteps = 4;
  const stepLabels = [
    'Contact Info',
    'Address Info',
    'Document Upload',
    'Banking Details',
  ];

  const errorStyle = {
    color: 'red',
    fontSize: 12,
    marginTop: 4,
  };


  const pickProfileImage = async () => {
    const permissionResult =
      await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permissionResult.granted) {
      alert('Permission required to access gallery');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });

    if (!result.canceled) {
      handleChange('profilePic', result.assets[0].uri);
    }
  };
  const formatDOB = (date: Date) => {
    const day = `${date.getDate()}`.padStart(2, '0');
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const year = date.getFullYear();
    return `${day}-${month}-${year}`;
  };

  const getDobPickerDate = () => {
    const [day, month, year] = (values.dob || '').split('-');
    if (day && month && year) {
      const parsedDate = new Date(Number(year), Number(month) - 1, Number(day));
      if (!Number.isNaN(parsedDate.getTime())) {
        return parsedDate;
      }
    }
    return new Date();
  };

  const handleDobChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setShowDobPicker(false);
      setFocusedField(null);
    }

    if (selectedDate && event.type !== 'dismissed') {
      handleChange('dob', formatDOB(selectedDate));
    }
  };

  const convertToDBDate = (dateStr: string) => {
    if (!dateStr) return null;
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const [day, month, year] = parts;
      return `${year}-${month}-${day}`;
    }
    return dateStr;
  };

  const getPasswordStrength = (password: string) => {
    if (!password) {
      return {
        label: 'Password strength: N/A',
        color: COLORS.textLight,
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


  const {
    values,
    errors,
    handleChange,
  } = useForm(registerSchema);

  const passwordStrength = getPasswordStrength(values.password || '');

  // Pre-fill agentStatus if provided as prop
  useEffect(() => {
    if (agentStatus) {
      handleChange('agentStatus', agentStatus);
    }
  }, [agentStatus, handleChange]);

  // Pre-fill name and email from Google data if available
  useEffect(() => {
    if (userData) {
      if (userData.name) {
        handleChange('name', userData.name);
        console.log('✅ [REGISTER] Prefilled name from Google:', userData.name);
      }
      if (userData.email) {
        handleChange('email', userData.email);
        console.log('✅ [REGISTER] Prefilled email from Google:', userData.email);
      }
    }
  }, [userData, handleChange]);

  const stepFields: Record<number, string[]> = {
    1: ["name", "dob", "gender", "phone", "email"],
    2: ["address", "city", "state", "pincode"],
    3: ["panCard", "aadharCard"], // Banking is optional
    4: ["agentStatus", "password", "confirmPassword"],
  };

  const handleNext = async () => {
    const fields = stepFields[currentStep] || [];
    let valid = true;

    fields.forEach((field) => {
      const value = values[field];
      if (!value) {
        valid = false;
        handleChange(field, value || "");
      }
    });

    if (!valid) return;

    // Custom validation: confirm password must match new password
    if (currentStep === 4 && values.password !== values.confirmPassword) {
      Alert.alert('Error', 'Passwords do not match');
      return;
    }

    if (currentStep < totalSteps) {
      setCurrentStep((s) => s + 1);
    } else {
      // Final step: Submit to Supabase
      setLoading(true);
      try {
        console.log('--- Starting Sign-up Submission ---');
        console.log('Role to be assigned:', values.agentStatus === 'channel' ? 'channel_partner' : 'independent_agent');

        const passwordHash = await hashPassword(values.password);
        const mappedRole = values.agentStatus === 'channel' ? 'channel_partner' : 'independent_agent';
        const adminOrgId = '44b4924c-faa4-4e63-815d-13f359fbfc4e';
        const defaultOrganizationId = adminOrgId;

        // Check if user already exists (from Google signup)
        console.log('🔍 Checking if user already exists with email:', values.email.trim().toLowerCase());
        const { data: existingUsers, error: checkError } = await supabase
          .from('users')
          .select('id, email, google_id, onboarding_status')
          .eq('email', values.email.trim().toLowerCase())
          .limit(1);

        if (checkError) {
          console.error('❌ Error checking existing user:', checkError);
          throw checkError;
        }

        console.log('📊 Existing users found:', existingUsers?.length || 0);
        if (existingUsers && existingUsers.length > 0) {
          console.log('📋 Existing user details:', {
            id: existingUsers[0].id,
            email: existingUsers[0].email,
            hasGoogleId: !!existingUsers[0].google_id,
            onboardingStatus: existingUsers[0].onboarding_status
          });
        }

        let userId: string;
        let data: any;
        let error: any;

        if (existingUsers && existingUsers.length > 0) {
          // User exists (from Google signup) - UPDATE instead of INSERT
          userId = existingUsers[0].id;
          console.log('🔄 Existing user found - UPDATING user:', userId);
          console.log('📝 User has Google ID:', !!existingUsers[0].google_id);
          console.log('📝 Current onboarding status:', existingUsers[0].onboarding_status);
          console.log('Database Table: users (UPDATE operation)');

          const updateData = {
            name: values.name,
            phone: values.phone,
            password_hash: passwordHash,
            role: mappedRole,
            status: 'active',
            is_approved: false,
            profile_image: values.profilePic || null,
            organization_id: defaultOrganizationId,
            date_of_birth: convertToDBDate(values.dob),
            address: values.address,
            city: values.city,
            state: values.state,
            pincode: values.pincode,
            pan_number: values.panCard,
            aadhaar_number: values.aadharCard,
            bank_account_number: values.accountNumber || null,
            bank_ifsc: values.ifsc || null,
            onboarding_status: 'completed',
            updated_at: new Date().toISOString(),
          };

          console.log('📤 Payload being sent to Supabase (UPDATE):', JSON.stringify(updateData, null, 2));

          const updateResult = await supabase
            .from('users')
            .update(updateData)
            .eq('id', userId)
            .select();

          data = updateResult.data;
          error = updateResult.error;

          if (!error) {
            console.log('✅ User updated successfully');
          }
        } else {
          // New user - INSERT as before
          userId = Crypto.randomUUID();
          console.log('➕ New user (direct registration) - INSERTING user:', userId);
          console.log('Database Table: users (INSERT operation)');

          const userData = {
            id: userId,
            name: values.name,
            email: values.email.trim().toLowerCase(),
            phone: values.phone,
            password_hash: passwordHash,
            role: mappedRole,
            status: 'active',
            is_approved: false,
            profile_image: values.profilePic || null,
            organization_id: defaultOrganizationId,
            date_of_birth: convertToDBDate(values.dob),
            address: values.address,
            city: values.city,
            state: values.state,
            pincode: values.pincode,
            pan_number: values.panCard,
            aadhaar_number: values.aadharCard,
            bank_account_number: values.accountNumber || null,
            bank_ifsc: values.ifsc || null,
            onboarding_status: 'completed',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };

          console.log('📤 Payload being sent to Supabase (INSERT):', JSON.stringify(userData, null, 2));

          const insertResult = await supabase
            .from('users')
            .insert([userData])
            .select();

          data = insertResult.data;
          error = insertResult.error;

          if (!error) {
            console.log('✅ New user created successfully');
          }
        }

        if (error) {
          console.error('Supabase Error Details:', error);
          if (error.code === '23505') {
            throw new Error('Email already registered');
          }
          throw error;
        }

        console.log('Submission Successful! Response Data:', data);
        console.log('--- End of Sign-up Submission ---');

        const createdUser = Array.isArray(data) ? data[0] : null;
        if (createdUser?.organization_id == null) {
          const { error: orgUpdateError } = await supabase
            .from('users')
            .update({ organization_id: defaultOrganizationId })
            .eq('id', userId);

          if (orgUpdateError) {
            console.error('[Register] Failed to set organization_id:', orgUpdateError);
          }
        }

        if (mappedRole === 'channel_partner') {
          try {
            const notificationsTable = 'notification';
            const adminUserId = '44b4924c-faa4-4e63-815d-13f359fbfc4e';
            const notificationType = 'lead_assigned';

            const notificationRow = {
              user_id: adminUserId,
              organization_id: adminOrgId,
              title: 'New Registration Approval Request',
              body: `A new ${mappedRole.replace('_', ' ')} (${values.name}) has registered. Please approve their account.`,
              type: notificationType,
              metadata: {
                new_user_id: userId,
                role: mappedRole,
                email: values.email.trim().toLowerCase(),
              },
              created_at: new Date().toISOString(),
            };

            console.log('[Notification] Sending to admin:', notificationRow);
            const { error: notifError } = await supabase
              .from(notificationsTable)
              .insert([notificationRow]);

            if (notifError) {
              console.error('[Notification] Insert failed:', notifError);
            } else {
              console.log('[Notification] Successfully sent to admin');
            }
          } catch (error) {
            console.error('[Notification] Error in flow:', error);
          }
        }

        setSignupSuccess(true);
      } catch (error: any) {
        console.error('Registration error:', error);
        Alert.alert('Error', error.message || 'Failed to register. Please try again.');
      } finally {
        setLoading(false);
      }
    }
  };



  const handleBack = () => {
    if (currentStep > 1) setCurrentStep((s) => s - 1);
    else onBack?.();
  };

  useEffect(() => {
    // Reset floating back button visibility when step changes.
    setIsScrolled(false);
  }, [currentStep]);

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <>
            {/* PROFILE PICTURE */}
            <View style={styles.inputContainer}>
              <Text style={styles.fieldLabel}>Profile Picture</Text>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={pickProfileImage}
              >
                <View style={styles.inputWrapper}>
                  <Feather
                    name="upload"
                    size={20}
                    color={COLORS.textLight}
                    style={styles.inputIcon}
                  />

                  {values.profilePic ? (
                    <Text
                      numberOfLines={1}
                      style={[styles.input, { paddingTop: 14 }]}
                    >
                      {values.profilePic.split('/').pop()}
                    </Text>
                  ) : (
                    <Text
                      style={[
                        styles.input,
                        { paddingTop: 14, color: COLORS.textLighter },
                      ]}
                    >
                      Upload profile picture
                    </Text>
                  )}

                  <Feather name="image" size={16} color={COLORS.textLighter} />
                </View>
              </TouchableOpacity>
            </View>
            {/* NAME */}
            <View style={styles.inputContainer}>
              <Text style={styles.fieldLabel}>Full Name <Text style={{ color: COLORS.text }}>*</Text></Text>
              <View
                style={[
                  styles.inputWrapper,
                  focusedField === 'name' && styles.inputWrapperFocused,
                ]}
              >
                <Ionicons
                  name="person-outline"
                  size={20}
                  color={
                    focusedField === 'name'
                      ? COLORS.primary
                      : COLORS.textLight
                  }
                  style={styles.inputIcon}
                />

                <TextInput
                  style={styles.input}
                  placeholder="Name"
                  maxLength={20}
                  value={values.name}
                  onFocus={() => setFocusedField('name')}
                  onBlur={() => setFocusedField(null)}
                  onChangeText={(t) =>
                    handleChange('name', t.replace(/[^A-Za-z\s]/g, ''))
                  }

                  placeholderTextColor={COLORS.textLighter}
                />
              </View>
              {errors.name && <Text style={errorStyle}>{errors.name}</Text>}


            </View>

            {/* DATE OF BIRTH – DD-MM-YYYY */}
            <View style={styles.inputContainer}>
              <View style={styles.labelRow}>
                <Text style={styles.fieldLabel}>Date of Birth <Text style={{ color: COLORS.text }}>*</Text></Text>
                <Text style={styles.charCount}>{values.dob.length}/10</Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => {
                  setFocusedField('dob');
                  setShowDobPicker(true);
                }}
              >
                <View
                  style={[
                    styles.inputWrapper,
                    focusedField === 'dob' && styles.inputWrapperFocused,
                  ]}
                >
                  <Ionicons
                    name="calendar-outline"
                    size={20}
                    color={
                      focusedField === 'dob'
                        ? COLORS.primary
                        : COLORS.textLight
                    }
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={styles.input}
                    placeholder="DD-MM-YYYY"
                    value={values.dob}
                    editable={false}
                    maxLength={10}
                    placeholderTextColor={COLORS.textLighter}
                  />
                </View>
              </TouchableOpacity>
              {showDobPicker && (
                <DateTimePicker
                  value={getDobPickerDate()}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  maximumDate={new Date()}
                  onChange={handleDobChange}
                />
              )}
              {errors.dob && <Text style={errorStyle}>{errors.dob}</Text>}


            </View>

            {/* GENDER – SINGLE ROW */}
            <View style={styles.inputContainer}>
              <Text style={styles.fieldLabel}>Gender <Text style={{ color: COLORS.text }}>*</Text></Text>

              <View style={styles.genderRow}>
                {['Male', 'Female', 'Others'].map((item) => {
                  const selected = values.gender === item;

                  return (
                    <TouchableOpacity
                      key={item}
                      style={[
                        styles.genderOption,
                        selected && styles.genderOptionActive,
                      ]}
                      onPress={() => handleChange('gender', item)}
                      activeOpacity={0.8}
                    >
                      <Text
                        style={[
                          styles.genderText,
                          selected && styles.genderTextActive,
                        ]}
                      >
                        {item}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
              {errors.gender && <Text style={errorStyle}>{errors.gender}</Text>}

            </View>


            <View style={styles.inputContainer}>
              <View style={styles.labelRow}>
                <Text style={styles.fieldLabel}>Phone Number <Text style={{ color: COLORS.text }}>*</Text></Text>
                <Text style={styles.charCount}>{values.phone.length}/10</Text>
              </View>
              <View
                style={[
                  styles.inputWrapper,
                  focusedField === 'phone' && styles.inputWrapperFocused,
                ]}
              >
                <Feather name="phone" size={20} color={
                  focusedField === 'phone'
                    ? COLORS.primary
                    : COLORS.textLight
                } style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Phone"
                  maxLength={10}
                  onFocus={() => setFocusedField('phone')}
                  onBlur={() => setFocusedField(null)}
                  keyboardType="phone-pad"
                  value={values.phone}
                  onChangeText={(t) =>
                    handleChange('phone', t.replace(/[^0-9]/g, ''))
                  }

                  placeholderTextColor={COLORS.textLighter}
                />
              </View>
              {errors.phone && <Text style={errorStyle}>{errors.phone}</Text>}


            </View>

            <View style={styles.inputContainer}>
              <View style={styles.labelRow}>
                <Text style={styles.fieldLabel}>Email <Text style={{ color: COLORS.text }}>*</Text></Text>
                <Text style={styles.charCount}>{values.email.length}/50</Text>
              </View>
              <View
                style={[
                  styles.inputWrapper,
                  focusedField === 'email' && styles.inputWrapperFocused,
                ]}
              >
                <Feather name="mail" size={20} color={
                  focusedField === 'email'
                    ? COLORS.primary
                    : COLORS.textLight
                } style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Email"
                  maxLength={50}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField(null)}
                  keyboardType="email-address"
                  value={values.email}
                  onChangeText={(t) => handleChange('email', t)}
                  placeholderTextColor={COLORS.textLighter}
                />
              </View>
              {errors.email && <Text style={errorStyle}>{errors.email}</Text>}


            </View>
          </>
        );

      case 2:
        return (
          <>
            <View style={styles.inputContainer}>
              <View style={styles.labelRow}>
                <Text style={styles.fieldLabel}>Full Address <Text style={{ color: COLORS.text }}>*</Text></Text>
                <Text style={styles.charCount}>{values.address.length}/70</Text>
              </View>
              <View
                style={[
                  styles.inputWrapper,
                  focusedField === 'address' && styles.inputWrapperFocused,
                ]}
              >
                <Ionicons name="location-outline" size={20} color={
                  focusedField === 'address'
                    ? COLORS.primary
                    : COLORS.textLight
                } style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="House No, Street, Area"
                  value={values.address}
                  maxLength={70}
                  onFocus={() => setFocusedField('address')}
                  onBlur={() => setFocusedField(null)}
                  onChangeText={(t) => handleChange('address', t)}
                  placeholderTextColor={COLORS.textLighter}
                />
              </View>
              {errors.address && <Text style={errorStyle}>{errors.address}</Text>}


            </View>

            <View style={styles.inputContainer}>
              <View style={styles.labelRow}>
                <Text style={styles.fieldLabel}>City <Text style={{ color: COLORS.text }}>*</Text></Text>
                <Text style={styles.charCount}>{values.city.length}/20</Text>
              </View>
              <View
                style={[
                  styles.inputWrapper,
                  focusedField === 'city' && styles.inputWrapperFocused,
                ]}
              >
                <Ionicons name="business-outline" size={20} color={
                  focusedField === 'city'
                    ? COLORS.primary
                    : COLORS.textLight
                } style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="City"
                  maxLength={20}
                  onFocus={() => setFocusedField('city')}
                  onBlur={() => setFocusedField(null)}
                  value={values.city}
                  onChangeText={(t) => handleChange('city', t)}
                  placeholderTextColor={COLORS.textLighter}
                />
              </View>
              {errors.city && <Text style={errorStyle}>{errors.city}</Text>}

            </View>

            <View style={styles.inputContainer}>
              <View style={styles.labelRow}>
                <Text style={styles.fieldLabel}>State <Text style={{ color: COLORS.text }}>*</Text></Text>
                <Text style={styles.charCount}>{values.state.length}/28</Text>
              </View>
              <View
                style={[
                  styles.inputWrapper,
                  focusedField === 'state' && styles.inputWrapperFocused,
                ]}
              >
                <Ionicons name="map-outline" size={20} color={
                  focusedField === 'state'
                    ? COLORS.primary
                    : COLORS.textLight
                } style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="State"
                  maxLength={28}
                  onFocus={() => setFocusedField('state')}
                  onBlur={() => setFocusedField(null)}
                  value={values.state}
                  onChangeText={(t) => handleChange('state', t)}
                  placeholderTextColor={COLORS.textLighter}
                />
              </View>
              {errors.state && <Text style={errorStyle}>{errors.state}</Text>}


            </View>

            <View style={styles.inputContainer}>
              <View style={styles.labelRow}>
                <Text style={styles.fieldLabel}>Pin Code <Text style={{ color: COLORS.text }}>*</Text></Text>
                <Text style={styles.charCount}>{values.pincode.length}/6</Text>
              </View>
              <View
                style={[
                  styles.inputWrapper,
                  focusedField === 'pincode' && styles.inputWrapperFocused,
                ]}
              >
                <Ionicons name="pin-outline" size={20} color={
                  focusedField === 'pincode'
                    ? COLORS.primary
                    : COLORS.textLight
                } style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Pincode"
                  maxLength={6}
                  keyboardType="numeric"
                  onFocus={() => setFocusedField('pincode')}
                  onBlur={() => setFocusedField(null)}
                  value={values.pincode}
                  onChangeText={(t) =>
                    handleChange('pincode', t.replace(/[^0-9]/g, ''))
                  }

                  placeholderTextColor={COLORS.textLighter}
                />
              </View>
              {errors.pincode && <Text style={errorStyle}>{errors.pincode}</Text>}


            </View>
          </>
        );

      case 3:
        return (
          <>
            {/* PAN CARD */}
            <View style={styles.inputContainer}>
              <View style={styles.labelRow}>
                <Text style={styles.fieldLabel}>PAN Card Number <Text style={{ color: COLORS.text }}>*</Text></Text>
                <Text style={styles.charCount}>{values.panCard.length}/10</Text>
              </View>
              <View
                style={[
                  styles.inputWrapper,
                  focusedField === 'panCard' && styles.inputWrapperFocused,
                ]}
              >
                <Ionicons
                  name="card-outline"
                  size={20}
                  color={
                    focusedField === 'panCard'
                      ? COLORS.primary
                      : COLORS.textLight
                  }
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder="ABCDE1234F"
                  value={values.panCard}
                  onFocus={() => setFocusedField('panCard')}
                  onBlur={() => setFocusedField(null)}
                  onChangeText={(t) =>
                    handleChange('panCard', t.toUpperCase())
                  }
                  autoCapitalize="characters"
                  maxLength={10}
                  placeholderTextColor={COLORS.textLighter}
                />
              </View>
              {errors.panCard && <Text style={errorStyle}>{errors.panCard}</Text>}

            </View>

            {/* AADHAR CARD */}
            <View style={styles.inputContainer}>
              <View style={styles.labelRow}>
                <Text style={styles.fieldLabel}>Aadhar Card Number <Text style={{ color: COLORS.text }}>*</Text></Text>
                <Text style={styles.charCount}>{values.aadharCard.length}/12</Text>
              </View>
              <View
                style={[
                  styles.inputWrapper,
                  focusedField === 'aadharCard' && styles.inputWrapperFocused,
                ]}
              >
                <Ionicons
                  name="id-card-outline"
                  size={20}
                  color={
                    focusedField === 'aadharCard'
                      ? COLORS.primary
                      : COLORS.textLight
                  }
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.input}
                  placeholder="1234 5678 9012"
                  value={values.aadharCard}
                  onFocus={() => setFocusedField('aadharCard')}
                  onBlur={() => setFocusedField(null)}
                  onChangeText={(t) =>
                    handleChange('aadharCard', t.replace(/[^0-9]/g, ''))
                  }
                  keyboardType="number-pad"
                  maxLength={12}
                  placeholderTextColor={COLORS.textLighter}
                />
              </View>
              {errors.aadharCard && <Text style={errorStyle}>{errors.aadharCard}</Text>}


            </View>
            <View style={styles.inputContainer}>
              <View style={styles.labelRow}>
                <Text style={styles.fieldLabel}>Bank Holder Name (Optional)</Text>
                <Text style={styles.charCount}>{values.bankName.length}/30</Text>
              </View>
              <View
                style={[
                  styles.inputWrapper,
                  focusedField === 'bankName' && styles.inputWrapperFocused,
                ]}
              >
                <Ionicons name="person-outline" size={20} color={
                  focusedField === 'bankName'
                    ? COLORS.primary
                    : COLORS.textLight
                } style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="Name"
                  maxLength={30}
                  onFocus={() => setFocusedField('bankName')}
                  onBlur={() => setFocusedField(null)}
                  value={values.bankName}
                  onChangeText={(t) =>
                    handleChange('bankName', t.replace(/[^A-Za-z\s]/g, ''))
                  }

                  placeholderTextColor={COLORS.textLighter}
                />
              </View>
              {errors.bankName && <Text style={errorStyle}>{errors.bankName}</Text>}

            </View>

            <View style={styles.inputContainer}>
              <View style={styles.labelRow}>
                <Text style={styles.fieldLabel}>Bank Account Number (Optional)</Text>
                <Text style={styles.charCount}>{values.accountNumber.length}/18</Text>
              </View>
              <View
                style={[
                  styles.inputWrapper,
                  focusedField === 'accountNumber' && styles.inputWrapperFocused,
                ]}
              >
                <Ionicons name="card-outline" size={20} color={
                  focusedField === 'accountNumber'
                    ? COLORS.primary
                    : COLORS.textLight
                } style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="00000000000"
                  keyboardType="numeric"
                  maxLength={18}
                  onFocus={() => setFocusedField('accountNumber')}
                  onBlur={() => setFocusedField(null)}
                  value={values.accountNumber}
                  onChangeText={(t) => handleChange('accountNumber', t)}
                  placeholderTextColor={COLORS.textLighter}
                />
              </View>
              {errors.accountNumber && <Text style={errorStyle}>{errors.accountNumber}</Text>}


            </View>

            <View style={styles.inputContainer}>
              <View style={styles.labelRow}>
                <Text style={styles.fieldLabel}>IFSC Code (Optional)</Text>
                <Text style={styles.charCount}>{values.ifsc.length}/15</Text>
              </View>
              <View
                style={[
                  styles.inputWrapper,
                  focusedField === 'ifsc' && styles.inputWrapperFocused,
                ]}
              >
                <Ionicons name="code-slash-outline" size={20} color={
                  focusedField === 'ifsc'
                    ? COLORS.primary
                    : COLORS.textLight
                } style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  placeholder="UCIC000ICICI"
                  maxLength={15}
                  value={values.ifsc}
                  onFocus={() => setFocusedField('ifsc')}
                  onBlur={() => setFocusedField(null)}
                  onChangeText={(t) => handleChange('ifsc', t)}
                  autoCapitalize="characters"
                  placeholderTextColor={COLORS.textLighter}
                />
              </View>
              {errors.ifsc && <Text style={errorStyle}>{errors.ifsc}</Text>}

            </View>
          </>
        );

      case 4:
        return (
          <>
            {/* ================= CHOOSE PROFILE ================= */}
            <View style={styles.inputContainer}>
              <Text style={styles.fieldLabel}>Choose Profile <Text style={{ color: COLORS.text }}>*</Text></Text>

              <TouchableOpacity
                style={[styles.inputWrapper, agentStatus && { backgroundColor: '#f0f0f0', opacity: 0.8 }]}
                onPress={() => !agentStatus && setProfileOpen(!profileOpen)}
                activeOpacity={agentStatus ? 1 : 0.8}
                disabled={!!agentStatus}
              >
                <Text style={styles.dropdownValueText}>
                  {values.agentStatus
                    ? values.agentStatus === 'independent'
                      ? 'Independent Agent'
                      : 'Channel Partner'
                    : 'Select Profile'}
                </Text>
                {!agentStatus && (
                  <Feather
                    name={profileOpen ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={COLORS.textLighter}
                  />
                )}
              </TouchableOpacity>

              {profileOpen && (
                <View style={styles.dropdownBox}>
                  {/* Independent Agent */}
                  <TouchableOpacity
                    style={[
                      styles.dropdownItem,
                      values.agentStatus === 'independent' &&
                      styles.dropdownItemActive,
                    ]}
                    onPress={() => {
                      handleChange('agentStatus', 'independent');
                      setProfileOpen(false);
                    }}
                    activeOpacity={0.8}
                  >
                    <View>
                      <Text style={styles.dropdownText}>Independent Agent</Text>
                      <Text style={styles.dropdownSubText}>
                        Manage your own leads & deals
                      </Text>
                    </View>
                    {values.agentStatus === 'independent' && (
                      <Ionicons
                        name="checkmark-circle"
                        size={18}
                        color={COLORS.primary}
                      />
                    )}
                  </TouchableOpacity>

                  <View style={styles.dropdownDivider} />

                  {/* Channel Partner */}
                  <TouchableOpacity
                    style={[
                      styles.dropdownItem,
                      values.agentStatus === 'channel' &&
                      styles.dropdownItemActive,
                    ]}
                    onPress={() => {
                      handleChange('agentStatus', 'channel');
                      setProfileOpen(false);
                    }}
                    activeOpacity={0.8}
                  >
                    <View>
                      <Text style={styles.dropdownText}>Channel Partner</Text>
                      <Text style={styles.dropdownSubText}>
                        Access platform & team integrations
                      </Text>
                    </View>
                    {values.agentStatus === 'channel' && (
                      <Ionicons
                        name="checkmark-circle"
                        size={18}
                        color={COLORS.primary}
                      />
                    )}
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {/* ================= INDEPENDENT AGENT ================= */}
            {values.agentStatus === 'independent' && (
              <>
                <Text style={styles.sectionHeader}>
                  Independent Agent Permissions
                </Text>

                <View style={styles.checkboxRow}>
                  <Text style={styles.checkboxLabel}>Lead Management</Text>
                  <TouchableOpacity
                    onPress={() =>
                      setPermissions(p => ({
                        ...p,
                        leadManagement: !p.leadManagement,
                      }))
                    }
                  >
                    <Ionicons
                      name={
                        permissions.leadManagement
                          ? 'checkbox'
                          : 'square-outline'
                      }
                      size={24}
                      color={COLORS.primary}
                    />
                  </TouchableOpacity>
                </View>

                <View style={styles.checkboxRow}>
                  <Text style={styles.checkboxLabel}>Deal Management</Text>
                  <TouchableOpacity
                    onPress={() =>
                      setPermissions(p => ({
                        ...p,
                        dealManagement: !p.dealManagement,
                      }))
                    }
                  >
                    <Ionicons
                      name={
                        permissions.dealManagement
                          ? 'checkbox'
                          : 'square-outline'
                      }
                      size={24}
                      color={COLORS.primary}
                    />
                  </TouchableOpacity>
                </View>

                <View style={styles.checkboxRow}>
                  <Text style={styles.checkboxLabel}>Platform Integrations</Text>
                  <TouchableOpacity
                    onPress={() =>
                      setPermissions(p => ({
                        ...p,
                        platformIntegrations: !p.platformIntegrations,
                      }))
                    }
                  >
                    <Ionicons
                      name={
                        permissions.platformIntegrations
                          ? 'checkbox'
                          : 'square-outline'
                      }
                      size={24}
                      color={COLORS.primary}
                    />
                  </TouchableOpacity>
                </View>
              </>
            )}

            {/* ================= CHANNEL PARTNER ================= */}
            {values.agentStatus === 'channel' && (
              <>
                <Text style={styles.sectionHeader}>
                  Channel Partner Permissions
                </Text>

                <View style={styles.checkboxRow}>
                  <Text style={styles.checkboxLabel}>Lead Management</Text>
                  <TouchableOpacity
                    onPress={() =>
                      setPermissions(p => ({
                        ...p,
                        leadManagement: !p.leadManagement,
                      }))
                    }
                  >
                    <Ionicons
                      name={
                        permissions.leadManagement
                          ? 'checkbox'
                          : 'square-outline'
                      }
                      size={24}
                      color={COLORS.primary}
                    />
                  </TouchableOpacity>
                </View>

                <View style={styles.checkboxRow}>
                  <Text style={styles.checkboxLabel}>Deal Management</Text>
                  <TouchableOpacity
                    onPress={() =>
                      setPermissions(p => ({
                        ...p,
                        dealManagement: !p.dealManagement,
                      }))
                    }
                  >
                    <Ionicons
                      name={
                        permissions.dealManagement
                          ? 'checkbox'
                          : 'square-outline'
                      }
                      size={24}
                      color={COLORS.primary}
                    />
                  </TouchableOpacity>
                </View>

                <View style={styles.checkboxRow}>
                  <Text style={styles.checkboxLabel}>Platform Integrations</Text>
                  <TouchableOpacity
                    onPress={() =>
                      setPermissions(p => ({
                        ...p,
                        platformIntegrations: !p.platformIntegrations,
                      }))
                    }
                  >
                    <Ionicons
                      name={
                        permissions.platformIntegrations
                          ? 'checkbox'
                          : 'square-outline'
                      }
                      size={24}
                      color={COLORS.primary}
                    />
                  </TouchableOpacity>
                </View>

                <View style={styles.checkboxRow}>
                  <Text style={styles.checkboxLabel}>Rule Management</Text>
                  <TouchableOpacity
                    onPress={() =>
                      setPermissions(p => ({
                        ...p,
                        ruleManagement: !p.ruleManagement,
                      }))
                    }
                  >
                    <Ionicons
                      name={
                        permissions.ruleManagement
                          ? 'checkbox'
                          : 'square-outline'
                      }
                      size={24}
                      color={COLORS.primary}
                    />
                  </TouchableOpacity>
                </View>

                <View style={styles.checkboxRow}>
                  <Text style={styles.checkboxLabel}>Team Management</Text>
                  <TouchableOpacity
                    onPress={() =>
                      setPermissions(p => ({
                        ...p,
                        teamManagement: !p.teamManagement,
                      }))
                    }
                  >
                    <Ionicons
                      name={
                        permissions.teamManagement
                          ? 'checkbox'
                          : 'square-outline'
                      }
                      size={24}
                      color={COLORS.primary}
                    />
                  </TouchableOpacity>
                </View>


              </>
            )}

            <View style={styles.inputContainer}>
              <View style={styles.labelRow}>
                <Text style={styles.fieldLabel}>New Password <Text style={{ color: COLORS.text }}>*</Text></Text>
                <Text style={styles.charCount}>{values.password.length}/12</Text>
              </View>
              <View
                style={[
                  styles.inputWrapper,
                  focusedField === 'password' && styles.inputWrapperFocused,
                ]}
              >
                <Feather name="key" size={20} color={
                  focusedField === 'password'
                    ? COLORS.primary
                    : COLORS.textLight
                } style={styles.inputIcon} />
                <TextInput
                  key={`password-${showPassword}`}
                  style={styles.input}
                  placeholder="********"
                  secureTextEntry={!showPassword}
                  value={values.password}
                  onFocus={() => setFocusedField('password')}
                  onBlur={() => setFocusedField(null)}
                  maxLength={12}
                  onChangeText={(t) => handleChange('password', t)}
                  placeholderTextColor={COLORS.textLighter}
                />
                <Pressable
                  hitSlop={25}
                  onPressIn={() => {
                    setShowPassword((prev) => !prev);
                  }}
                  style={({ pressed }) => ({ opacity: pressed ? 0.4 : 1, padding: 12, justifyContent: 'center', alignItems: 'center', marginRight: -4 })}
                >
                  <Feather
                    name={showPassword ? 'eye-off' : 'eye'}
                    size={22}
                    color={COLORS.primary}
                    pointerEvents="none"
                  />
                </Pressable>
              </View>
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
              {errors.password && <Text style={errorStyle}>{errors.password}</Text>}


            </View>

            <View style={styles.inputContainer}>
              <View style={styles.labelRow}>
                <Text style={styles.fieldLabel}>Confirm Password <Text style={{ color: COLORS.text }}>*</Text></Text>
                <Text style={styles.charCount}>{values.confirmPassword.length}/12</Text>
              </View>
              <View
                style={[
                  styles.inputWrapper,
                  focusedField === 'confirmPassword' && styles.inputWrapperFocused,
                ]}
              >
                <Feather name="key" size={20} color={
                  focusedField === 'confirmPassword'
                    ? COLORS.primary
                    : COLORS.textLight
                } style={styles.inputIcon} />
                <TextInput
                  key={`confirm-${showConfirmPassword}`}
                  style={styles.input}
                  placeholder="********"
                  secureTextEntry={!showConfirmPassword}
                  value={values.confirmPassword}
                  onFocus={() => setFocusedField('confirmPassword')}
                  onBlur={() => setFocusedField(null)}
                  maxLength={12}
                  onChangeText={(t) => handleChange('confirmPassword', t)}
                  placeholderTextColor={COLORS.textLighter}
                />
                <Pressable
                  hitSlop={25}
                  onPressIn={() => {
                    setShowConfirmPassword((prev) => !prev);
                  }}
                  style={({ pressed }) => ({ opacity: pressed ? 0.4 : 1, padding: 12, justifyContent: 'center', alignItems: 'center', marginRight: -4 })}
                >
                  <Feather
                    name={showConfirmPassword ? 'eye-off' : 'eye'}
                    size={22}
                    color={COLORS.primary}
                    pointerEvents="none"
                  />
                </Pressable>
              </View>
              {values.password && values.confirmPassword && values.password !== values.confirmPassword && (
                <Text style={errorStyle}>Passwords do not match</Text>
              )}
              {errors.confirmPassword && (
                <Text style={errorStyle}>{errors.confirmPassword}</Text>
              )}
            </View>
          </>
        );

      default:
        return null;
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar style="dark" />
      {(currentStep === 1 || currentStep === 4) && !isScrolled && (
        <TouchableOpacity style={styles.backButtonTopOverlay} onPress={handleBack} activeOpacity={0.85}>
          <Ionicons name="return-up-back" size={24} color={DARK_GREEN} />
        </TouchableOpacity>
      )}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        onScroll={(event) => {
          const yOffset = event.nativeEvent.contentOffset.y;
          setIsScrolled(yOffset > 8);
        }}
      >



        <View style={styles.decorativeCircleTop} />

        <View style={styles.headerSection}>
          <Image source={require('@/assets/images/Vishray_logo.png')} style={styles.logo} />
        </View>



        <Text style={styles.title}>Create your account</Text>

        <View style={styles.stepperContainer}>
          <View style={styles.stepperHeader}>
            <Text style={styles.stepLabel}>Step {currentStep}</Text>
            <Text style={styles.stepName}>
              {stepLabels[currentStep - 1] || ''}
            </Text>

          </View>

          <View style={styles.stepperSteps}>
            {Array.from({ length: totalSteps }, (_, index) => {
              const stepNumber = index + 1;
              const isActive = stepNumber === currentStep;
              const isCompleted = stepNumber < currentStep;

              return (
                <View key={stepNumber} style={styles.stepWrapper}>
                  <View
                    style={[
                      styles.stepCircle,
                      isActive && styles.stepCircleActive,
                      isCompleted && styles.stepCircleCompleted
                    ]}
                  >
                    {isCompleted ? (
                      <Text style={[styles.stepNumber, styles.stepNumberActive]}>{stepNumber}</Text>
                    ) : (
                      <Text style={[styles.stepNumber, isActive && styles.stepNumberActive]}>{stepNumber}</Text>
                    )}
                  </View>
                  {stepNumber < totalSteps && (
                    <View
                      style={[
                        styles.stepLine,
                        isCompleted && styles.stepLineCompleted
                      ]}
                    />
                  )}
                </View>
              );
            })}
          </View>
        </View>

        <View style={styles.formContainer}>
          {renderStepContent()}
        </View>

        <View style={styles.navigationContainer}>
          {currentStep > 1 && (
            <TouchableOpacity
              style={styles.backButton}
              onPress={handleBack}
              activeOpacity={0.8}
            >
              <Text style={styles.backButtonText}>Back</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.nextButton, loading && { opacity: 0.7 }]}
            onPress={handleNext}
            activeOpacity={0.8}
            disabled={loading}
          >
            <Text style={styles.nextButtonText}>
              {loading ? 'Processing...' : (currentStep === totalSteps ? 'Complete' : 'Next')}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={styles.loginContainer}>
          <Text style={styles.loginText}>You have an account? </Text>
          <TouchableOpacity onPress={() => onLogin?.()}>
            <Text style={styles.loginLink}>Login</Text>
          </TouchableOpacity>
        </View>

        {/* <View style={styles.decorativeCircleBottom} /> */}
      </ScrollView>

      {/* Success Message Overlay */}
      <Modal
        visible={signupSuccess}
        transparent={true}
        animationType="fade"
      >
        <View style={styles.successOverlay}>
          <View style={styles.successBox}>
            <View style={styles.successIconContainer}>
              <MaterialCommunityIcons name="check-decagram" size={60} color="#fff" />
            </View>
            <Text style={styles.successTitle}>Registration Submitted!</Text>
            <Text style={styles.successMessage}>
              Welcome to Vishray. Your registration is successful and pending admin approval. You will be able to login once approved.
            </Text>

            <TouchableOpacity
              style={styles.successButton}
              onPress={() => {
                setSignupSuccess(false);
                setCurrentStep(1); // Reset to first step
                if (onSignupSuccess) onSignupSuccess();
              }}
            >
              <Text style={styles.successButtonText}>OK</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  scrollContent: {
    flexGrow: 1,
    paddingTop: 114,
    paddingBottom: 10,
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

  backButtonTop: {
    position: 'absolute',
    top: 50,
    left: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.primary + '22',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  backButtonTopOverlay: {
    position: 'absolute',
    top: 50,
    left: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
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
  headerSection: {
    alignItems: 'center',
    marginBottom: 10,
    marginTop: 0,
  },
  logo: {
    width: 250,
    height: 100,
    resizeMode: 'contain',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.secondary,
    textAlign: 'center',
    marginBottom: 10,
  },
  stepperContainer: {
    marginBottom: 15,

  },
  stepperHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,

  },
  stepLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.primary,
  },
  stepName: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.secondary,
  },
  stepperSteps: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: 340,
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
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepCircleActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primary,
  },
  stepCircleCompleted: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primary,
  },
  stepNumber: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.textLighter,
  },
  stepNumberActive: {
    color: COLORS.white,
  },
  stepLine: {
    height: 2,
    backgroundColor: COLORS.border,
    marginHorizontal: 2,
    width: 32,
  },
  stepLineCompleted: {
    backgroundColor: COLORS.primary,
  },
  formContainer: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    marginBottom: 24,
    minHeight: 200,
  },
  inputContainer: {
    marginBottom: 5,
  },
  fieldLabel: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: '500',
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  charCount: {
    fontSize: 12,
    color: COLORS.textLight,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 16,
    backgroundColor: COLORS.background,
    height: 45,
  },
  inputIcon: {
    marginRight: 12,
  },
  inputWrapperFocused: {
    borderColor: COLORS.primary,
  },
  input: {
    flex: 1,
    height: '100%',
    fontSize: 14,
    color: COLORS.text,
  },
  passwordToggleBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 28,
    height: 28,
  },
  passwordStrengthTrack: {
    marginTop: 8,
    height: 6,
    borderRadius: 6,
    backgroundColor: COLORS.border,
    overflow: 'hidden',
  },
  passwordStrengthFill: {
    height: '100%',
    borderRadius: 6,
  },
  passwordStrengthText: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '500',
  },
  sectionHeader: {
    fontSize: 16,
    fontWeight: '600',
    color: COLORS.text,
    marginTop: 5,
    marginBottom: 2,
  },
  checkboxRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  checkboxLabel: {
    fontSize: 14,
    color: COLORS.textLight,
  },
  navigationContainer: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    alignItems: 'center',
    gap: 15,
    marginTop: -8,
  },
  backButton: {
    flex: 1,
    backgroundColor: COLORS.surface,
    height: 55,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backButtonText: {
    color: COLORS.primary,
    fontSize: 16,
    fontWeight: '700',
  },
  nextButton: {
    flex: 2,
    backgroundColor: COLORS.primary,
    height: 55,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 3,
  },
  nextButtonText: {
    color: COLORS.white,
    fontSize: 18,
    fontWeight: '700',
  },
  loginContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  loginText: {
    fontSize: 14,
    color: COLORS.textLight,
  },
  loginLink: {
    fontSize: 14,
    color: COLORS.primary,
    fontWeight: '700',
  },
  genderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },

  genderOption: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    alignItems: 'center',
  },

  genderOptionActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },

  genderText: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: '500',
  },

  genderTextActive: {
    color: COLORS.white,
    fontWeight: '600',
  },
  dropdownBox: {
    marginTop: 6,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 6,
  },

  dropdownItem: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  dropdownItemActive: {
    backgroundColor: COLORS.primary + '10',
  },

  dropdownText: {
    fontSize: 14,
    color: COLORS.text,
    fontWeight: '500',
  },

  dropdownSubText: {
    fontSize: 12,
    color: COLORS.textLight,
    marginTop: 2,
  },

  dropdownDivider: {
    height: 1,
    backgroundColor: COLORS.border,
  },
  dropdownValueText: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
    textAlignVertical: 'center',
  },
  successOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
  },
  successBox: {
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 40,
    alignItems: 'center',
    width: '85%',
    maxWidth: 400,
    elevation: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
  },
  successIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#2E7D32',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  successTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#091130',
    marginBottom: 12,
    textAlign: 'center',
  },
  successMessage: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 20,
  },
  successButton: {
    backgroundColor: COLORS.primary,
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 25,
    marginTop: 10,
  },
  successButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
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
    color: COLORS.textLight,
  },
  googleButton: {
    backgroundColor: '#E9EEF1',
    paddingVertical: 12,
    borderRadius: 25,
    alignItems: 'center',
    marginBottom: 10,
  },
  googleIcon: {
    width: 20,
    height: 20,
  },
});
