import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    SafeAreaView,
    Platform,
    StatusBar,
    ActivityIndicator,
    RefreshControl
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../hooks/useAuth';
import { LeadService } from '../services/leadService';
import type { Lead } from '../types/lead';

type Props = {
    navigation: any;
};

export default function SiteVisitScreen({ navigation }: Props) {
    const { theme, colors } = useTheme();
    const { user } = useAuth();
    const [visits, setVisits] = useState<Lead[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'Overview' | 'Timeline'>('Overview');

    const fetchVisits = useCallback(async () => {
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

            const siteVisits = data.filter(lead => lead.deal_stage === 'Site Visit');
            setVisits(siteVisits);
        } catch (error) {
            console.error('Error fetching site visits:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user]);

    useEffect(() => {
        fetchVisits();
    }, [fetchVisits]);

    const onRefresh = () => {
        setRefreshing(true);
        fetchVisits();
    };

    const formatDate = (dateString: string | null | undefined) => {
        if (!dateString) return 'N/A';
        return new Date(dateString).toLocaleDateString('en-US', {
            month: 'long',
            day: 'numeric',
            year: 'numeric'
        });
    };

    const formatTime = (timeValue: string | null | undefined) => {
        if (!timeValue) return 'N/A';
        if (/^\d{1,2}:\d{2}$/.test(timeValue)) return timeValue;
        return new Date(timeValue).toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} backgroundColor={colors.headerBackground} />

            {/* Header */}
            <View style={[styles.header, { backgroundColor: colors.headerBackground, borderBottomColor: colors.border }]}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <Ionicons name="chevron-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Site Visit</Text>
                <View style={[styles.badgeContainer, { borderColor: theme === 'dark' ? colors.primary : '#87CEEB' }]}>
                    <Text style={[styles.badgeText, { color: theme === 'dark' ? colors.primary : '#0091EA' }]}>{visits.length}</Text>
                </View>
            </View>

            {/* Tabs */}
            <View style={[styles.tabsContainer, { backgroundColor: colors.headerBackground, borderBottomColor: colors.border }]}>
                <TouchableOpacity
                    style={[styles.tab, activeTab === 'Overview' && { borderBottomColor: theme === 'dark' ? '#38BDF8' : '#0056D2' }]}
                    onPress={() => setActiveTab('Overview')}
                >
                    <Ionicons
                        name="person-outline"
                        size={18}
                        color={activeTab === 'Overview' ? (theme === 'dark' ? '#38BDF8' : '#0056D2') : colors.subText}
                    />
                    <Text style={[styles.tabText, { color: colors.subText }, activeTab === 'Overview' && { color: theme === 'dark' ? '#38BDF8' : '#0056D2' }]}>
                        Overview
                    </Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={[styles.tab, activeTab === 'Timeline' && { borderBottomColor: theme === 'dark' ? '#38BDF8' : '#0056D2' }]}
                    onPress={() => setActiveTab('Timeline')}
                >
                    <MaterialCommunityIcons
                        name="history"
                        size={18}
                        color={activeTab === 'Timeline' ? (theme === 'dark' ? '#38BDF8' : '#0056D2') : colors.subText}
                    />
                    <Text style={[styles.tabText, { color: colors.subText }, activeTab === 'Timeline' && { color: theme === 'dark' ? '#38BDF8' : '#0056D2' }]}>
                        Timeline
                    </Text>
                </TouchableOpacity>
            </View>

            <View style={styles.content}>
                {activeTab === 'Overview' ? (
                    <ScrollView
                        contentContainerStyle={styles.scrollContent}
                        showsVerticalScrollIndicator={false}
                        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.text} />}
                    >
                        {loading && !refreshing ? (
                            <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />
                        ) : visits.length === 0 ? (
                            <View style={styles.emptyContainer}>
                                <Text style={[styles.emptyText, { color: colors.subText }]}>No site visits scheduled</Text>
                            </View>
                        ) : (
                            visits.map((item) => (
                                <TouchableOpacity
                                    key={item.id}
                                    style={[
                                        styles.cardContainer,
                                        { backgroundColor: colors.cardBackground },
                                        selectedId === item.id ? { borderColor: colors.primary, borderWidth: 2 } : { borderColor: colors.border },
                                    ]}
                                    onPress={() => setSelectedId(item.id)}
                                    activeOpacity={0.7}
                                >
                                    <View style={styles.detailRow}>
                                        <Text style={[styles.detailLabel, { color: colors.text }]}>Name</Text>
                                        <Text style={[styles.detailValue, { color: colors.subText }]}>
                                            {item.full_name || `${item.first_name} ${item.last_name}`}
                                        </Text>
                                    </View>
                                    <View style={styles.detailRow}>
                                        <Text style={[styles.detailLabel, { color: colors.text }]}>Visit Date</Text>
                                        <Text style={[styles.detailValue, { color: colors.subText }]}>{formatDate(item.date)}</Text>
                                    </View>
                                    <View style={styles.detailRow}>
                                        <Text style={[styles.detailLabel, { color: colors.text }]}>Visit Time</Text>
                                        <Text style={[styles.detailValue, { color: colors.subText }]}>{formatTime(item.time)}</Text>
                                    </View>
                                    <View style={styles.detailRow}>
                                        <Text style={[styles.detailLabel, { color: colors.text }]}>Contacts</Text>
                                        <Text style={[styles.detailValue, { color: colors.subText }]}>{item.phone || 'N/A'}</Text>
                                    </View>
                                    <View style={styles.detailRow}>
                                        <Text style={[styles.detailLabel, { color: colors.text }]}>Preferred Site</Text>
                                        <Text style={[styles.detailValue, { color: colors.subText }]}>{item.project_interested || item.location || 'Any'}</Text>
                                    </View>
                                </TouchableOpacity>
                            ))
                        )}
                    </ScrollView>
                ) : (
                    <View style={styles.emptyContainer}>
                        <Text style={[styles.emptyText, { color: colors.subText }]}>Timeline View Coming Soon</Text>
                    </View>
                )}
            </View>

            {/* Decorative Circle Bottom Left */}
            <View style={[styles.decorativeCircle, { backgroundColor: colors.primary, opacity: 0.1 }]} />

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
        paddingHorizontal: 20,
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
    badgeContainer: {
        width: 24,
        height: 24,
        borderRadius: 12,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    badgeText: {
        fontSize: 12,
        fontWeight: '600',
    },
    scrollContent: {
        padding: 20,
    },
    cardContainer: {
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
        borderWidth: 1,
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.05,
                shadowRadius: 4,
            },
            android: {
                elevation: 2,
            },
        }),
    },
    detailRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    detailLabel: {
        fontSize: 14,
        fontWeight: '700',
        flex: 1,
    },
    detailValue: {
        fontSize: 14,
        fontWeight: '500',
        textAlign: 'right',
        flex: 1.5,
    },
    decorativeCircle: {
        position: 'absolute',
        bottom: -20,
        left: -20,
        width: 80,
        height: 80,
        borderRadius: 40,
    },
    tabsContainer: {
        flexDirection: 'row',
        borderBottomWidth: 1,
    },
    tab: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 12,
        borderBottomWidth: 2,
        borderBottomColor: 'transparent',
    },
    tabText: {
        fontWeight: '600',
        fontSize: 14,
    },
    content: {
        flex: 1,
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 40,
    },
    emptyText: {
        fontSize: 16,
        fontWeight: '500',
    },
});
