import React, { useCallback, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    SafeAreaView,
    TouchableOpacity,
    FlatList,
    StatusBar,
    ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { vibrate } from '../utils/haptics';
import { FinancialService, FinancialTransaction } from '../services/financialService';
import { useAuth } from '../hooks/useAuth';

export default function PaymentRequestsScreen({ navigation }: any) {
    const { colors, theme } = useTheme();
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState('All');
    const [loading, setLoading] = useState(true);
    const [allRequests, setAllRequests] = useState<FinancialTransaction[]>([]);
    const [filteredRequests, setFilteredRequests] = useState<FinancialTransaction[]>([]);

    const loadRequests = useCallback(async () => {
        if (!user?.id) return;
        try {
            setLoading(true);
            const data = await FinancialService.getTransactions(user.id, 'request');
            setAllRequests(data);
        } catch (error) {
            console.error('Failed to load payment requests', error);
        } finally {
            setLoading(false);
        }
    }, [user?.id]);

    const filterData = useCallback(() => {
        if (activeTab === 'All') {
            setFilteredRequests(allRequests);
        } else if (activeTab === 'Incoming') {
            setFilteredRequests(allRequests.filter(r => r.status === 'pending' || r.status === 'overdue'));
        } else if (activeTab === 'Overdue') {
            setFilteredRequests(allRequests.filter(r => r.status === 'overdue'));
        }
    }, [activeTab, allRequests]);

    React.useEffect(() => {
        loadRequests();
    }, [loadRequests]);

    React.useEffect(() => {
        filterData();
    }, [filterData]);

    const renderRequestItem = ({ item }: { item: FinancialTransaction }) => (
        <View style={[styles.requestCard, { backgroundColor: colors.cardBackground }]}>
            <View style={styles.cardInfo}>
                <View style={[styles.propertyThumb, { backgroundColor: colors.border, justifyContent: 'center', alignItems: 'center' }]}>
                    <Ionicons name="home-outline" size={30} color={colors.subText} />
                </View>
                <View style={styles.details}>
                    <View style={styles.statusRow}>
                        <Text style={[styles.propertyTitle, { color: colors.text }]} numberOfLines={1}>{item.property?.title || 'Unknown Property'}</Text>
                        <View style={[
                            styles.statusBadge, 
                            { backgroundColor: item.status === 'overdue' ? colors.error + '15' : (item.status === 'paid' || item.status === 'completed') ? colors.success + '15' : colors.warning + '15' }
                        ]}>
                            <Text style={[
                                styles.statusText, 
                                { color: item.status === 'overdue' ? colors.error : (item.status === 'paid' || item.status === 'completed') ? colors.success : colors.warning }
                            ]}>{item.status.toUpperCase()}</Text>
                        </View>
                    </View>
                    <Text style={[styles.tenantText, { color: colors.subText }]}>Related: {item.related_person?.name || item.related_person?.full_name || 'Anonymous'}</Text>
                    <Text style={[styles.amountText, { color: colors.primary }]}>₹{item.amount.toLocaleString()} <Text style={{ fontSize: 13, fontWeight: 'normal', color: colors.subText }}>• {new Date(item.transaction_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</Text></Text>
                </View>
            </View>

            <View style={styles.actionsRow}>
                {item.status !== 'paid' && item.status !== 'completed' ? (
                    <>
                        <TouchableOpacity style={[styles.primaryAction, { backgroundColor: colors.primary }]} onPress={() => vibrate()}>
                            <Text style={[styles.primaryActionText, { color: colors.white }]}>Send Reminder</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={[styles.secondaryAction, { backgroundColor: colors.background }]} onPress={() => vibrate()}>
                            <Ionicons name="ellipsis-horizontal" size={20} color={colors.text} />
                        </TouchableOpacity>
                    </>
                ) : (
                    <View style={[styles.paidAction, { backgroundColor: colors.background }]}>
                        <Text style={[styles.paidActionText, { color: colors.subText }]}>Payment Completed</Text>
                    </View>
                )}
            </View>
        </View>
    );

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} />

            {/* Header */}
            <View style={[styles.header, { backgroundColor: colors.background }]}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Payment Requests</Text>
                <TouchableOpacity style={styles.searchBtn}>
                    <Ionicons name="search" size={24} color={colors.text} />
                </TouchableOpacity>
            </View>

            {/* Tabs */}
            <View style={[styles.tabsRow, { borderBottomColor: colors.border + '30' }]}>
                {['All', 'Incoming', 'Overdue'].map((tab) => (
                    <TouchableOpacity 
                        key={tab} 
                        style={[styles.tabItem, activeTab === tab && styles.tabItemActive]}
                        onPress={() => { vibrate(); setActiveTab(tab); }}
                    >
                        <Text style={[
                            styles.tabText, 
                            { color: activeTab === tab ? colors.primary : colors.subText }
                        ]}>{tab}</Text>
                        {activeTab === tab && <View style={[styles.tabIndicator, { backgroundColor: colors.primary }]} />}
                    </TouchableOpacity>
                ))}
            </View>

            {loading ? (
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </View>
            ) : (
                <FlatList
                    data={filteredRequests}
                    keyExtractor={(item) => item.id}
                    renderItem={renderRequestItem}
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                    ListHeaderComponent={
                        <View style={styles.listHeader}>
                            <Text style={[styles.sectionTitle, { color: colors.text }]}>{activeTab} Requests</Text>
                            <Text style={[styles.monthLabel, { color: colors.subText }]}>{new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' }).toUpperCase()}</Text>
                        </View>
                    }
                    ListEmptyComponent={
                        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 100 }}>
                            <Ionicons name="receipt-outline" size={60} color={colors.border} />
                            <Text style={{ color: colors.subText, marginTop: 10 }}>No requests found</Text>
                        </View>
                    }
                />
            )}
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
    searchBtn: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    tabsRow: {
        flexDirection: 'row',
        paddingHorizontal: 16,
        borderBottomWidth: 1,
    },
    tabItem: {
        paddingVertical: 15,
        marginRight: 30,
        position: 'relative',
    },
    tabItemActive: {},
    tabText: {
        fontSize: 15,
        fontWeight: 'bold',
    },
    tabIndicator: {
        position: 'absolute',
        bottom: -1,
        left: 0,
        right: 0,
        height: 3,
        borderRadius: 3,
    },
    listContent: {
        padding: 16,
        paddingBottom: 30,
    },
    listHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    monthLabel: {
        fontSize: 12,
        fontWeight: 'bold',
        letterSpacing: 1,
    },
    requestCard: {
        borderRadius: 20,
        padding: 16,
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 10,
        elevation: 3,
    },
    cardInfo: {
        flexDirection: 'row',
        marginBottom: 16,
    },
    propertyThumb: {
        width: 80,
        height: 80,
        borderRadius: 12,
    },
    details: {
        flex: 1,
        marginLeft: 15,
        justifyContent: 'center',
    },
    statusRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 5,
    },
    propertyTitle: {
        fontSize: 15,
        fontWeight: 'bold',
        flex: 1,
        marginRight: 8,
    },
    statusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    statusText: {
        fontSize: 10,
        fontWeight: 'bold',
    },
    tenantText: {
        fontSize: 13,
        marginBottom: 5,
    },
    amountText: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    actionsRow: {
        flexDirection: 'row',
        gap: 12,
    },
    primaryAction: {
        flex: 1,
        height: 48,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    primaryActionText: {
        fontSize: 15,
        fontWeight: 'bold',
    },
    secondaryAction: {
        width: 48,
        height: 48,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    paidAction: {
        flex: 1,
        height: 44,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    paidActionText: {
        fontSize: 14,
        fontWeight: '600',
    },
    viewDetailsBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        height: 44,
        borderRadius: 10,
        marginTop: 0,
        position: 'relative'
    },
    viewDetailsBtnText: {
        fontSize: 14,
        fontWeight: 'bold',
    },
    miniMoreBtn: {
        position: 'absolute',
        right: 12,
    }
});
