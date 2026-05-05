import React, { useCallback, useEffect, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    SafeAreaView,
    TextInput,
    ScrollView,
    Alert,
    ActivityIndicator,
    FlatList,
    RefreshControl,
    Platform,
    Image,
    Switch,
    KeyboardAvoidingView,
    useWindowDimensions,
    Pressable
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../context/ThemeContext';
import { UserService, AgentListItem } from '../services/userService';
import { supabase } from '../config/supabase';

type Props = {
    navigation: any;
};

export default function TeamManagementScreen({ navigation }: Props) {
    const { user } = useAuth();
    const { colors } = useTheme();
    const { width } = useWindowDimensions();
    const isSmallScreen = width < 360;
    const [activeTab, setActiveTab] = useState<'create' | 'show'>('create');
    const [editingAgent, setEditingAgent] = useState<AgentListItem | null>(null);

    const [formData, setFormData] = useState({
        name: '',
        email: '',
        phone: '',
        password: '',
        profileImage: null as string | null,
        callerdesk_member_id: '',
        can_call: false
    });
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});
    const [imageError, setImageError] = useState<string | null>(null);

    const [creating, setCreating] = useState(false);
    const [loadingList, setLoadingList] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [agents, setAgents] = useState<AgentListItem[]>([]);
    const [showPassword, setShowPassword] = useState(false);

    useEffect(() => {
        if (user && user.role !== 'channel_partner') {
            Alert.alert('Access Denied', 'This section is only for Channel Partners', [
                { text: 'OK', onPress: () => navigation.goBack() }
            ]);
        }
    }, [user, navigation]);

    const handleChange = (key: string, value: string) => {
        setFormData(prev => ({ ...prev, [key]: value }));
        if (formErrors[key]) {
            setFormErrors(prev => ({ ...prev, [key]: '' }));
        }
    };

    const extractPhoneDigits = (value: string) => {
        const digitsOnly = value.replace(/\D/g, '');
        if (digitsOnly.startsWith('91')) {
            return digitsOnly.slice(2, 12);
        }
        return digitsOnly.slice(0, 10);
    };

    const handlePhoneChange = (value: string) => {
        const digits = extractPhoneDigits(value);
        setFormData(prev => ({ ...prev, phone: digits }));
        if (formErrors.phone) {
            setFormErrors(prev => ({ ...prev, phone: '' }));
        }
    };

    const approximateBase64Bytes = (base64: string) => {
        return Math.floor((base64.length * 3) / 4);
    };

    const handlePickProfileImage = async () => {
        const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permissionResult.granted) {
            Alert.alert('Permission required', 'Please allow access to your photo library.');
            return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.7,
            base64: true
        });

        if (result.canceled || !result.assets[0]?.base64) {
            return;
        }

        const base64 = result.assets[0].base64;
        const approxBytes = approximateBase64Bytes(base64);
        const maxBytes = 250 * 1024;

        if (approxBytes > maxBytes) {
            setImageError('Profile image must be 250KB or smaller.');
            return;
        }

        const mimeType = result.assets[0]?.mimeType || 'image/jpeg';
        const dataUrl = `data:${mimeType};base64,${base64}`;
        setFormData(prev => ({ ...prev, profileImage: dataUrl }));
        setImageError(null);
    };

    const clearProfileImage = () => {
        setFormData(prev => ({ ...prev, profileImage: null }));
        setImageError(null);
    };

    const loadAgents = useCallback(async (showLoader = true) => {
        if (!user) return;
        if (showLoader) setLoadingList(true);
        try {
            const result = await UserService.listAgents(user.id, user.role);
            setAgents(result.agents || []);
        } catch (error: any) {
            Alert.alert('Error', error.message || 'Failed to fetch agents');
        } finally {
            setLoadingList(false);
            setRefreshing(false);
        }
    }, [user]);

    useEffect(() => {
        if (activeTab === 'show') {
            loadAgents(true);
        }
    }, [activeTab, loadAgents]);

    const handleCreateAgent = async () => {
        if (!user) return;

        const errors: Record<string, string> = {};
        if (!formData.name) errors.name = 'Name is required';
        if (!formData.email) errors.email = 'Email is required';
        if (!formData.phone) errors.phone = 'Phone is required';
        if (!formData.password) errors.password = 'Password is required';
        
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (formData.email && !emailRegex.test(formData.email.trim())) {
            errors.email = 'Please enter a valid email address';
        }

        if (formData.password && (formData.password.length < 8 || formData.password.length > 16)) {
            errors.password = 'Password must be between 8 and 16 characters';
        }

        const phoneDigits = extractPhoneDigits(formData.phone);
        if (formData.phone && phoneDigits.length !== 10) {
            errors.phone = 'Mobile number must be exactly 10 digits';
        }

        if (Object.keys(errors).length > 0) {
            setFormErrors(errors);
            Alert.alert('Error', 'Please correct the highlighted fields');
            return;
        }

        const formattedPhone = `+91${phoneDigits}`;

        if (!user.organization_id) {
            Alert.alert('Error', 'Organization ID missing for this user');
            return;
        }

        setCreating(true);
        try {
            await UserService.createAgent({
                name: formData.name,
                email: formData.email,
                phone: formattedPhone,
                password: formData.password || undefined,
                managerId: user.id,
                organizationId: user.organization_id,
                profileImage: formData.profileImage || undefined,
                callerdesk_member_id: formData.callerdesk_member_id || undefined,
                can_call: formData.can_call,
                creatorRole: user.role,
            });
            setFormData({
                name: '',
                email: '',
                phone: '',
                password: '',
                profileImage: null,
                callerdesk_member_id: '',
                can_call: false
            });
            setImageError(null);
            setShowPassword(false);
            setActiveTab('show');
            Alert.alert('Success', 'Agent created successfully');

            loadAgents(false);
        } catch (error: any) {
            Alert.alert('Error', error.message || 'Failed to create agent');
        } finally {
            setCreating(false);
        }
    };

    const handleUpdateAgent = async () => {
        if (!user || !editingAgent) return;

        const errors: Record<string, string> = {};
        if (!formData.name) errors.name = 'Name is required';
        if (!formData.email) errors.email = 'Email is required';
        if (!formData.phone) errors.phone = 'Phone is required';

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (formData.email && !emailRegex.test(formData.email.trim())) {
            errors.email = 'Please enter a valid email address';
        }

        const phoneDigits = extractPhoneDigits(formData.phone);
        if (formData.phone && phoneDigits.length !== 10) {
            errors.phone = 'Mobile number must be exactly 10 digits';
        }

        if (Object.keys(errors).length > 0) {
            setFormErrors(errors);
            Alert.alert('Error', 'Please correct the highlighted fields');
            return;
        }

        const formattedPhone = `+91${phoneDigits}`;

        setCreating(true);
        try {
            const { error } = await supabase
                .from('users')
                .update({
                    name: formData.name.trim(),
                    email: formData.email.trim().toLowerCase(),
                    phone: formattedPhone,
                    profile_image: formData.profileImage || null,
                    callerdesk_member_id: formData.callerdesk_member_id || null,
                    is_available_for_calls: formData.can_call,
                    updated_at: new Date().toISOString()
                })
                .eq('id', editingAgent.id)
                .eq('parent_id', user.id)
                .eq('role', 'agent');

            if (error) {
                throw new Error(error.message);
            }

            setFormData({
                name: '',
                email: '',
                phone: '',
                password: '',
                profileImage: null,
                callerdesk_member_id: '',
                can_call: false
            });
            setImageError(null);
            setShowPassword(false);
            setEditingAgent(null);
            setActiveTab('show');
            Alert.alert('Success', 'Agent updated successfully');
            loadAgents(false);
        } catch (error: any) {
            Alert.alert('Error', error.message || 'Failed to update agent');
        } finally {
            setCreating(false);
        }
    };

    const handleEditAgent = (agent: AgentListItem) => {
        setEditingAgent(agent);
        setFormData({
            name: agent.name || '',
            email: agent.email || '',
            phone: extractPhoneDigits(agent.phone || ''),
            password: '',
            profileImage: agent.profile_image || null,
            callerdesk_member_id: agent.callerdesk_member_id || '',
            can_call: Boolean(agent.is_available_for_calls)
        });
        setFormErrors({});
        setImageError(null);
        setActiveTab('create');

        supabase
            .from('users')
            .select('name, email, phone, profile_image, callerdesk_member_id, is_available_for_calls')
            .eq('id', agent.id)
            .eq('parent_id', user?.id || '')
            .maybeSingle()
            .then(({ data, error }) => {
                if (error || !data) {
                    return;
                }
                setFormData(prev => ({
                    ...prev,
                    name: data.name || prev.name,
                    email: data.email || prev.email,
                    phone: extractPhoneDigits(data.phone || prev.phone),
                    profileImage: data.profile_image || prev.profileImage,
                    callerdesk_member_id: data.callerdesk_member_id || prev.callerdesk_member_id,
                    can_call: Boolean(data.is_available_for_calls)
                }));
            });
    };

    const renderAgentItem = ({ item }: { item: AgentListItem }) => (
        <View style={[styles.agentCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
            <View style={styles.agentHeader}>
                <Text style={[styles.agentName, { color: colors.text }]}>{item.name}</Text>
                <Text style={[styles.agentStatus, { color: colors.subText }]}>{item.status}</Text>
            </View>
            <Text style={[styles.agentMeta, { color: colors.subText }]}>{item.email}</Text>
            <Text style={[styles.agentMeta, { color: colors.subText }]}>{item.phone || 'N/A'}</Text>
            <View style={styles.agentFooter}>
                <TouchableOpacity
                    style={[styles.editButton, { backgroundColor: colors.primary, borderColor: colors.primary }]}
                    onPress={() => handleEditAgent(item)}
                    activeOpacity={0.8}
                >
                    <Ionicons name="create-outline" size={14} color="#fff" />
                    <Text style={styles.editButtonText}>Edit</Text>
                </TouchableOpacity>
            </View>
        </View>
    );

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <View style={[styles.header, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <Ionicons name="chevron-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Team Management</Text>
                <View style={{ width: 24 }} />
            </View>

            <View style={[styles.tabsContainer, { backgroundColor: colors.headerBackground, borderBottomColor: colors.border }, isSmallScreen && styles.tabsContainerCompact]}>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'create' && { borderBottomColor: colors.primary }, isSmallScreen && styles.tabCompact]}
                    onPress={() => setActiveTab('create')}
                >
                    <Ionicons
                        name="person-add-outline"
                        size={18}
                        color={activeTab === 'create' ? colors.primary : colors.subText}
                    />
                    <Text
                        numberOfLines={1}
                        style={[styles.tabText, { color: colors.subText }, activeTab === 'create' && { color: colors.primary }, isSmallScreen && styles.tabTextCompact]}
                    >
                        Create Agent
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.tab, activeTab === 'show' && { borderBottomColor: colors.primary }, isSmallScreen && styles.tabCompact]}
                    onPress={() => setActiveTab('show')}
                >
                    <Ionicons
                        name="people-outline"
                        size={18}
                        color={activeTab === 'show' ? colors.primary : colors.subText}
                    />
                    <Text
                        numberOfLines={1}
                        style={[styles.tabText, { color: colors.subText }, activeTab === 'show' && { color: colors.primary }, isSmallScreen && styles.tabTextCompact]}
                    >
                        Show Agents
                    </Text>
                </TouchableOpacity>
            </View>

            {activeTab === 'create' ? (
                <KeyboardAvoidingView style={styles.flexGrow} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
                    <ScrollView
                        style={styles.scrollView}
                        contentContainerStyle={[styles.content, isSmallScreen && styles.contentCompact]}
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                    >
                        <View style={[styles.formGroup, isSmallScreen && styles.formGroupCompact]}>
                        <View style={styles.labelRow}>
                            <Text style={[styles.label, { color: colors.text }]}>Full Name *</Text>
                            <Text style={styles.charCount}>{formData.name.length}/50</Text>
                        </View>
                        <TextInput
                            style={[styles.input, { backgroundColor: colors.cardBackground, color: colors.text, borderColor: formErrors.name ? '#EF4444' : colors.border }, formErrors.name && { borderWidth: 1.5 }]}
                            placeholder="e.g. John Doe"
                            placeholderTextColor={colors.subText}
                            value={formData.name}
                            maxLength={50}
                            onChangeText={(text) => handleChange('name', text)}
                        />
                        {!!formErrors.name && <Text style={[styles.errorText, { color: '#EF4444' }]}>{formErrors.name}</Text>}
                    </View>

                    <View style={[styles.formGroup, isSmallScreen && styles.formGroupCompact]}>
                        <View style={styles.labelRow}>
                            <Text style={[styles.label, { color: colors.text }]}>Email *</Text>
                            <Text style={styles.charCount}>{formData.email.length}/100</Text>
                        </View>
                        <TextInput
                            style={[styles.input, { backgroundColor: colors.cardBackground, color: colors.text, borderColor: formErrors.email ? '#EF4444' : colors.border }, formErrors.email && { borderWidth: 1.5 }]}
                            placeholder="agent@example.com"
                            placeholderTextColor={colors.subText}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            value={formData.email}
                            maxLength={100}
                            onChangeText={(text) => handleChange('email', text)}
                        />
                        {!!formErrors.email && <Text style={[styles.errorText, { color: '#EF4444' }]}>{formErrors.email}</Text>}
                    </View>

                    <View style={[styles.formGroup, isSmallScreen && styles.formGroupCompact]}>
                        <View style={styles.labelRow}>
                            <Text style={[styles.label, { color: colors.text }]}>Mobile Number *</Text>
                            <Text style={styles.charCount}>{formData.phone.length}/10</Text>
                        </View>
                        <View style={[styles.phoneRow, { borderColor: formErrors.phone ? '#EF4444' : colors.border, backgroundColor: colors.cardBackground }, formErrors.phone && { borderWidth: 1.5 }]}>
                            <Text style={[styles.phonePrefix, { color: colors.subText }]}>+91</Text>
                            <TextInput
                                style={[styles.phoneInput, { color: colors.text }]}
                                placeholder="Enter number"
                                placeholderTextColor={colors.subText}
                                keyboardType="phone-pad"
                                value={formData.phone}
                                maxLength={10}
                                onChangeText={(text) => handlePhoneChange(text)}
                            />
                        </View>
                        {!!formErrors.phone && <Text style={[styles.errorText, { color: '#EF4444' }]}>{formErrors.phone}</Text>}
                        <Text style={[styles.helperText, { color: colors.subText }]}>Enter 10 digits.</Text>
                    </View>

                    <View style={[styles.formGroup, isSmallScreen && styles.formGroupCompact]}>
                        <View style={styles.labelRow}>
                            <Text style={[styles.label, { color: colors.text }]}>{editingAgent ? 'Password' : 'Password *'}</Text>
                            <Text style={styles.charCount}>{formData.password.length}/16</Text>
                        </View>
                        <View style={[styles.passwordInputWrapper, { backgroundColor: colors.cardBackground, borderColor: formErrors.password ? '#EF4444' : colors.border }, formErrors.password && { borderWidth: 1.5 }]}>
                            <TextInput
                                key={`password-team-${showPassword}`}
                                style={[styles.passwordInput, { color: colors.text }]}
                                placeholder={editingAgent ? 'Leave blank to keep unchanged' : 'Enter password'}
                                placeholderTextColor={colors.subText}
                                secureTextEntry={!showPassword}
                                value={formData.password}
                                maxLength={16}
                                onChangeText={(text) => handleChange('password', text)}
                            />
                            <Pressable
                                hitSlop={25}
                                onPressIn={() => {
                                    setShowPassword((prev) => !prev);
                                }}
                                style={({ pressed }) => ({ opacity: pressed ? 0.4 : 1, padding: 12, justifyContent: 'center', alignItems: 'center', marginRight: -4 })}
                            >
                                <Ionicons
                                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                                    size={22}
                                    color={colors.primary}
                                    pointerEvents="none"
                                />
                                />
                            </Pressable>
                        </View>
                        {!!formErrors.password && <Text style={[styles.errorText, { color: '#EF4444' }]}>{formErrors.password}</Text>}
                        <Text style={[styles.helperText, { color: colors.subText }]}>8-16 characters.</Text>
                    </View>

                    <View style={[styles.formGroup, isSmallScreen && styles.formGroupCompact]}>
                        <View style={styles.labelRow}>
                            <Text style={[styles.label, { color: colors.text }]}>Member ID (CallerDesk)</Text>
                            <Text style={styles.charCount}>{formData.callerdesk_member_id.length}/15</Text>
                        </View>
                        <TextInput
                            style={[styles.input, { backgroundColor: colors.cardBackground, color: colors.text, borderColor: colors.border }]}
                            placeholder="Enter CallerDesk Member ID"
                            placeholderTextColor={colors.subText}
                            value={formData.callerdesk_member_id}
                            maxLength={15}
                            onChangeText={(text) => handleChange('callerdesk_member_id', text)}
                        />
                    </View>

                    <View style={[styles.formGroup, isSmallScreen && styles.formGroupCompact]}>
                        <View style={styles.switchRow}>
                            <Text style={[styles.label, { color: colors.text }]}>Available for Calls</Text>
                            <Switch
                                value={formData.can_call}
                                onValueChange={(value) => setFormData(prev => ({ ...prev, can_call: value }))}
                                trackColor={{ false: colors.border, true: colors.primary }}
                                thumbColor={formData.can_call ? '#fff' : '#f4f3f4'}
                            />
                        </View>
                    </View>

                    <View style={[styles.formGroup, isSmallScreen && styles.formGroupCompact]}>
                        <Text style={[styles.label, { color: colors.text }]}>Profile Image (Optional)</Text>
                        <View style={[styles.imageRow, isSmallScreen && styles.imageRowStacked]}>
                            <View style={[styles.profilePreviewWrapper, { borderColor: colors.border, backgroundColor: colors.cardBackground }]}>
                                {formData.profileImage ? (
                                    <Image source={{ uri: formData.profileImage }} style={styles.profilePreview} />
                                ) : (
                                    <Ionicons name="person-circle-outline" size={32} color={colors.subText} />
                                )}
                            </View>
                            <View style={[styles.imageActions, isSmallScreen && styles.imageActionsStacked]}>
                                <TouchableOpacity
                                    style={[styles.imageButton, { borderColor: colors.border, backgroundColor: colors.cardBackground }]}
                                    onPress={handlePickProfileImage}
                                >
                                    <Ionicons name="cloud-upload-outline" size={16} color={colors.text} />
                                    <Text style={[styles.imageButtonText, { color: colors.text }]}>Upload</Text>
                                </TouchableOpacity>
                                {formData.profileImage ? (
                                    <TouchableOpacity
                                        style={[styles.removeButton, { borderColor: colors.border }]}
                                        onPress={clearProfileImage}
                                    >
                                        <Ionicons name="close" size={14} color={colors.subText} />
                                        <Text style={[styles.removeButtonText, { color: colors.subText }]}>Remove</Text>
                                    </TouchableOpacity>
                                ) : null}
                                <Text style={[styles.helperText, { color: colors.subText }]}>Supports JPG, PNG, JPEG or WEBP up to 250KB.</Text>
                                {imageError ? (
                                <Text style={[styles.errorText, { color: colors.error }]}>
                                        {imageError}
                                    </Text>
                                ) : null}
                            </View>
                        </View>
                    </View>

                        <TouchableOpacity
                            style={[styles.submitButton, { backgroundColor: colors.primary, opacity: creating ? 0.7 : 1 }]}
                            onPress={editingAgent ? handleUpdateAgent : handleCreateAgent}
                            disabled={creating}
                        >
                            <Text style={styles.submitButtonText}>
                                {creating ? (editingAgent ? 'Updating...' : 'Creating...') : (editingAgent ? 'Update Agent' : 'Create Agent')}
                            </Text>
                        </TouchableOpacity>
                    </ScrollView>
                </KeyboardAvoidingView>
            ) : (
                <View style={[styles.listContainer, isSmallScreen && styles.listContainerCompact]}>
                    {loadingList ? (
                        <ActivityIndicator size="large" color={colors.primary} />
                    ) : (
                        <FlatList
                            data={agents}
                            keyExtractor={(item) => item.id}
                            renderItem={renderAgentItem}
                            showsVerticalScrollIndicator={false}
                            refreshControl={
                                <RefreshControl
                                    refreshing={refreshing}
                                    onRefresh={() => {
                                        setRefreshing(true);
                                        loadAgents(false);
                                    }}
                                    tintColor={colors.primary}
                                />
                            }
                            ListEmptyComponent={
                                <Text style={[styles.emptyText, { color: colors.subText }]}>No agents found</Text>
                            }
                        />
                    )}
                </View>
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    flexGrow: { flex: 1 },
    scrollView: { flex: 1 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
    },
    backButton: { padding: 4 },
    headerTitle: { fontSize: 18, fontWeight: '600' },
    tabsContainer: {
        flexDirection: 'row',
        borderBottomWidth: 1,
    },
    tabsContainerCompact: {
        paddingHorizontal: 6,
    },
    tab: {
        flex: 1,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 12,
        borderBottomWidth: 2,
        borderBottomColor: 'transparent',
    },
    tabCompact: {
        paddingVertical: 10,
        gap: 4,
    },
    tabText: {
        fontSize: 14,
        fontWeight: '600',
    },
    tabTextCompact: {
        fontSize: 12,
    },
    content: {
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 56,
        flexGrow: 1,
    },
    contentCompact: {
        paddingHorizontal: 14,
        paddingTop: 12,
        paddingBottom: 64,
    },
    formGroup: { marginBottom: 16 },
    formGroupCompact: { marginBottom: 12 },
    label: { fontSize: 14, marginBottom: 6, fontWeight: '500' },
    input: {
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: Platform.OS === 'ios' ? 12 : 10,
        fontSize: 16,
    },
    passwordInputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: Platform.OS === 'ios' ? 12 : 10,
        gap: 8,
    },
    passwordInput: {
        flex: 1,
        fontSize: 16,
        paddingVertical: 0,
    },
    phoneRow: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: Platform.OS === 'ios' ? 12 : 10,
        gap: 8,
    },
    phonePrefix: {
        fontSize: 16,
        fontWeight: '600',
    },
    phoneInput: {
        flex: 1,
        fontSize: 16,
        paddingVertical: 0,
    },
    helperText: {
        marginTop: 6,
        fontSize: 12,
    },
    switchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    imageRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    imageRowStacked: {
        flexDirection: 'column',
        alignItems: 'stretch',
        gap: 12,
    },
    imageActions: {
        flex: 1,
        gap: 6,
    },
    imageActionsStacked: {
        flex: 0,
        width: '100%',
    },
    profilePreviewWrapper: {
        width: 56,
        height: 56,
        borderRadius: 28,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    imageButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: 8,
        borderWidth: 1,
        justifyContent: 'center',
    },
    imageButtonText: {
        fontSize: 14,
        fontWeight: '600',
    },
    removeButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        borderWidth: 1,
        justifyContent: 'center',
    },
    removeButtonText: {
        fontSize: 12,
        fontWeight: '600',
    },
    profilePreview: {
        width: '100%',
        height: '100%',
    },
    errorText: {
        fontSize: 12,
        fontWeight: '500',
        marginTop: 4,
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
    submitButton: {
        paddingVertical: 14,
        paddingHorizontal: 16,
        borderRadius: 8,
        alignItems: 'center',
        marginTop: 8,
        width: '100%',
    },
    submitButtonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    listContainer: { flex: 1, padding: 16 },
    listContainerCompact: { padding: 12 },
    agentCard: {
        padding: 14,
        borderRadius: 10,
        borderWidth: 1,
        marginBottom: 12,
    },
    agentHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 6,
    },
    agentName: { fontSize: 16, fontWeight: '700' },
    agentStatus: { fontSize: 12, fontWeight: '600' },
    agentMeta: { fontSize: 13, marginTop: 2 },
    agentFooter: {
        marginTop: 10,
        flexDirection: 'row',
        justifyContent: 'flex-end',
    },
    editButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        borderWidth: 1,
    },
    editButtonText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '600',
    },
    emptyText: { textAlign: 'center', marginTop: 24, fontSize: 14 },
});
