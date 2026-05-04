import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    SafeAreaView,
    ScrollView,
    TouchableOpacity,
    StatusBar,
    Platform,
    Alert,
    Modal,
    FlatList,
    KeyboardAvoidingView
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Crypto from 'expo-crypto';
import AppInput from '../components/form/AppInput';
import { LeadService } from '../services/leadService';
import { useAuth } from '../hooks/useAuth';
import type { LeadPriority } from '../types/lead';
import { validateLeadForm, LeadFormData } from '../components/form/LeadValidation';
import { useTheme } from '../context/ThemeContext';

type Props = {
    navigation: any;
};

// Dropdown Options
const SALUTATIONS = ['Mr', 'Mrs', 'Ms', 'Dr', 'Prof'];
const LEAD_SOURCES = ['Manual Entry', 'Website', 'Referral', 'Social Media', 'Walk-in'];
const PRIORITIES: { label: string; value: LeadPriority }[] = [
    { label: 'Normal', value: 'Normal' },
    { label: 'High', value: 'High' },
    { label: 'Low', value: 'Low' },
];

export default function CreateLeadScreen({ navigation }: Props) {
    const { user } = useAuth();
    const { theme, colors } = useTheme();
    const [loading, setLoading] = useState(false);
    const existingLead = (navigation.getState().routes.find((r: any) => r.name === 'createLead')?.params as any)?.lead;

    // Form State
    const [formData, setFormData] = useState({
        title: existingLead?.title || '',
        salutation: existingLead?.salutation || 'Mr',
        firstName: existingLead?.first_name || '',
        lastName: existingLead?.last_name || '',
        email: existingLead?.email || '',
        phone: existingLead?.phone || '',
        alternatePhone: existingLead?.mobile || '',
        whatsappNumber: existingLead?.description ? existingLead.description.replace('WhatsApp: ', '') : '',
        street: existingLead?.street || '',
        city: existingLead?.city || '',
        state: existingLead?.state || '',
        postalCode: existingLead?.postal_code || '',
        country: existingLead?.country || '',
        leadSource: existingLead?.lead_source || 'Manual Entry',
        priority: (existingLead?.priority as LeadPriority) || 'Normal',
        dob: existingLead?.date_of_birth || '',
    });

    // Dropdown State
    const [activeDropdown, setActiveDropdown] = useState<string | null>(null);

    // Error State
    const [errors, setErrors] = useState<Partial<Record<keyof LeadFormData, string>>>({});

    const updateField = (field: string, value: string) => {
        setFormData(prev => ({ ...prev, [field]: value }));
        if (errors[field as keyof LeadFormData]) {
            setErrors(prev => ({ ...prev, [field]: undefined }));
        }
    };

    const handleSubmit = async () => {
        const validationErrors = validateLeadForm(formData);

        if (Object.keys(validationErrors).length > 0) {
            setErrors(validationErrors);
            Alert.alert('Error', 'Please fix the errors in the form');
            return;
        }

        if (!user?.organization_id) {
            Alert.alert('Error', 'User organization not found');
            return;
        }

        try {
            setLoading(true);

            // Construct payload matching database schema
            const leadData: any = {
                id: Crypto.randomUUID(),
                salutation: formData.salutation,
                first_name: formData.firstName,
                last_name: formData.lastName,
                full_name: `${formData.firstName} ${formData.lastName}`.trim(),
                title: formData.title,
                phone: formData.phone,
                mobile: formData.alternatePhone || null,
                email: formData.email || null,
                street: formData.street,
                city: formData.city,
                state: formData.state,
                postal_code: formData.postalCode,
                country: formData.country,
                location: formData.city ? `${formData.city}, ${formData.state || ''}` : null,
                lead_source: formData.leadSource,
                priority: formData.priority,
                date_of_birth: formData.dob || null,
                status: 'Not Contacted',
                organization_id: user.organization_id,
                assigned_to: user.id,
                description: formData.whatsappNumber ? `WhatsApp: ${formData.whatsappNumber}` : null,
            };

            if (existingLead) {
                // Update
                const updateData = { ...leadData };
                delete updateData.id; // Don't update ID
                delete updateData.created_at;
                delete updateData.organization_id; // Usually immutable

                const { error } = await LeadService.updateLeadDetails(existingLead.id, updateData);
                if (error) throw new Error(error.message);

                Alert.alert('Success', 'Lead updated successfully', [
                    { text: 'OK', onPress: () => navigation.navigate('leads') }
                ]);
            } else {
                // Create
                await LeadService.createLead(leadData);
                Alert.alert('Success', 'Lead created successfully', [
                    { text: 'OK', onPress: () => navigation.navigate('leads') }
                ]);
            }
        } catch (error: any) {
            Alert.alert('Error', error.message || 'Failed to create lead');
        } finally {
            setLoading(false);
        }
    };

    const renderDropdownModal = () => {
        if (!activeDropdown) return null;

        let options: string[] | { label: string; value: any }[] = [];
        let onSelect: (val: any) => void = () => { };
        let title = '';

        switch (activeDropdown) {
            case 'salutation':
                options = SALUTATIONS;
                onSelect = (val) => updateField('salutation', val);
                title = 'Select Salutation';
                break;
            case 'leadSource':
                options = LEAD_SOURCES;
                onSelect = (val) => updateField('leadSource', val);
                title = 'Select Lead Source';
                break;
            case 'priority':
                options = PRIORITIES;
                onSelect = (val) => updateField('priority', val);
                title = 'Select Priority';
                break;
        }

        return (
            <Modal
                visible={true}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setActiveDropdown(null)}
            >
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setActiveDropdown(null)}
                >
                    <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
                        <Text style={[styles.modalTitle, { color: colors.text }]}>{title}</Text>
                        <FlatList
                            data={options}
                            keyExtractor={(item: any) => typeof item === 'string' ? item : item.value}
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    style={[styles.modalOption, { borderBottomColor: colors.border }]}
                                    onPress={() => {
                                        onSelect(typeof item === 'string' ? item : item.value);
                                        setActiveDropdown(null);
                                    }}
                                >
                                    <Text style={[styles.modalOptionText, { color: colors.text }]}>
                                        {typeof item === 'string' ? item : item.label}
                                    </Text>
                                    {/* Selected Checkmark */}
                                    {(formData as any)[activeDropdown] === (typeof item === 'string' ? item : item.value) && (
                                        <Ionicons name="checkmark" size={20} color={colors.primary} />
                                    )}
                                </TouchableOpacity>
                            )}
                        />
                    </View>
                </TouchableOpacity>
            </Modal>
        );
    };

    const SectionHeader = ({ icon, title }: { icon: string; title: string }) => (
        <View style={styles.sectionHeader}>
            <View style={[styles.sectionIcon, { backgroundColor: colors.primary }]}>
                <Ionicons name={icon as any} size={14} color="#fff" />
            </View>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
        </View>
    );

    return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} backgroundColor={colors.headerBackground} />

            {/* Header */}
            <View style={[styles.header, { backgroundColor: colors.headerBackground, borderBottomColor: colors.border }]}>
                <TouchableOpacity onPress={() => navigation.navigate('leads')} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Lead Management</Text>
                <View style={{ width: 24 }} />
            </View>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={{ flex: 1 }}
            >
                <ScrollView contentContainerStyle={styles.content}>

                    {/* Lead Information */}
                    <SectionHeader icon="person" title="Lead Information" />

                    <View style={styles.formGroup}>
                        <AppInput
                            label="Title"
                            value={formData.title}
                            onChange={(val) => updateField('title', val)}
                            type="text"
                            error={errors.title}
                            rules={['title']}
                            maxLength={20}
                        />
                    </View>

                    <View style={styles.row}>
                        <View style={[styles.col, { flex: 0.4, marginRight: 10 }]}>
                            <TouchableOpacity onPress={() => setActiveDropdown('salutation')}>
                                <View pointerEvents="none">
                                    <AppInput
                                        label="Salutation"
                                        value={formData.salutation}
                                        type="select"
                                        error={errors.salutation}
                                    />
                                </View>
                            </TouchableOpacity>
                        </View>
                        <View style={[styles.col, { flex: 0.6 }]}>
                            <AppInput
                                label="First Name *"
                                value={formData.firstName}
                                onChange={(val) => updateField('firstName', val)}
                                type="text"
                                rules={['required', 'name']}
                                error={errors.firstName}
                                maxLength={50}
                            />
                        </View>
                    </View>

                    <View style={styles.formGroup}>
                        <AppInput
                            label="Last Name"
                            value={formData.lastName}
                            onChange={(val) => updateField('lastName', val)}
                            type="text"
                            error={errors.lastName}
                            maxLength={50}
                        />
                    </View>


                    {/* Contact Information */}
                    <SectionHeader icon="call" title="Contact Information" />

                    <View style={styles.row}>
                        <View style={[styles.col, { flex: 1, marginRight: 10 }]}>
                            <AppInput
                                label="Email"
                                value={formData.email || ''}
                                onChange={(val) => updateField('email', val)}
                                type="email"
                                rules={['email']}
                                error={errors.email}
                                maxLength={100}
                            />
                        </View>
                        <View style={[styles.col, { flex: 1 }]}>
                            <AppInput
                                label="Mobile *"
                                value={formData.phone}
                                onChange={(val) => updateField('phone', val)}
                                type="phone"
                                rules={['required', 'phone']}
                                error={errors.phone}
                                maxLength={10}
                            />
                        </View>
                    </View>

                    <View style={styles.row}>
                        <View style={[styles.col, { flex: 1, marginRight: 10 }]}>
                            <AppInput
                                label="Alternate Mobile"
                                value={formData.alternatePhone || ''}
                                onChange={(val) => updateField('alternatePhone', val)}
                                type="phone"
                                rules={['phone']}
                                error={errors.alternatePhone}
                                maxLength={10}
                            />
                        </View>
                        <View style={[styles.col, { flex: 1 }]}>
                            <AppInput
                                label="WhatsApp Number"
                                value={formData.whatsappNumber || ''}
                                onChange={(val) => updateField('whatsappNumber', val)}
                                type="whatsapp"
                                rules={['whatsapp']}
                                error={errors.whatsappNumber}
                                maxLength={10}
                            />
                        </View>
                    </View>

                    {/* Address Information */}
                    <SectionHeader icon="location" title="Address Information" />

                    <AppInput
                        label="Street"
                        value={formData.street}
                        onChange={(val) => updateField('street', val)}
                        type="currentAddress"
                        error={errors.street}
                        maxLength={200}
                    />

                    <View style={styles.row}>
                        <View style={[styles.col, { flex: 1, marginRight: 10 }]}>
                            <AppInput
                                label="City"
                                value={formData.city}
                                onChange={(val) => updateField('city', val)}
                                type="city"
                                error={errors.city}
                                maxLength={50}
                            />
                        </View>
                        <View style={[styles.col, { flex: 1 }]}>
                            <AppInput
                                label="State"
                                value={formData.state}
                                onChange={(val) => updateField('state', val)}
                                type="state"
                                error={errors.state}
                                maxLength={50}
                            />
                        </View>
                    </View>

                    <View style={styles.row}>
                        <View style={[styles.col, { flex: 1, marginRight: 10 }]}>
                            <AppInput
                                label="Postal Code"
                                value={formData.postalCode || ''}
                                onChange={(val) => updateField('postalCode', val)}
                                type="pincode"
                                rules={['pincode']}
                                error={errors.postalCode}
                                maxLength={6}
                            />
                        </View>
                        <View style={[styles.col, { flex: 1 }]}>
                            <AppInput
                                label="Country"
                                value={formData.country}
                                onChange={(val) => updateField('country', val)}
                                type="text"
                                error={errors.country}
                                maxLength={50}
                            />
                        </View>
                    </View>

                    {/* Lead Details */}
                    <SectionHeader icon="list" title="Lead Details" />

                    <View style={styles.row}>
                        <View style={[styles.col, { flex: 1, marginRight: 10 }]}>
                            <TouchableOpacity onPress={() => setActiveDropdown('leadSource')}>
                                <View pointerEvents="none">
                                    <AppInput
                                        label="Lead Source *"
                                        value={formData.leadSource}
                                        type="select"
                                        error={errors.leadSource}
                                    />
                                </View>
                            </TouchableOpacity>
                        </View>
                        <View style={[styles.col, { flex: 1 }]}>
                            <TouchableOpacity onPress={() => setActiveDropdown('priority')}>
                                <View pointerEvents="none">
                                    <AppInput
                                        label="Priority"
                                        value={PRIORITIES.find(p => p.value === formData.priority)?.label || 'Normal'}
                                        type="select"
                                        error={errors.priority}
                                    />
                                </View>
                            </TouchableOpacity>
                        </View>
                    </View>


                    {/* Additional Information */}
                    <SectionHeader icon="information-circle" title="Additional Information" />

                    <AppInput
                        label="Date of Birth"
                        value={formData.dob || ''}
                        onChange={(val) => updateField('dob', val)}
                        type="date"
                        error={errors.dob}
                    />

                    {/* Actions */}
                    <View style={styles.actionButtons}>
                        <TouchableOpacity
                            style={[styles.cancelButton, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                            onPress={() => navigation.goBack()}
                        >
                            <Text style={[styles.cancelButtonText, { color: colors.subText }]}>Cancel</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.saveButton, { backgroundColor: colors.primary }]}
                            onPress={handleSubmit}
                            disabled={loading}
                        >
                            <Text style={styles.saveButtonText}>
                                {loading ? 'Saving...' : 'Save Lead'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                    <View style={{ height: 40 }} />

                </ScrollView>
            </KeyboardAvoidingView>

            {renderDropdownModal()}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
    },
    backButton: {
        padding: 4,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
    },
    content: {
        padding: 16,
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 16,
        marginTop: 8,
    },
    sectionIcon: {
        width: 24,
        height: 24,
        borderRadius: 4,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 8,
    },
    sectionTitle: {
        fontSize: 15,
        fontWeight: '700',
    },
    formGroup: {
        marginBottom: 0,
    },
    row: {
        flexDirection: 'row',
    },
    col: {
        // flex 1 handled inline
    },
    actionButtons: {
        flexDirection: 'row',
        marginTop: 24,
        gap: 12,
    },
    cancelButton: {
        flex: 1,
        paddingVertical: 14,
        borderWidth: 1,
        borderRadius: 8,
        alignItems: 'center',
    },
    cancelButtonText: {
        fontSize: 16,
        fontWeight: '600',
    },
    saveButton: {
        flex: 1,
        paddingVertical: 14,
        borderRadius: 8,
        alignItems: 'center',
    },
    saveButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#fff',
    },

    // Modal Styles
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: 20,
        maxHeight: '50%',
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '700',
        marginBottom: 16,
        textAlign: 'center',
    },
    modalOption: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 16,
        borderBottomWidth: 1,
    },
    modalOptionText: {
        fontSize: 16,
    },
});
