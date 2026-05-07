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
    Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../hooks/useAuth';
import { LeadService } from '../services/leadService';
import type { Lead } from '../types/lead';
import { useTheme } from '../context/ThemeContext';
import AssignAgentModal from '../components/modals/AssignAgentModal';

type Props = {
    navigation: any;
    route: any;
};

export default function LeadsScreen({ navigation, route }: Props) {
    const { user } = useAuth();
    const { theme, colors } = useTheme();
    const filter = route.params?.filter;
    const [leads, setLeads] = useState<Lead[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [assignModalVisible, setAssignModalVisible] = useState(false);
    const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);

    const handleAssign = async (agentId: string, agentName: string) => {
        if (!selectedLeadId || !user) return;
        
        const lead = leads.find(l => l.id === selectedLeadId);
        if (!lead) return;
        const isInitialAssignment = !lead.assigned_to;

        try {
            const { error } = await LeadService.assignLead(
                selectedLeadId,
                lead.organization_id,
                agentId,
                agentName,
                { id: user.id, name: user.name },
                lead.assigned_to || null,
                isInitialAssignment
            );

            if (error) {
                 Alert.alert('Error', 'Failed to assign lead');
                 return;
            }
            
            fetchLeads();
            Alert.alert('Success', `Lead assigned to ${agentName}`);
        } catch (error) {
            console.error('Error assigning lead:', error);
            Alert.alert('Error', 'Failed to assign lead');
        }
    };

    const fetchLeads = useCallback(async () => {
        if (!user) return;

        try {
            setLoading(true);
            let data: Lead[] = [];

            if (user.role === 'administrator' || user.role === 'organization' || user.role === 'manager') {
                if (user.organization_id) {
                    data = await LeadService.getLeads(user.organization_id);
                }
            } else if (user.role === 'channel_partner') {
                data = await LeadService.getChannelPartnerLeads(user.id);
            } else {
                data = await LeadService.getMyLeads(user.id);
            }

            if (filter) {
                data = data.filter(lead => lead.status === filter);
            }

            setLeads(data);
        } catch (error) {
            console.error('Error fetching leads:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user, filter]);

    useEffect(() => {
        fetchLeads();
    }, [fetchLeads]);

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
            case 'new': return { bg: isDark ? '#0C4A6E' : '#E0F2FE', text: isDark ? '#7DD3FC' : '#0284C7' };
            case 'contacted': return { bg: isDark ? '#064E3B' : '#DCFCE7', text: isDark ? '#6EE7B7' : '#16A34A' };
            case 'Contacted': return { bg: isDark ? '#064E3B' : '#DCFCE7', text: isDark ? '#6EE7B7' : '#16A34A' };
            case 'interested': return { bg: isDark ? '#581C87' : '#F3E8FF', text: isDark ? '#D8B4FE' : '#9333EA' };
            case 'converted': return { bg: isDark ? '#064E3B' : '#DCFCE7', text: isDark ? '#6EE7B7' : '#16A34A' };
            case 'not_interested': return { bg: isDark ? '#334155' : '#F1F5F9', text: isDark ? '#94A3B8' : '#64748B' };
            case 'Not Contacted': return { bg: isDark ? '#334155' : '#F1F5F9', text: isDark ? '#94A3B8' : '#64748B' };
            case 'Attempted to Contact': return { bg: isDark ? '#78350F' : '#FEF3C7', text: isDark ? '#FCD34D' : '#D97706' };
            case 'Junk Lead': return { bg: isDark ? '#7F1D1D' : '#FEE2E2', text: isDark ? '#FCA5A5' : '#DC2626' };
            default: return { bg: isDark ? '#334155' : '#F1F5F9', text: isDark ? '#94A3B8' : '#64748B' };
        }
    };

    const isContactedStatus = (status: string | null | undefined) => {
        if (!status) return false;
        const normalized = status.toString().toLowerCase().replace(/\s+/g, '');
        return normalized === 'contacted' || normalized === 'contected' || normalized === 'converted';
    };

    const handleConvertToDeal = async (lead: Lead) => {
        try {
            const updates: Partial<Lead> = {
                status: 'Qualified',
                is_deal: true,
                deal_stage: 'Qualified'
            };

            const { error } = await LeadService.updateLeadDetails(lead.id, updates);

            if (error) {
                Alert.alert('Error', 'Failed to convert lead');
                return;
            }

            setLeads(prevLeads =>
                prevLeads.map(item =>
                    item.id === lead.id ? { ...item, ...updates } : item
                )
            );

            navigation.navigate('dealDetails', { lead: { ...lead, ...updates } });
        } catch (error) {
            console.error('Error converting lead:', error);
            Alert.alert('Error', 'Failed to convert lead');
        }
    };

    const renderLeadItem = ({ item }: { item: Lead }) => {
        const priorityColors = getPriorityColor(item.priority || 'Normal');
        const statusColors = getStatusColor(item.status);
        const initials = item.full_name
            ? item.full_name.substring(0, 2).toUpperCase()
            : (item.first_name?.[0] || '') + (item.last_name?.[0] || '');

        return (
            <TouchableOpacity
                activeOpacity={0.7}
                style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                onPress={() => {
                    navigation.navigate('leadDetails', { lead: item });
                }}
            >
                <View style={styles.cardTop}>
                    {/* Avatar */}
                    <View style={[styles.avatar, { backgroundColor: theme === 'dark' ? colors.iconBackground : '#E0F2F1', borderColor: theme === 'dark' ? colors.border : '#CCFBF1' }]}>
                        <Text style={[styles.avatarText, { color: colors.primary }]}>{initials || 'L'}</Text>
                    </View>

                    {/* Main Info */}
                    <View style={styles.leadInfo}>
                        <View style={styles.nameRow}>
                            <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                                {item.full_name || 'Unnamed Lead'}
                            </Text>
                            <View style={styles.badgesContainer}>
                                <View style={[styles.priorityBadge, { backgroundColor: priorityColors.bg }]}>
                                    <Text style={[styles.priorityText, { color: priorityColors.text }]}>
                                        {item.priority || 'Normal'}
                                    </Text>
                                </View>
                                <View style={[styles.statusBadge, { backgroundColor: statusColors.bg }]}>
                                    <Text style={[styles.statusText, { color: statusColors.text }]}>
                                        {item.status || 'New'}
                                    </Text>
                                </View>
                                {item.assigned_to && (
                                    <View style={[styles.assignedBadge, { backgroundColor: theme === 'dark' ? '#0F766E' : '#CCFBF1' }]}>
                                        <Text style={[styles.assignedText, { color: theme === 'dark' ? '#99F6E4' : '#0F766E' }]}>
                                            Assigned
                                        </Text>
                                    </View>
                                )}
                            </View>
                        </View>

                        <View style={styles.detailRow}>
                            <Ionicons name="location-outline" size={14} color={colors.subText} />
                            <Text style={[styles.detailText, { color: colors.subText }]} numberOfLines={1}>
                                {item.location || item.city || 'No Location'}
                            </Text>
                        </View>
                        {item.assigned_user?.name && (
                            <View style={styles.detailRow}>
                                <Ionicons name="person-outline" size={14} color={colors.subText} />
                                <Text style={[styles.detailText, { color: colors.subText }]} numberOfLines={1}>
                                    {item.assigned_user.name}
                                </Text>
                            </View>
                        )}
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
                            <TouchableOpacity style={[styles.actionButton, styles.phoneAction, { backgroundColor: theme === 'dark' ? colors.iconBackground : '#E0F2F1' }]}>
                                <Ionicons name="call" size={16} color={colors.primary} />
                                <Text style={[styles.actionText, { color: colors.primary }]} numberOfLines={1}>{item.phone}</Text>
                            </TouchableOpacity>
                        )}
                        {isContactedStatus(item.status) && !item.is_deal && (
                            <TouchableOpacity
                                style={[styles.actionButton, styles.convertAction, { backgroundColor: theme === 'dark' ? '#5B21B6' : '#8B5CF6' }]}
                                onPress={() => handleConvertToDeal(item)}
                            >
                                <Ionicons name="briefcase-outline" size={16} color="#fff" />
                                <Text style={[styles.actionText, { color: '#fff', marginLeft: 4 }]}>Convert to Deal</Text>
                            </TouchableOpacity>
                        )}
                        {user?.role === 'channel_partner' && (
                            <TouchableOpacity 
                                style={[styles.actionButton, styles.assignAction, { backgroundColor: theme === 'dark' ? colors.iconBackground : '#E0F2F1' }]}
                                onPress={() => {
                                    setSelectedLeadId(item.id);
                                    setAssignModalVisible(true);
                                }}
                            >
                                <Ionicons name="person-add" size={16} color={colors.primary} />
                                <Text style={[styles.actionText, { color: colors.primary, marginLeft: 4 }]}>
                                    {item.assigned_to ? 'Reassign' : 'Assign'}
                                </Text>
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

            {/* Header */}
            <View style={[styles.header, { backgroundColor: colors.headerBackground, borderBottomColor: colors.border }]}>
                <TouchableOpacity
                    onPress={() => navigation.goBack()}
                    style={styles.backButton}
                >
                    <Ionicons name="chevron-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Lead Management</Text>

                <View style={styles.headerActions}>
                    <View style={[styles.badgeContainer, { backgroundColor: colors.cardBackground }]}>
                        <Text style={[styles.badgeText, { color: colors.text }]}>{leads.length}</Text>
                    </View>
                    <TouchableOpacity
                        onPress={() => navigation.navigate('createLead')}
                        style={styles.addButton}
                    >
                        <Ionicons name="add-circle" size={32} color={colors.primary} />
                    </TouchableOpacity>
                </View>
            </View>

            {/* List Content */}
            <View style={styles.content}>
                {loading && !refreshing ? (
                    <View style={styles.centerContainer}>
                        <ActivityIndicator size="large" color={colors.primary} />
                    </View>
                ) : (
                    <FlatList
                        data={leads}
                        keyExtractor={(item) => item.id}
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        ListEmptyComponent={
                            <View style={styles.centerContainer}>
                                <Text style={[styles.emptyText, { color: colors.subText }]}>No leads found</Text>
                            </View>
                        }
                        renderItem={renderLeadItem}
                        contentContainerStyle={styles.listContent}
                        showsVerticalScrollIndicator={false}
                    />
                )}
            </View>
            <AssignAgentModal 
                visible={assignModalVisible}
                onClose={() => setAssignModalVisible(false)}
                onAssign={handleAssign}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        // backgroundColor set dynamically
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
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
    headerActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    addButton: {
        // padding: 4,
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
        flex: 1,
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    listContent: {
        padding: 16,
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
    assignedBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
    },
    assignedText: {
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
        flexWrap: 'wrap',
        gap: 8,
    },
    bottomItem: {
        flexDirection: 'row',
        alignItems: 'center',
        marginRight: 8,
    },
    bottomText: {
        fontSize: 12,
        marginLeft: 6,
    },
    actions: {
        flexDirection: 'row',
        alignItems: 'center',
        flexShrink: 1,
        flexWrap: 'wrap',
        justifyContent: 'flex-end',
        gap: 8,
    },
    actionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 20,
    },
    phoneAction: {
        maxWidth: '70%',
    },
    convertAction: {
        marginLeft: 8,
    },
    assignAction: {
        marginLeft: 8,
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
