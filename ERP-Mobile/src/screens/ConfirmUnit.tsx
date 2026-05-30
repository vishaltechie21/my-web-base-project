import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    SafeAreaView,
    Platform,
    StatusBar,
    TextInput,
    ScrollView,
    KeyboardAvoidingView,
} from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

type Props = {
    navigation: any;
    route: any;
};

export default function ConfirmUnitScreen({ navigation, route }: Props) {
    const { theme, colors } = useTheme();
    const [unitNumber, setUnitNumber] = useState('');
    const [location, setLocation] = useState('');
    const [unitStatus, setUnitStatus] = useState('Available');
    const [unitSize, setUnitSize] = useState('');
    const [width, setWidth] = useState('0.00');
    const [length, setLength] = useState('0.00');
    const [price, setPrice] = useState('0.00');
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});

    const handleStatusChange = () => {
        // TODO: Implement status picker dropdown with options: Available, Hold, Sold, Registry
        // For now, just cycle through statuses as a placeholder
        const statuses = ['Available', 'Hold', 'Sold', 'Registry'];
        const currentIndex = statuses.indexOf(unitStatus);
        const nextIndex = (currentIndex + 1) % statuses.length;
        setUnitStatus(statuses[nextIndex]);
    };

    const handleSave = () => {
        const errors: Record<string, string> = {};
        if (!unitNumber.trim()) errors.unitNumber = 'Unit number is required';
        if (!location.trim()) errors.location = 'Unit location is required';
        if (!unitSize.trim() || isNaN(Number(unitSize))) errors.unitSize = 'Valid unit size is required';
        
        setFormErrors(errors);
        if (Object.keys(errors).length > 0) return;

        console.log('Saving unit with status:', unitStatus);
        navigation.navigate('inventories');
    };

    return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} backgroundColor={colors.headerBackground} />

            {/* Header */}
            <View style={[styles.header, { backgroundColor: colors.headerBackground, borderBottomColor: colors.border }]}>
                <TouchableOpacity
                    onPress={() => navigation.goBack()}
                    style={styles.backButton}
                >
                    <Ionicons name="chevron-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Confirm Unit</Text>
                <View style={styles.placeholderRight} />
            </View>

            <KeyboardAvoidingView
                behavior={Platform.OS === "ios" ? "padding" : "height"}
                style={{ flex: 1 }}
            >
                <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

                    {/* Unit Number */}
                    <View style={styles.inputGroup}>
                        <View style={styles.labelRow}>
                            <Text style={[styles.label, { color: colors.text }]}>
                                Unit Number <Text style={[styles.required, { color: colors.error }]}>*</Text>
                            </Text>
                            <Text style={styles.charCount}>{unitNumber.length}/20</Text>
                        </View>
                        <TextInput
                            style={[
                                styles.input, 
                                { borderColor: formErrors.unitNumber ? colors.error : colors.border, color: colors.text, backgroundColor: theme === 'dark' ? colors.inputBackground : '#fff' },
                                formErrors.unitNumber && { borderWidth: 1.5 }
                            ]}
                            placeholder="e.g. Unit NO. 1, A-101"
                            value={unitNumber}
                            onChangeText={(v: string) => {
                                setUnitNumber(v);
                                if (formErrors.unitNumber) setFormErrors(prev => ({ ...prev, unitNumber: '' }));
                            }}
                            placeholderTextColor={colors.subText}
                            maxLength={20}
                        />
                        {!!formErrors.unitNumber && <Text style={styles.errorText}>{formErrors.unitNumber}</Text>}
                    </View>

                    {/* Unit Location */}
                    <View style={styles.inputGroup}>
                        <View style={styles.labelRow}>
                            <Text style={[styles.label, { color: colors.text }]}>
                                Unit Location <Text style={[styles.required, { color: colors.error }]}>*</Text>
                            </Text>
                            <Text style={styles.charCount}>{location.length}/100</Text>
                        </View>
                        <TextInput
                            style={[
                                styles.input, 
                                { borderColor: formErrors.location ? colors.error : colors.border, color: colors.text, backgroundColor: theme === 'dark' ? colors.inputBackground : '#fff' },
                                formErrors.location && { borderWidth: 1.5 }
                            ]}
                            placeholder="e.g. Near 30ft road, Shani Mandir"
                            value={location}
                            onChangeText={(v: string) => {
                                setLocation(v);
                                if (formErrors.location) setFormErrors(prev => ({ ...prev, location: '' }));
                            }}
                            placeholderTextColor={colors.subText}
                            maxLength={100}
                        />
                        {!!formErrors.location && <Text style={styles.errorText}>{formErrors.location}</Text>}
                        <Text style={[styles.helperText, { color: colors.subText }]}>Mention landmarks or access notes to help agents.</Text>
                    </View>

                    {/* Unit Status */}
                    <View style={styles.inputGroup}>
                        <Text style={[styles.label, { color: colors.text }]}>
                            Unit Status <Text style={[styles.required, { color: colors.error }]}>*</Text>
                        </Text>
                        <TouchableOpacity
                            style={[styles.selectInput, { borderColor: colors.border, backgroundColor: theme === 'dark' ? colors.inputBackground : '#fff' }]}
                            onPress={handleStatusChange}
                        >
                            <Text style={[styles.selectText, { color: colors.text }]}>{unitStatus}</Text>
                            <Feather name="chevron-down" size={20} color={colors.subText} />
                        </TouchableOpacity>
                    </View>

                    {/* Unit Size */}
                    <View style={styles.inputGroup}>
                        <View style={styles.labelRow}>
                            <Text style={[styles.label, { color: colors.text }]}>
                                Unit Size <Text style={[styles.required, { color: colors.error }]}>*</Text>
                            </Text>
                            <Text style={styles.charCount}>{unitSize.length}/8</Text>
                        </View>
                        <View style={styles.row}>
                            <TextInput
                                style={[
                                    styles.input, 
                                    { flex: 1, marginRight: 12, borderColor: formErrors.unitSize ? colors.error : colors.border, color: colors.text, backgroundColor: theme === 'dark' ? colors.inputBackground : '#fff' },
                                    formErrors.unitSize && { borderWidth: 1.5 }
                                ]}
                                placeholder="e.g. 1200"
                                value={unitSize}
                                onChangeText={(v: string) => {
                                    setUnitSize(v.replace(/[^0-9.]/g, ''));
                                    if (formErrors.unitSize) setFormErrors(prev => ({ ...prev, unitSize: '' }));
                                }}
                                keyboardType="numeric"
                                placeholderTextColor={colors.subText}
                                maxLength={8}
                            />
                            <View style={[styles.selectInput, { width: 100, borderColor: colors.border, backgroundColor: theme === 'dark' ? colors.inputBackground : '#fff' }]}>
                                <Text style={[styles.selectText, { color: colors.text }]}>SQ FT</Text>
                                <Feather name="chevron-down" size={20} color={colors.subText} />
                            </View>
                        </View>
                        {!!formErrors.unitSize && <Text style={styles.errorText}>{formErrors.unitSize}</Text>}
                        <Text style={[styles.helperText, { color: colors.subText }]}>Enter numeric value and select measurement unit.</Text>
                    </View>

                    {/* Dimensions Box */}
                    <Text style={[styles.sectionHeader, { color: colors.text }]}>Dimensions</Text>
                    <View style={[styles.cardContainer, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                        <Text style={[styles.cardHelperText, { color: colors.subText }]}>
                            <Text style={{ fontWeight: '700' }}>Width X Length</Text> should equal the unit size above.
                        </Text>

                        <Text style={[styles.label, { color: colors.text }]}>Width</Text>
                        <TextInput
                            style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: theme === 'dark' ? colors.inputBackground : '#fff' }]}
                            value={width}
                            onChangeText={setWidth}
                            keyboardType="numeric"
                        />

                        <Text style={[styles.label, { marginTop: 12, color: colors.text }]}>Length</Text>
                        <TextInput
                            style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: theme === 'dark' ? colors.inputBackground : '#fff' }]}
                            value={length}
                            onChangeText={setLength}
                            keyboardType="numeric"
                        />

                        <Text style={[styles.label, { marginTop: 12, color: colors.text }]}>Dimension Unit</Text>
                        <View style={[styles.selectInput, { borderColor: colors.border, backgroundColor: theme === 'dark' ? colors.inputBackground : '#fff' }]}>
                            <Text style={[styles.selectText, { color: colors.text }]}>FT</Text>
                            <Feather name="chevron-down" size={20} color={colors.subText} />
                        </View>
                    </View>

                    {/* Price */}
                    <View style={[styles.inputGroup, { marginTop: 24 }]}>
                        <Text style={[styles.label, { color: colors.text }]}>Price</Text>
                        <View style={[styles.priceInputContainer, { borderColor: colors.border, backgroundColor: theme === 'dark' ? colors.inputBackground : '#fff' }]}>
                            <Text style={[styles.currencySymbol, { color: colors.text }]}>₹</Text>
                            <TextInput
                                style={[styles.priceInput, { color: colors.text }]}
                                value={price}
                                onChangeText={setPrice}
                                keyboardType="numeric"
                            />
                        </View>
                    </View>

                    {/* Action Buttons */}
                    <View style={styles.buttonRow}>
                        <TouchableOpacity
                            style={[styles.cancelButton, { borderColor: colors.border, backgroundColor: theme === 'dark' ? colors.inputBackground : '#fff' }]}
                            onPress={() => navigation.goBack()}
                        >
                            <Text style={[styles.cancelButtonText, { color: colors.subText }]}>Cancel</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.saveButton, { backgroundColor: colors.success }]}
                            onPress={handleSave}
                        >
                            <Feather name="check-circle" size={18} color="#fff" style={{ marginRight: 8 }} />
                            <Text style={styles.saveButtonText}>Save</Text>
                        </TouchableOpacity>
                    </View>

                </ScrollView>
            </KeyboardAvoidingView>

            {/* Decorative Circle */}
            <View style={[styles.decorativeCircle, { backgroundColor: colors.accent, opacity: 0.2 }]} />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 16,
        borderBottomWidth: 1,
    },
    backButton: {
        padding: 4,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
    },
    placeholderRight: {
        width: 32,
    },
    scrollContent: {
        padding: 20,
        paddingBottom: 100,
    },
    inputGroup: {
        marginBottom: 16,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
    },
    labelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    charCount: {
        fontSize: 11,
        color: '#9CA3AF',
    },
    errorText: {
        color: '#EF4444',
        fontSize: 12,
        marginTop: 4,
    },
    required: {
        // Color applied dynamically
    },
    input: {
        height: 48,
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 16,
        fontSize: 14,
    },
    helperText: {
        fontSize: 12,
        marginTop: 6,
    },
    selectInput: {
        height: 48,
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    selectText: {
        fontSize: 14,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    sectionHeader: {
        fontSize: 16,
        fontWeight: '600',
        marginBottom: 12,
        marginTop: 8,
    },
    cardContainer: {
        borderRadius: 12,
        padding: 16,
        borderWidth: 1,
    },
    cardHelperText: {
        fontSize: 12,
        marginBottom: 16,
    },
    priceInputContainer: {
        height: 48,
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'center',
    },
    currencySymbol: {
        fontSize: 16,
        marginRight: 8,
    },
    priceInput: {
        flex: 1,
        fontSize: 14,
    },
    buttonRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        marginTop: 32,
        gap: 16,
    },
    cancelButton: {
        paddingVertical: 12,
        paddingHorizontal: 32,
        borderRadius: 24,
        borderWidth: 1,
    },
    cancelButtonText: {
        fontSize: 14,
        fontWeight: '600',
    },
    saveButton: {
        paddingVertical: 12,
        paddingHorizontal: 32,
        borderRadius: 24,
        flexDirection: 'row',
        alignItems: 'center',
    },
    saveButtonText: {
        fontSize: 14,
        fontWeight: '600',
        color: '#fff',
    },
    decorativeCircle: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        width: 60,
        height: 60,
        borderTopRightRadius: 60,
        zIndex: -1,
    }
});
