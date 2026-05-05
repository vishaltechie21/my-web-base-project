import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    SafeAreaView,
    TouchableOpacity,
    ScrollView,
    ActivityIndicator,
    Alert,
    StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PropertyService } from '../services/propertyService';
import { useTheme } from '../context/ThemeContext';

const THEME_BLUE = '#20B1A9';

export default function SubscriptionPlansScreen({ navigation }: any) {
    const { colors } = useTheme();
    const [loading, setLoading] = useState(true);
    const [plans, setPlans] = useState<any[]>([]);
    const [activeSub, setActiveSub] = useState<any>(null);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            setLoading(true);
            const userId = await PropertyService.getUserId();
            const [plansData, currentSub] = await Promise.all([
                PropertyService.getSubscriptionPlans(),
                PropertyService.getActiveSubscription(userId)
            ]);
            setPlans(plansData);
            setActiveSub(currentSub);
        } catch (error: any) {
            Alert.alert('Error', error.message || 'Failed to load subscription info');
        } finally {
            setLoading(false);
        }
    };

    const handlePurchase = (plan: any) => {
        navigation.navigate('checkout', { plan });
    };

    const PlanCard = ({ plan, highlight, badge }: { plan: any, highlight?: boolean, badge?: string }) => {
        const isCurrent = activeSub?.plan_id === plan.id;
        
        return (
            <View style={[
                styles.planCard, 
                { backgroundColor: colors.cardBackground, borderColor: highlight ? THEME_BLUE : '#E5E7EB' },
                highlight && styles.planCardHighlight
            ]}>
                {highlight && (
                    <View style={styles.popularBadge}>
                        <Text style={styles.popularBadgeText}>MOST POPULAR</Text>
                    </View>
                )}
                
                <View style={styles.planHeader}>
                    <View style={styles.planTitleContainer}>
                        <Text style={[styles.planName, { color: colors.text }]}>{plan.plan_name}</Text>
                        {badge && (
                            <View style={styles.entryBadge}>
                                <Text style={styles.entryBadgeText}>{badge}</Text>
                            </View>
                        )}
                    </View>
                    
                    <View style={styles.priceContainer}>
                        <Text style={[styles.currency, { color: colors.text }]}>₹</Text>
                        <Text style={[styles.priceValue, { color: colors.text }]}>{plan.price}</Text>
                        <Text style={styles.priceDuration}>/month</Text>
                    </View>
                    
                    <Text style={styles.planDesc}>Perfect for {plan.plan_name === 'Basic' ? 'individuals just getting started' : 'growing businesses needing more power'}.</Text>
                </View>

                <TouchableOpacity 
                    style={[
                        styles.chooseBtn, 
                        highlight ? styles.chooseBtnPrimary : styles.chooseBtnSecondary,
                        isCurrent && styles.buyBtnDisabled
                    ]} 
                    onPress={() => !isCurrent && handlePurchase(plan)}
                    disabled={isCurrent}
                >
                    <Text style={[styles.chooseBtnText, highlight ? styles.textWhite : { color: '#374151' }]}>
                        {isCurrent ? 'Current Plan' : 'Choose Plan'}
                    </Text>
                </TouchableOpacity>

                <View style={styles.featuresList}>
                    <View style={styles.featureItem}>
                        <Ionicons name="checkmark-circle" size={20} color={THEME_BLUE} />
                        <Text style={[styles.featureText, { color: colors.text }]}>{plan.max_active_listings === 999999 ? 'Unlimited' : plan.max_active_listings} Max Active Listing</Text>
                    </View>
                    <View style={styles.featureItem}>
                        <Ionicons name="checkmark-circle" size={20} color={THEME_BLUE} />
                        <Text style={[styles.featureText, { color: colors.text }]}>Standard Placement</Text>
                    </View>
                    <View style={styles.featureItem}>
                        <Ionicons name="checkmark-circle" size={20} color={THEME_BLUE} />
                        <Text style={[styles.featureText, { color: colors.text }]}>Basic Reports</Text>
                    </View>
                    <View style={styles.featureItem}>
                        <Ionicons name={plan.plan_name === 'Basic' ? 'close-circle' : 'checkmark-circle'} size={20} color={plan.plan_name === 'Basic' ? '#D1D5DB' : THEME_BLUE} />
                        <Text style={[styles.featureText, { color: plan.plan_name === 'Basic' ? '#9CA3AF' : colors.text }]}>Advanced Analytics</Text>
                    </View>
                </View>
            </View>
        );
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: '#F9FAFB' }]}>
            <StatusBar barStyle="dark-content" />
            
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color="#1F2937" />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Subscription Plans</Text>
                <View style={{ width: 44 }} />
            </View>

            {loading ? (
                <View style={styles.centerContent}>
                    <ActivityIndicator size="large" color={THEME_BLUE} />
                </View>
            ) : (
                <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                    <View style={styles.heroSection}>
                        <Text style={styles.heroTitle}>Choose the right plan for your business</Text>
                        <Text style={styles.heroSub}>
                            Unlock premium features and scale your operations with Maxpine. 
                            Flexible solutions for businesses of all sizes.
                        </Text>
                    </View>

                    {plans.map((plan, index) => (
                        <PlanCard 
                            key={plan.id} 
                            plan={plan} 
                            highlight={plan.plan_name === 'Professional'} 
                            badge={plan.plan_name === 'Basic' ? 'ENTRY' : plan.plan_name === 'Enterprise' ? 'BEST VALUE' : undefined}
                        />
                    ))}

                    <View style={styles.enterpriseCard}>
                        <Text style={styles.enterpriseTitle}>Need a custom enterprise solution?</Text>
                        <Text style={styles.enterpriseSub}>
                            Our team can help design a plan that fits your unique business workflow and volume requirements.
                        </Text>
                        <TouchableOpacity style={styles.contactSalesBtn}>
                            <Text style={styles.contactSalesBtnText}>Contact Sales</Text>
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: 'white' },
    headerTitle: { fontSize: 18, fontWeight: '700', color: '#1F2937' },
    backBtn: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
    centerContent: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    scrollContent: { padding: 16, paddingBottom: 40 },
    heroSection: { alignItems: 'center', marginBottom: 32, marginTop: 10 },
    heroTitle: { fontSize: 28, fontWeight: '800', color: '#111827', textAlign: 'center', lineHeight: 36, letterSpacing: -0.5 },
    heroSub: { fontSize: 16, color: '#6B7280', textAlign: 'center', marginTop: 12, lineHeight: 24, paddingHorizontal: 10 },
    
    planCard: { 
        borderRadius: 24, 
        borderWidth: 1, 
        padding: 24, 
        marginBottom: 24, 
        position: 'relative',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    planCardHighlight: {
        borderWidth: 2,
        shadowOpacity: 0.1,
        shadowRadius: 15,
        elevation: 5,
    },
    popularBadge: {
        position: 'absolute',
        top: -14,
        alignSelf: 'center',
        backgroundColor: THEME_BLUE,
        paddingHorizontal: 16,
        paddingVertical: 4,
        borderRadius: 20,
    },
    popularBadgeText: { color: 'white', fontSize: 12, fontWeight: '800' },
    
    planHeader: { marginBottom: 24 },
    planTitleContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    planName: { fontSize: 20, fontWeight: '800', marginRight: 8 },
    entryBadge: { backgroundColor: '#F3F4F6', paddingHorizontal: 10, paddingVertical: 2, borderRadius: 6 },
    entryBadgeText: { fontSize: 10, fontWeight: '800', color: '#6B7280' },
    
    priceContainer: { flexDirection: 'row', alignItems: 'baseline', marginBottom: 12 },
    currency: { fontSize: 24, fontWeight: '700', marginRight: 2 },
    priceValue: { fontSize: 40, fontWeight: '800' },
    priceDuration: { fontSize: 16, color: '#6B7280', marginLeft: 4, fontWeight: '500' },
    
    planDesc: { fontSize: 14, color: '#6B7280', lineHeight: 20 },
    
    chooseBtn: { paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginBottom: 24 },
    chooseBtnPrimary: { backgroundColor: THEME_BLUE },
    chooseBtnSecondary: { backgroundColor: '#F3F4F6' },
    chooseBtnText: { fontSize: 16, fontWeight: '700' },
    textWhite: { color: 'white' },
    buyBtnDisabled: { backgroundColor: '#E5E7EB', opacity: 0.8 },
    
    featuresList: { gap: 16 },
    featureItem: { flexDirection: 'row', alignItems: 'center' },
    featureText: { fontSize: 15, marginLeft: 12, fontWeight: '500' },
    
    enterpriseCard: { 
        backgroundColor: '#EBF5F5', 
        borderRadius: 24, 
        padding: 24, 
        marginTop: 16,
        alignItems: 'center'
    },
    enterpriseTitle: { fontSize: 22, fontWeight: '800', color: '#111827', textAlign: 'center' },
    enterpriseSub: { fontSize: 15, color: '#4B5563', textAlign: 'center', marginTop: 12, lineHeight: 22 },
    contactSalesBtn: { backgroundColor: THEME_BLUE, paddingHorizontal: 32, paddingVertical: 14, borderRadius: 12, marginTop: 24 },
    contactSalesBtnText: { color: 'white', fontSize: 16, fontWeight: '700' },
});
