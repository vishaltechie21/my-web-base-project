import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    SafeAreaView,
    TouchableOpacity,
    ScrollView,
    StatusBar,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../hooks/useAuth';
import { PaymentService } from '../services/paymentService';
import { PropertyService } from '../services/propertyService';

const THEME_BLUE = '#20B1A9';

// Define types for navigation and route props
export default function CheckoutScreen({ navigation, route }: { 
    navigation: { navigate: (scene: string, params?: any) => void; goBack: () => void }, 
    route: { params: { plan: any } } 
}) {
    const { plan } = route.params;
    const { user } = useAuth();
    const [paymentMethod, setPaymentMethod] = useState('card');
    const [processing, setProcessing] = useState(false);

    // Determine target route based on role
    const getTargetRoute = React.useCallback(() => {
        if (user && (user.role === 'owner' || user.role === 'buyer')) {
            return 'home';
        }
        return 'dashboard';
    }, [user]);

    useEffect(() => {
        // Initialize SDK Callbacks
        PaymentService.initializeSDK(
            async (orderId) => {
                // Success Callback: Verify on backend
                try {
                    await PaymentService.verifyPayment(orderId);
                    setProcessing(false);
                    Alert.alert(
                        'Subscription Activated',
                        `Success! Your ${plan.plan_name} plan is now active.`,
                        [{ text: 'Go to Home', onPress: () => navigation.navigate(getTargetRoute()) }]
                    );
                } catch (error: unknown) {
                    setProcessing(false);
                    const errorMessage = error instanceof Error ? error.message : 'Unknown verification error';
                    Alert.alert('Verification Failed', errorMessage);
                }
            },
            (error: unknown, orderId: string) => {
                // Error Callback
                setProcessing(false);
                const errorMessage = error instanceof Error ? error.message : 'Something went wrong during payment.';
                Alert.alert('Payment Failed', errorMessage);
            }
        );

        return () => {
            PaymentService.removeCallbacks();
        };
    }, [navigation, plan.plan_name, getTargetRoute]);

    const handlePayment = async () => {
        try {
            setProcessing(true);
            const userId = await PropertyService.getUserId();
            
            // 1. Create Order/Subscription on Backend
            const { orderId, paymentSessionId } = await PaymentService.createOrder(plan.id, userId);

            // 2. Start Web Checkout (Compatible with Expo Go)
            // This will open a browser window. Once the user pays and closes it, we verify.
            await PaymentService.startPayment(paymentSessionId, orderId);

            // 3. Verify on backend after browser closes
            try {
                await PaymentService.verifyPayment(orderId);
                setProcessing(false);
                Alert.alert(
                    'Subscription Activated',
                    `Success! Your ${plan.plan_name} plan is now active.`,
                    [{ text: 'Go to Home', onPress: () => navigation.navigate(getTargetRoute()) }]
                );
            } catch (error: unknown) {
                setProcessing(false);
                console.warn('Post-checkout verification failed:', error);
                Alert.alert('Verification Needed', 'Please check your dashboard in a few minutes if the payment was successful.');
            }
        } catch (error: unknown) {
            setProcessing(false);
            const errorMessage = error instanceof Error ? error.message : 'Failed to initialize payment';
            Alert.alert('Error', errorMessage);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle="dark-content" />
            
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color="#1F2937" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Checkout</Text>
                <View style={{ width: 40 }} />
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Order Summary */}
                <View style={styles.sectionHeader}>
                    <Ionicons name="cart" size={24} color={THEME_BLUE} />
                    <Text style={styles.sectionTitle}>Order Summary</Text>
                </View>

                <View style={styles.summaryCard}>
                    <View style={styles.planInfoRow}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.summaryLabel}>SELECTED PLAN</Text>
                            <Text style={styles.summaryPlanName}>{plan.plan_name}</Text>
                            <Text style={styles.summaryPlanPrice}>₹{plan.price} <Text style={{ fontSize: 14, fontWeight: '500', color: '#6B7280' }}>/ {plan.duration_days} days</Text></Text>
                        </View>
                        <View style={styles.planIconContainer}>
                            <Ionicons name="shield-checkmark" size={32} color={THEME_BLUE} />
                        </View>
                    </View>

                    <View style={styles.priceDivider} />

                    <View style={styles.priceRow}>
                        <Text style={styles.priceLabel}>Tax (0%)</Text>
                        <Text style={styles.priceValue}>₹0.00</Text>
                    </View>
                    <View style={styles.priceRow}>
                        <Text style={styles.totalLabel}>Total</Text>
                        <Text style={styles.totalValue}>₹{plan.price}</Text>
                    </View>
                </View>

                {/* Payment Method */}
                <View style={[styles.sectionHeader, { marginTop: 32 }]}>
                    <Ionicons name="card" size={24} color={THEME_BLUE} />
                    <Text style={styles.sectionTitle}>Payment Method</Text>
                </View>

                <TouchableOpacity 
                    style={[styles.paymentOption, paymentMethod === 'card' && styles.paymentOptionActive]}
                    onPress={() => setPaymentMethod('card')}
                    disabled={processing}
                >
                    <View style={styles.radioContainer}>
                        <View style={[styles.radioOuter, paymentMethod === 'card' && { borderColor: THEME_BLUE }]}>
                            {paymentMethod === 'card' && <View style={styles.radioInner} />}
                        </View>
                    </View>
                    <View style={styles.paymentIcon}>
                        <Ionicons name="card-outline" size={24} color="#374151" />
                    </View>
                    <View style={styles.paymentInfo}>
                        <Text style={styles.paymentLabel}>Credit/Debit Card</Text>
                        <Text style={styles.paymentSub}>Visa, Mastercard, Amex</Text>
                    </View>
                </TouchableOpacity>

                <TouchableOpacity 
                    style={[styles.paymentOption, paymentMethod === 'upi' && styles.paymentOptionActive]}
                    onPress={() => setPaymentMethod('upi')}
                    disabled={processing}
                >
                    <View style={styles.radioContainer}>
                        <View style={[styles.radioOuter, paymentMethod === 'upi' && { borderColor: THEME_BLUE }]}>
                            {paymentMethod === 'upi' && <View style={styles.radioInner} />}
                        </View>
                    </View>
                    <View style={styles.paymentIcon}>
                        <Ionicons name="qr-code-outline" size={24} color="#374151" />
                    </View>
                    <View style={styles.paymentInfo}>
                        <Text style={styles.paymentLabel}>UPI</Text>
                        <Text style={styles.paymentSub}>Google Pay, PhonePe, Paytm</Text>
                    </View>
                </TouchableOpacity>

                <TouchableOpacity 
                    style={[styles.paymentOption, paymentMethod === 'netbanking' && styles.paymentOptionActive]}
                    onPress={() => setPaymentMethod('netbanking')}
                    disabled={processing}
                >
                    <View style={styles.radioContainer}>
                        <View style={[styles.radioOuter, paymentMethod === 'netbanking' && { borderColor: THEME_BLUE }]}>
                            {paymentMethod === 'netbanking' && <View style={styles.radioInner} />}
                        </View>
                    </View>
                    <View style={styles.paymentIcon}>
                        <Ionicons name="business-outline" size={24} color="#374151" />
                    </View>
                    <View style={styles.paymentInfo}>
                        <Text style={styles.paymentLabel}>Net Banking</Text>
                        <Text style={styles.paymentSub}>All major banks supported</Text>
                    </View>
                </TouchableOpacity>

                <View style={styles.securityInfo}>
                    <Ionicons name="lock-closed" size={16} color="#9CA3AF" />
                    <Text style={styles.securityText}>Secure SSL Encrypted Payment</Text>
                </View>
            </ScrollView>

            <View style={styles.footer}>
                <TouchableOpacity 
                    style={[styles.payBtn, (processing || !paymentMethod) && styles.buyBtnDisabled]} 
                    onPress={handlePayment}
                    disabled={processing || !paymentMethod}
                >
                    {processing ? (
                        <ActivityIndicator color="white" />
                    ) : (
                        <>
                            <Text style={styles.payBtnText}>Pay ₹{plan.price} Now</Text>
                            <Ionicons name="arrow-forward" size={20} color="white" style={{ marginLeft: 8 }} />
                        </>
                    )}
                </TouchableOpacity>
                <Text style={styles.termsText}>
                    By completing this purchase, you agree to our Terms of Service and Privacy Policy. Subscriptions renew automatically.
                </Text>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F9FAFB' },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: 'white' },
    headerTitle: { fontSize: 20, fontWeight: '800', color: '#111827' },
    backBtn: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
    scrollContent: { padding: 16 },
    
    sectionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
    sectionTitle: { fontSize: 20, fontWeight: '800', color: '#111827', marginLeft: 12 },
    
    summaryCard: { backgroundColor: 'white', borderRadius: 24, padding: 24, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 10, elevation: 3 },
    planInfoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 20 },
    summaryLabel: { fontSize: 12, fontWeight: '700', color: '#6B7280', letterSpacing: 1 },
    summaryPlanName: { fontSize: 24, fontWeight: '800', color: '#111827', marginTop: 4 },
    summaryPlanPrice: { fontSize: 18, fontWeight: '700', color: THEME_BLUE, marginTop: 4 },
    planIconContainer: { width: 64, height: 64, borderRadius: 16, backgroundColor: '#EBF5F5', justifyContent: 'center', alignItems: 'center' },
    
    priceDivider: { height: 1, backgroundColor: '#F3F4F6', marginVertical: 16 },
    priceRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
    priceLabel: { fontSize: 15, color: '#6B7280', fontWeight: '500' },
    priceValue: { fontSize: 15, color: '#111827', fontWeight: '700' },
    totalLabel: { fontSize: 18, fontWeight: '800', color: '#111827' },
    totalValue: { fontSize: 22, fontWeight: '800', color: '#111827' },
    
    paymentOption: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'white', padding: 16, borderRadius: 16, marginBottom: 12, borderWidth: 1, borderColor: '#F3F4F6' },
    paymentOptionActive: { borderColor: THEME_BLUE, backgroundColor: '#F0F9F9' },
    radioContainer: { marginRight: 16 },
    radioOuter: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#D1D5DB', justifyContent: 'center', alignItems: 'center' },
    radioInner: { width: 12, height: 12, borderRadius: 6, backgroundColor: THEME_BLUE },
    paymentIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#F9FAFB', justifyContent: 'center', alignItems: 'center', marginRight: 16 },
    paymentInfo: { flex: 1 },
    paymentLabel: { fontSize: 16, fontWeight: '700', color: '#111827' },
    paymentSub: { fontSize: 13, color: '#6B7280', marginTop: 2 },
    
    securityInfo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 24 },
    securityText: { fontSize: 14, color: '#9CA3AF', marginLeft: 8, fontWeight: '500' },
    
    footer: { padding: 24, backgroundColor: 'white', borderTopWidth: 1, borderTopColor: '#F3F4F6' },
    payBtn: { backgroundColor: THEME_BLUE, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 18, borderRadius: 16, marginBottom: 16 },
    payBtnText: { color: 'white', fontSize: 18, fontWeight: '700' },
    buyBtnDisabled: { backgroundColor: '#E5E7EB', opacity: 0.8 },
    termsText: { fontSize: 12, color: '#9CA3AF', textAlign: 'center', lineHeight: 18 },
});

