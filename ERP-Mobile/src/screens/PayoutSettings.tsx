import React, { useCallback, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    SafeAreaView,
    TouchableOpacity,
    TextInput,
    Switch,
    ScrollView,
    StatusBar,
    ActivityIndicator,
    Alert
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../hooks/useAuth';
import { vibrate } from '../utils/haptics';
import { FinancialService } from '../services/financialService';

export default function PayoutSettingsScreen({ navigation }: any) {
    const { colors, theme } = useTheme();
    const { user } = useAuth();
    
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [autoPayout, setAutoPayout] = useState(true);
    const [accHolder, setAccHolder] = useState('');
    const [bankName, setBankName] = useState('');
    const [accNumber, setAccNumber] = useState('');
    const [ifsc, setIfsc] = useState('');
    const [upiId, setUpiId] = useState('');
    const [verifiedDate, setVerifiedDate] = useState<string | null>(null);

    const loadSettings = useCallback(async () => {
        if (!user?.id) return;
        try {
            setLoading(true);
            const data = await FinancialService.getPayoutSettings(user.id);
            if (data) {
                setAccHolder(data.account_holder || '');
                setBankName(data.bank_name || '');
                setAccNumber(data.account_number || '');
                setIfsc(data.ifsc_code || '');
                setUpiId(data.upi_id || '');
                setAutoPayout(data.auto_payout ?? true);
                setVerifiedDate(data.verified_at ? new Date(data.verified_at).toLocaleDateString() : null);
            } else {
                setAccHolder(user?.name || '');
            }
        } catch (error) {
            console.error('Failed to load settings', error);
        } finally {
            setLoading(false);
        }
    }, [user?.id, user?.name]);

    React.useEffect(() => {
        loadSettings();
    }, [loadSettings]);

    const handleSave = async () => {
        if (!user?.id) return;
        try {
            vibrate();
            setSaving(true);
            await FinancialService.savePayoutSettings({
                user_id: user.id,
                account_holder: accHolder,
                bank_name: bankName,
                account_number: accNumber,
                ifsc_code: ifsc,
                upi_id: upiId,
                auto_payout: autoPayout
            });
            Alert.alert('Success', 'Payout settings updated successfully');
        } catch {
            Alert.alert('Error', 'Failed to save settings');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <View style={[styles.container, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>
                <ActivityIndicator size="large" color={colors.primary} />
            </View>
        );
    }

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} />

            {/* Header */}
            <View style={[styles.header, { backgroundColor: colors.background }]}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Payout Settings</Text>
                <TouchableOpacity onPress={handleSave} disabled={saving}>
                    {saving ? (
                        <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                        <Text style={[styles.saveText, { color: colors.primary }]}>Save</Text>
                    )}
                </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Verified Account Card */}
                <View style={[styles.verifiedCard, { backgroundColor: colors.primary + '08', borderColor: colors.primary + '20' }]}>
                    <View style={styles.verifiedHeader}>
                        <View style={styles.verifiedLeft}>
                            <MaterialCommunityIcons name="check-decagram" size={24} color={colors.primary} />
                            <Text style={[styles.verifiedTitle, { color: colors.primary }]}>
                                {verifiedDate ? 'VERIFIED ACCOUNT' : 'PENDING VERIFICATION'}
                            </Text>
                        </View>
                        <Text style={[styles.primaryLabel, { color: colors.subText }]}>Primary</Text>
                    </View>
                    <Text style={[styles.verifiedInfo, { color: colors.subText }]}>
                        {verifiedDate 
                            ? `Your payouts are currently being deposited into your primary bank account. Verification was completed on ${verifiedDate}.`
                            : 'Your account details are currently under review. This process usually takes 1-2 business days.'}
                    </Text>
                </View>

                {/* Form Section */}
                <View style={styles.formSection}>
                    <Text style={[styles.sectionHeading, { color: colors.text }]}>Bank Details</Text>
                    <Text style={[styles.sectionSubHeading, { color: colors.subText }]}>Manage where you receive your income</Text>

                    <View style={styles.inputGroup}>
                        <Text style={[styles.inputLabel, { color: colors.text }]}>Account Holder Name</Text>
                        <TextInput
                            style={[styles.input, { backgroundColor: colors.cardBackground, color: colors.text, borderColor: colors.border }]}
                            value={accHolder}
                            placeholder="Enter full name"
                            placeholderTextColor={colors.subText}
                            onChangeText={setAccHolder}
                        />
                    </View>

                    <View style={styles.inputGroup}>
                        <Text style={[styles.inputLabel, { color: colors.text }]}>Bank Name</Text>
                        <TextInput
                            style={[styles.input, { backgroundColor: colors.cardBackground, color: colors.text, borderColor: colors.border }]}
                            value={bankName}
                            placeholder="Enter bank name"
                            placeholderTextColor={colors.subText}
                            onChangeText={setBankName}
                        />
                    </View>

                    <View style={styles.inputGroup}>
                        <Text style={[styles.inputLabel, { color: colors.text }]}>Account Number</Text>
                        <View style={styles.inputWithIcon}>
                            <TextInput
                                style={[styles.input, { flex: 1, backgroundColor: colors.cardBackground, color: colors.text, borderColor: colors.border }]}
                                value={accNumber}
                                secureTextEntry
                                placeholder="Enter account number"
                                placeholderTextColor={colors.subText}
                                onChangeText={setAccNumber}
                            />
                            <TouchableOpacity style={styles.iconInside}>
                                <Ionicons name="eye-outline" size={20} color={colors.subText} />
                            </TouchableOpacity>
                        </View>
                    </View>

                    <View style={styles.inputGroup}>
                        <Text style={[styles.inputLabel, { color: colors.text }]}>IFSC / SWIFT Code</Text>
                        <TextInput
                            style={[styles.input, { backgroundColor: colors.cardBackground, color: colors.text, borderColor: colors.border }]}
                            value={ifsc}
                            placeholder="e.g. UTIB000XXXX"
                            placeholderTextColor={colors.subText}
                            autoCapitalize="characters"
                            onChangeText={setIfsc}
                        />
                    </View>

                    <View style={styles.inputGroup}>
                        <Text style={[styles.inputLabel, { color: colors.text }]}>UPI ID (Optional)</Text>
                        <TextInput
                            style={[styles.input, { backgroundColor: colors.cardBackground, color: colors.text, borderColor: colors.border }]}
                            value={upiId}
                            placeholder="username@upi"
                            placeholderTextColor={colors.subText}
                            autoCapitalize="none"
                            onChangeText={setUpiId}
                        />
                    </View>
                </View>

                {/* Auto Payout Toggle */}
                <View style={[styles.toggleCard, { backgroundColor: colors.cardBackground }]}>
                    <View style={styles.toggleInfo}>
                        <Text style={[styles.toggleTitle, { color: colors.text }]}>Auto-payouts</Text>
                        <Text style={[styles.toggleSubTitle, { color: colors.subText }]}>Transfer funds automatically every month</Text>
                    </View>
                    <Switch
                        value={autoPayout}
                        onValueChange={setAutoPayout}
                        trackColor={{ false: '#D1D1D6', true: colors.primary }}
                        thumbColor={'#FFF'}
                    />
                </View>

                {/* Info Note */}
                <View style={styles.noteSection}>
                    <View style={[styles.infoIconBox, { backgroundColor: colors.primary + '15' }]}>
                        <Ionicons name="information-circle" size={20} color={colors.primary} />
                    </View>
                    <Text style={[styles.noteText, { color: colors.subText }]}>
                        It can take up to 3-5 business days for changes to your bank details to be processed by your financial institution.
                    </Text>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        height: 60,
    },
    backBtn: {
        width: 40,
        height: 40,
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    saveText: {
        fontSize: 16,
        fontWeight: 'bold',
    },
    scrollContent: {
        padding: 20,
        paddingBottom: 40,
    },
    verifiedCard: {
        padding: 20,
        borderRadius: 16,
        borderWidth: 1,
        marginBottom: 30,
    },
    verifiedHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    verifiedLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    verifiedTitle: {
        fontSize: 14,
        fontWeight: 'bold',
        letterSpacing: 0.5,
    },
    primaryLabel: {
        fontSize: 12,
        fontWeight: '500',
    },
    verifiedInfo: {
        fontSize: 14,
        lineHeight: 20,
    },
    formSection: {
        marginBottom: 30,
    },
    sectionHeading: {
        fontSize: 22,
        fontWeight: 'bold',
        marginBottom: 8,
    },
    sectionSubHeading: {
        fontSize: 14,
        marginBottom: 25,
    },
    inputGroup: {
        marginBottom: 20,
    },
    inputLabel: {
        fontSize: 14,
        fontWeight: 'bold',
        marginBottom: 10,
    },
    input: {
        height: 56,
        borderRadius: 12,
        paddingHorizontal: 16,
        fontSize: 16,
        borderWidth: 1,
    },
    inputWithIcon: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    iconInside: {
        position: 'absolute',
        right: 16,
    },
    toggleCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 20,
        borderRadius: 16,
        marginBottom: 30,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 10,
        elevation: 2,
    },
    toggleInfo: {
        flex: 1,
    },
    toggleTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        marginBottom: 4,
    },
    toggleSubTitle: {
        fontSize: 12,
    },
    noteSection: {
        flexDirection: 'row',
        gap: 15,
        alignItems: 'flex-start',
        paddingHorizontal: 8,
    },
    infoIconBox: {
        width: 32,
        height: 32,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
    },
    noteText: {
        flex: 1,
        fontSize: 14,
        lineHeight: 20,
    }
});
