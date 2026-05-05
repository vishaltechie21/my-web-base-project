import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    SafeAreaView,
    Platform,
    StatusBar,
    FlatList,
    ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../hooks/useAuth';
import { LeadService } from '../services/leadService';
import type { Lead, DealStage } from '../types/lead';
import { useTheme } from '../context/ThemeContext';

type DealTabId = 'all' | 'won' | 'lost' | 'reopen' | 'unitRelease';

type Props = {
    navigation: any;
    route?: {
        params?: {
            initialTab?: DealTabId;
        };
    };
};

const DEAL_STAGES: DealStage[] = ['Qualified', 'Site Visit', 'Quotation', 'Negotiation', 'Closed Won', 'Closed Lost'];
export default function DealsScreen({ navigation, route }: Props) {
    const { user } = useAuth();
    const { theme, colors } = useTheme();
    const [leads, setLeads] = useState<Lead[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState<DealTabId>('all');

    const fetchLeads = useCallback(async () => {
        if (!user) return;

        try {
            setLoading(true);
            let data: Lead[] = [];

            if (user.role === 'administrator' || user.role === 'organization' || user.role === 'manager') {
                if (user.organization_id) {
                    data = await LeadService.getLeads(user.organization_id);
                }
            } else {
                data = await LeadService.getMyLeads(user.id);
            }

            // Filter for Deals
            data = data.filter(lead => lead.is_deal === true || (lead.deal_stage && DEAL_STAGES.includes(lead.deal_stage)));

            setLeads(data);
        } catch (error) {
            console.error('Error fetching deals:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user]);

    useEffect(() => {
        fetchLeads();
    }, [fetchLeads]);

    useEffect(() => {
        const nextTab = route?.params?.initialTab;
        if (!nextTab) return;
        setActiveTab(nextTab);
    }, [route?.params?.initialTab]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchLeads();
    };

    const formatDate = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const getPriorityColor = (priority: string | null) => {
        const isDark = theme === 'dark';
        switch (priority?.toLowerCase()) {
            case 'high': return { bg: isDark ? '#7F1D1D' : '#FEE2E2', text: isDark ? '#FCA5A5' : '#EF4444' };
            case 'medium': return { bg: isDark ? '#78350F' : '#FEF3C7', text: isDark ? '#FCD34D' : '#F59E0B' };
            case 'low': return { bg: isDark ? '#064E3B' : '#D1FAE5', text: isDark ? '#6EE7B7' : '#10B981' };
            default: return { bg: isDark ? '#0C4A6E' : '#E0F2FE', text: isDark ? '#7DD3FC' : '#0284C7' };
        }
    };

    const getStatusColor = (status: string | null) => {
        const isDark = theme === 'dark';
        switch (status) {
            case 'Qualified': return { bg: isDark ? '#115E59' : '#F0FDFA', text: isDark ? '#5EEAD4' : '#0F766E' };
            case 'Site Visit': return { bg: isDark ? '#7C2D12' : '#FFF7ED', text: isDark ? '#FDBA74' : '#EA580C' };
            case 'Quotation': return { bg: isDark ? '#78350F' : '#FEF3C7', text: isDark ? '#FCD34D' : '#D97706' };
            case 'Negotiation': return { bg: isDark ? '#581C87' : '#F3E8FF', text: isDark ? '#D8B4FE' : '#9333EA' };
            case 'Closed Won': return { bg: isDark ? '#064E3B' : '#DCFCE7', text: isDark ? '#6EE7B7' : '#16A34A' };
            case 'Closed Lost': return { bg: isDark ? '#7F1D1D' : '#FEE2E2', text: isDark ? '#FCA5A5' : '#DC2626' };
            default: return { bg: isDark ? '#334155' : '#F1F5F9', text: isDark ? '#94A3B8' : '#64748B' };
        }
    };

    const filteredLeads = leads.filter(lead => {
        if (activeTab === 'won') return lead.deal_stage === 'Closed Won';
        if (activeTab === 'lost') return lead.deal_stage === 'Closed Lost';
        if (activeTab === 'reopen') return false;
        if (activeTab === 'unitRelease') return false;
        return true;
    });

    const emptyStateText = () => {
        if (activeTab === 'won') return 'No won deals found';
        if (activeTab === 'lost') return 'No lost deals found';
        if (activeTab === 'reopen') return 'No reopen requests found';
        if (activeTab === 'unitRelease') return 'No unit release requests found';
        return 'No deals found';
    };

    const renderLeadItem = ({ item }: { item: Lead }) => {
        const priorityColors = getPriorityColor(item.priority || 'Normal');
        const statusColors = getStatusColor(item.deal_stage ?? null);
        const initials = item.full_name
            ? item.full_name.substring(0, 2).toUpperCase()
            : (item.first_name?.[0] || '') + (item.last_name?.[0] || '');

        return (
            <TouchableOpacity
                activeOpacity={0.7}
                style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                onPress={() => {
                    navigation.navigate('dealDetails', { lead: item });
                }}
            >
                <View style={styles.cardTop}>
                    <View style={[styles.avatar, { backgroundColor: theme === 'dark' ? colors.iconBackground : '#F0FDFA', borderColor: theme === 'dark' ? colors.border : '#CCFBF1' }]}>
                        <Text style={[styles.avatarText, { color: colors.primary }]}>{initials || 'L'}</Text>
                    </View>

                    <View style={styles.leadInfo}>
                        <View style={styles.nameRow}>
                            <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                                {item.full_name || 'Unnamed Deal'}
                            </Text>
                            <View style={styles.badgesContainer}>
                                <View style={[styles.priorityBadge, { backgroundColor: priorityColors.bg }]}>
                                    <Text style={[styles.priorityText, { color: priorityColors.text }]}>
                                        {item.priority || 'Normal'}
                                    </Text>
                                </View>
                                <View style={[styles.statusBadge, { backgroundColor: statusColors.bg }]}>
                                    <Text style={[styles.statusText, { color: statusColors.text }]}>
                                        {item.deal_stage || 'Qualified'}
                                    </Text>
                                </View>
                            </View>
                        </View>

                        <View style={styles.detailRow}>
                            <Ionicons name="location-outline" size={14} color={colors.subText} />
                            <Text style={[styles.detailText, { color: colors.subText }]} numberOfLines={1}>
                                {item.location || item.city || 'No Location'}
                            </Text>
                        </View>
                    </View>
                </View>

                <View style={[styles.divider, { backgroundColor: colors.border }]} />

                <View style={styles.cardBottom}>
                    <View style={styles.bottomItem}>
                        <Ionicons name="calendar-outline" size={14} color={colors.subText} />
                        <Text style={[styles.bottomText, { color: colors.subText }]}>{formatDate(item.created_at)}</Text>
                    </View>

                    <View style={styles.actions}>
                        {item.phone && (
                            <TouchableOpacity style={[styles.actionButton, { backgroundColor: theme === 'dark' ? colors.iconBackground : '#F0FDFA' }]}>
                                <Ionicons name="call" size={16} color={colors.primary} />
                                <Text style={[styles.actionText, { color: colors.primary }]}>{item.phone}</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </View>
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} backgroundColor={colors.headerBackground} />

            <View style={[styles.header, { backgroundColor: colors.headerBackground, borderBottomColor: colors.border }]}>
                <TouchableOpacity
                    onPress={() => navigation.goBack()}
                    style={styles.backButton}
                >
                    <Ionicons name="chevron-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Deal Management</Text>

                <View style={styles.headerActions}>
                    <View style={[styles.badgeContainer, { backgroundColor: colors.cardBackground }]}>
                        <Text style={[styles.badgeText, { color: colors.text }]}>{filteredLeads.length}</Text>
                    </View>
                    {/* NO ADD BUTTON HERE */}
                </View>
            </View>

            <View style={styles.content}>
                {loading && !refreshing ? (
                    <View style={styles.centerContainer}>
                        <ActivityIndicator size="large" color={colors.primary} />
                    </View>
                ) : (
                    <FlatList
                        data={filteredLeads}
                        keyExtractor={(item) => item.id}
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        ListEmptyComponent={
                            <View style={styles.centerContainer}>
                                <Text style={[styles.emptyText, { color: colors.subText }]}>{emptyStateText()}</Text>
                            </View>
                        }
                        renderItem={renderLeadItem}
                        contentContainerStyle={styles.listContent}
                        showsVerticalScrollIndicator={false}
                    />
                )}
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 2,
    },
    backButton: {
        padding: 4,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
    },
    headerActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    badgeContainer: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
    },
    badgeText: {
        fontSize: 12,
        fontWeight: '600',
    },
    content: {
        padding:10,
        height:'100%',
        flexDirection: 'column',
        alignItems:"flex-start",
       
    },
    centerContainer: { 
        
    },
    listContent: {
        paddingHorizontal: 16,
        height:'80%',     
    },
    card: {
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 3,
        borderWidth: 1,
    },
    cardTop: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
    },
    avatar: {
        width: 48,
        height: 48,
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
    },
    avatarText: {
        fontSize: 18,
        fontWeight: '700',
    },
    leadInfo: {
        flex: 1,
        marginLeft: 12,
    },
    nameRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 4,
    },
    name: {
        fontSize: 16,
        fontWeight: '700',
        flex: 1,
        marginRight: 8,
    },
    priorityBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    priorityText: {
        fontSize: 10,
        fontWeight: '700',
        textTransform: 'uppercase',
    },
    badgesContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    statusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    statusText: {
        fontSize: 10,
        fontWeight: '700',
        textTransform: 'uppercase',
    },
    detailRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    detailText: {
        fontSize: 13,
        marginLeft: 4,
        flex: 1,
    },
    divider: {
        height: 1,
        marginBottom: 12,
    },
    cardBottom: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    bottomItem: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    bottomText: {
        fontSize: 12,
        marginLeft: 6,
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    actionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 20,
    },
    actionText: {
        fontSize: 12,
        fontWeight: '600',
        marginLeft: 4,
    },
    emptyText: {
        fontSize: 16,
        fontWeight: '500',
    },
});
