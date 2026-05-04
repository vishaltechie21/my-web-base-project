import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    SafeAreaView,
    TouchableOpacity,
    ScrollView,
    Dimensions,
    StatusBar,
    ActivityIndicator,
    RefreshControl,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { vibrate } from '../utils/haptics';
import { useAuth } from '../hooks/useAuth';
import { PropertyService } from '../services/propertyService';
import { LeadService } from '../services/leadService';

const { width } = Dimensions.get('window');

export default function PerformanceAnalyticsScreen({ navigation }: any) {
    const { colors, theme } = useTheme();
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState('Overview');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    
    const [statsData, setStatsData] = useState({
        totalRevenue: 0,
        salesRate: 0,
        totalLeads: 0,
        convertedLeads: 0,
        monthlyPerformance: [] as { month: string, value: number }[],
    });

    const loadAnalytics = useCallback(async () => {
        if (!user) return;
        
        try {
            setLoading(true);
            
            // 1. Fetch properties and leads in parallel
            const [properties, leads] = await Promise.all([
                PropertyService.getMyProperties(),
                LeadService.getMyLeads(user.id)
            ]);

            // 2. Calculate Revenue
            const soldProperties = properties.filter(p => p.status === 'sold');
            const totalRevenue = soldProperties.reduce((sum, p) => sum + (Number(p.sold_price) || 0), 0);

            // 3. Calculate Sales Rate (Sold / Total)
            const salesRate = properties.length > 0 ? (soldProperties.length / properties.length) * 100 : 0;

            // 4. Calculate Lead Conversion
            const convertedLeadsCount = leads.filter(l => 
                l.status?.toLowerCase() === 'converted' || 
                (l as any).deal_stage === 'Closed Won'
            ).length;

            // 5. Monthly Performance (last 6 months)
            const months = [];
            const now = new Date();
            for (let i = 5; i >= 0; i--) {
                const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
                const monthName = d.toLocaleString('en-US', { month: 'short' }).toUpperCase();
                
                // Count sales in this month
                const monthSales = soldProperties.filter(p => {
                    if (!p.sold_date) return false;
                    const sd = new Date(p.sold_date);
                    return sd.getMonth() === d.getMonth() && sd.getFullYear() === d.getFullYear();
                }).length;

                months.push({ month: monthName, value: monthSales });
            }

            setStatsData({
                totalRevenue,
                salesRate,
                totalLeads: leads.length,
                convertedLeads: convertedLeadsCount,
                monthlyPerformance: months
            });

        } catch (error) {
            console.error('Failed to load analytics:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user]);

    useEffect(() => {
        loadAnalytics();
    }, [loadAnalytics]);

    const onRefresh = () => {
        setRefreshing(true);
        loadAnalytics();
    };

    const stats = [
        { 
            label: 'TOTAL REVENUE', 
            value: `₹${statsData.totalRevenue.toLocaleString()}`, 
            change: '+0%', // Future: compare with prev period
            icon: 'cash', 
            color: colors.success 
        },
        { 
            label: 'SALES RATE', 
            value: `${statsData.salesRate.toFixed(1)}%`, 
            change: '+0%', 
            icon: 'home-variant', 
            color: colors.primary 
        },
    ];

    const leadConversion = [
        { label: 'TOTAL LEADS', value: statsData.totalLeads, color: colors.primary, progress: 1 },
        { 
            label: 'CONVERTED', 
            value: statsData.convertedLeads, 
            color: colors.success, 
            progress: statsData.totalLeads > 0 ? (statsData.convertedLeads / statsData.totalLeads) : 0 
        },
    ];

    if (loading && !refreshing) {
        return (
            <View style={[styles.center, { backgroundColor: colors.background }]}>
                <ActivityIndicator size="large" color={colors.primary} />
            </View>
        );
    }

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} />
            
            {/* Header */}
            <View style={[styles.header, { backgroundColor: colors.cardBackground }]}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Performance Analytics</Text>
                <TouchableOpacity style={styles.notificationBtn}>
                    <Ionicons name="notifications-outline" size={24} color={colors.text} />
                </TouchableOpacity>
            </View>

            {/* Tabs */}
            <View style={[styles.tabsRow, { backgroundColor: colors.cardBackground }]}>
                {['Overview', 'Revenue', 'Leads'].map((tab) => (
                    <TouchableOpacity 
                        key={tab} 
                        style={[styles.tabBtn, activeTab === tab && styles.tabBtnActive]}
                        onPress={() => { vibrate(); setActiveTab(tab); }}
                    >
                        <Text style={[styles.tabText, { color: activeTab === tab ? colors.primary : colors.subText }]}>{tab}</Text>
                        {activeTab === tab && <View style={[styles.activeTabIndicator, { backgroundColor: colors.primary }]} />}
                    </TouchableOpacity>
                ))}
            </View>

            <ScrollView 
                showsVerticalScrollIndicator={false} 
                contentContainerStyle={styles.scrollContent}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
            >
                {/* Stats Grid */}
                <View style={styles.statsGrid}>
                    {stats.map((stat, idx) => (
                        <View key={idx} style={[styles.statCard, { backgroundColor: colors.cardBackground }]}>
                            <View style={styles.statHeader}>
                                <Text style={styles.statLabel}>{stat.label}</Text>
                                <MaterialCommunityIcons name={stat.icon as any} size={20} color={stat.color} />
                            </View>
                            <Text style={[styles.statValue, { color: colors.text }]} numberOfLines={1}>{stat.value}</Text>
                            <View style={styles.changeRow}>
                                <Ionicons name="trending-up" size={16} color={colors.success} />
                                <Text style={[styles.changeText, { color: colors.success }]}>{stat.change}</Text>
                            </View>
                        </View>
                    ))}
                </View>

                {/* Monthly Performance Chart */}
                <View style={[styles.chartCard, { backgroundColor: colors.cardBackground }]}>
                    <View style={styles.chartHeader}>
                        <Text style={[styles.chartTitle, { color: colors.text }]}>Sales Performance</Text>
                        <TouchableOpacity>
                            <Ionicons name="information-circle-outline" size={20} color={colors.subText} />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.chartContainer}>
                        <View style={styles.barsRow}>
                            {statsData.monthlyPerformance.map((item, idx) => {
                                const maxValue = Math.max(...statsData.monthlyPerformance.map(m => m.value), 1);
                                const barHeight = (item.value / maxValue) * 150;
                                return (
                                    <View key={idx} style={styles.barColumn}>
                                        <View style={[
                                            styles.bar, 
                                            { 
                                                height: Math.max(barHeight, 5), 
                                                backgroundColor: idx === statsData.monthlyPerformance.length - 1 ? colors.primary : colors.primary + '30' 
                                            }
                                        ]} />
                                        <Text style={styles.monthLabel}>{item.month}</Text>
                                    </View>
                                );
                            })}
                        </View>
                    </View>
                </View>

                {/* Lead Conversion Funnel */}
                <View style={[styles.funnelCard, { backgroundColor: colors.cardBackground }]}>
                    <Text style={[styles.chartTitle, { color: colors.text, marginBottom: 20 }]}>Lead Conversion</Text>
                    {leadConversion.map((item, idx) => (
                        <View key={idx} style={styles.funnelItem}>
                            <View style={styles.funnelLabelRow}>
                                <Text style={styles.funnelLabel}>{item.label}</Text>
                                <Text style={[styles.funnelValue, { color: colors.text }]}>{item.value.toLocaleString()}</Text>
                            </View>
                            <View style={[styles.progressBg, { backgroundColor: colors.background }]}>
                                <View style={[styles.progressFill, { width: `${item.progress * 100}%`, backgroundColor: item.color }]} />
                            </View>
                        </View>
                    ))}
                    
                    <View style={styles.conversitionRateRow}>
                        <Text style={styles.funnelLabel}>Conversion Rate</Text>
                        <Text style={[styles.rateValue, { color: colors.primary }]}>
                            {statsData.totalLeads > 0 ? ((statsData.convertedLeads / statsData.totalLeads) * 100).toFixed(1) : 0}%
                        </Text>
                    </View>
                </View>

                {/* Listing Status Distribution */}
                <View style={[styles.funnelCard, { backgroundColor: colors.cardBackground }]}>
                    <Text style={[styles.chartTitle, { color: colors.text, marginBottom: 20 }]}>Deal Pipeline Summary</Text>
                    <Text style={[styles.funnelLabel, { marginBottom: 15 }]}>
                        You have converted <Text style={{ color: colors.primary }}>{statsData.convertedLeads}</Text> leads into successful property sales this year. 
                        Focus on expanding your listings to increase total revenue.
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
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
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
    notificationBtn: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
        position: 'relative',
    },
    notificationBadge: {
        position: 'absolute',
        top: 8,
        right: 8,
        width: 10,
        height: 10,
        borderRadius: 5,
        borderWidth: 2,
    },
    tabsRow: {
        flexDirection: 'row',
        paddingHorizontal: 16,
        paddingTop: 10,
    },
    tabBtn: {
        paddingVertical: 12,
        marginRight: 24,
        position: 'relative',
    },
    tabBtnActive: {
    },
    tabText: {
        fontSize: 16,
        fontWeight: '600',
    },
    activeTabIndicator: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: 3,
        borderTopLeftRadius: 3,
        borderTopRightRadius: 3,
    },
    scrollContent: {
        padding: 16,
        paddingBottom: 40,
    },
    filtersRow: {
        flexDirection: 'row',
        marginBottom: 20,
        gap: 12,
    },
    filterBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.05)',
        gap: 8,
    },
    filterText: {
        fontSize: 14,
        fontWeight: '600',
    },
    statsGrid: {
        flexDirection: 'row',
        gap: 16,
        marginBottom: 20,
    },
    statCard: {
        flex: 1,
        padding: 16,
        borderRadius: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 10,
        elevation: 2,
    },
    statHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    statLabel: {
        fontSize: 10,
        fontWeight: 'bold',
        color: '#64748B',
        letterSpacing: 0.5,
        marginBottom: 8,
    },
    statValue: {
        fontSize: 22,
        fontWeight: 'bold',
        marginBottom: 4,
    },
    changeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    changeText: {
        fontSize: 12,
        fontWeight: '600',
    },
    chartCard: {
        padding: 20,
        borderRadius: 20,
        marginBottom: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 12,
        elevation: 4,
    },
    chartHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    chartTitle: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    chartContainer: {
        height: 200,
        justifyContent: 'flex-end',
    },
    barsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        paddingBottom: 20,
    },
    barColumn: {
        alignItems: 'center',
        width: (width - 100) / 6,
    },
    bar: {
        width: 30,
        borderRadius: 6,
    },
    monthLabel: {
        fontSize: 10,
        color: '#94A3B8',
        fontWeight: 'bold',
        marginTop: 8,
    },
    chartLine: {
        position: 'absolute',
        bottom: 50,
        left: 0,
        right: 0,
        borderTopWidth: 2,
        opacity: 0.3,
    },
    funnelCard: {
        padding: 20,
        borderRadius: 20,
        marginBottom: 20,
    },
    funnelItem: {
        marginBottom: 16,
    },
    funnelLabelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    funnelLabel: {
        fontSize: 12,
        fontWeight: 'bold',
        color: '#64748B',
    },
    funnelValue: {
        fontSize: 14,
        fontWeight: 'bold',
    },
    progressBg: {
        height: 10,
        borderRadius: 5,
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        borderRadius: 5,
    },
    conversitionRateRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 20,
        paddingTop: 20,
        borderTopWidth: 1,
        borderTopColor: 'rgba(0,0,0,0.05)',
    },
    rateValue: {
        fontSize: 20,
        fontWeight: 'bold',
    },
    calendarCard: {
        padding: 20,
        borderRadius: 20,
    },
    calendarHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    calendarTitle: {
        fontSize: 16,
        fontWeight: 'bold',
    },
    daysHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 15,
    },
    dayHeaderText: {
        width: (width - 80) / 7,
        textAlign: 'center',
        fontSize: 12,
        color: '#94A3B8',
        fontWeight: 'bold',
    },
    daysGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
    },
    dayBtn: {
        width: (width - 80) / 7,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 8,
    },
    dayText: {
        fontSize: 14,
        fontWeight: '600',
    }
});
