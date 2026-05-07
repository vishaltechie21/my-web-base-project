import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    SafeAreaView,
    Platform,
    StatusBar,
    ScrollView,
    Alert,
    FlatList,
    RefreshControl,
    ActivityIndicator,
    Linking,
    Modal
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import type { Lead, LeadStatus } from '../types/lead';
import { TimelineService } from '../services/timelineService';
import type { TimelineEvent } from '../types/timeline';
import { LeadService } from '../services/leadService';
import { useTheme } from '../context/ThemeContext';

type Props = {
    navigation: any;
    route: {
        params: {
            lead: Lead;
        };
    };
};

export default function LeadDetailsScreen({ navigation, route }: Props) {
    const { lead } = route.params;
    const { theme, colors } = useTheme();
    const [activeTab, setActiveTab] = useState<'Overview' | 'Timeline'>('Overview');

    // Timeline State
    const [timelineEvents, setTimelineEvents] = useState<TimelineEvent[]>([]);
    const [loadingTimeline, setLoadingTimeline] = useState(false);
    const [refreshingTimeline, setRefreshingTimeline] = useState(false);

    // Status State
    const [statusModalVisible, setStatusModalVisible] = useState(false);
    const [successModalVisible, setSuccessModalVisible] = useState(false);
    const [currentStatus, setCurrentStatus] = useState<LeadStatus>(lead.status || 'Not Contacted');

    const STATUS_OPTIONS: LeadStatus[] = [
        'Not Contacted',
        'Attempted to Contact',
        'Contacted',
        'Junk Lead',
    ];

    const isContactedStatus = (status: LeadStatus | string | null | undefined) => {
        if (!status) return false;
        const normalized = status.toString().toLowerCase().replace(/\s+/g, '');
        return normalized === 'contacted' || normalized === 'contected' || normalized === 'converted';
    };

    const handleStatusChange = async (newStatus: LeadStatus) => {
        setStatusModalVisible(false);
        if (newStatus === currentStatus) return;

        try {
            const { error } = await LeadService.updateLeadDetails(lead.id, { status: newStatus });

            if (error) {
                Alert.alert('Error', 'Failed to update status');
                return;
            }

            setCurrentStatus(newStatus);
            fetchTimeline();

            // Show custom success modal for any status update
            setSuccessModalVisible(true);
            setTimeout(() => {
                setSuccessModalVisible(false);
            }, 2000);
        } catch (err) {
            console.error('Status update error:', err);
            Alert.alert('Error', 'An unexpected error occurred');
        }
    };

    const handleConvertToDeal = async () => {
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

            setCurrentStatus('Qualified'); // Update UI status
            setSuccessModalVisible(true);
            setTimeout(() => {
                setSuccessModalVisible(false);
                navigation.navigate('dealDetails', {
                    lead: {
                        ...lead,
                        ...updates
                    }
                });
            }, 2000);
        } catch (err) {
            console.error('Convert deal error:', err);
        }
    };

    const fetchTimeline = useCallback(async () => {
        try {
            setLoadingTimeline(true);
            const events = await TimelineService.getEventsByLead(lead.id);
            setTimelineEvents(events);
        } catch (error) {
            console.error('Error fetching timeline:', error);
        } finally {
            setLoadingTimeline(false);
            setRefreshingTimeline(false);
        }
    }, [lead.id]);

    useEffect(() => {
        if (activeTab === 'Timeline') {
            fetchTimeline();
        }
    }, [activeTab, fetchTimeline]);

    const onRefreshTimeline = () => {
        setRefreshingTimeline(true);
        fetchTimeline();
    };

    const formatDate = (dateString: string | null | undefined) => {
        if (!dateString) return 'N/A';
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const formatTimelineDate = (dateString: string) => {
        const date = new Date(dateString);
        return date.toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
            hour: 'numeric',
            minute: 'numeric',
            hour12: true
        });
    };

    const initials = lead.full_name
        ? lead.full_name.substring(0, 2).toUpperCase()
        : (lead.first_name?.[0] || '') + (lead.last_name?.[0] || 'L');

    const renderHeader = () => (
        <View style={[styles.header, { backgroundColor: colors.headerBackground, borderBottomColor: colors.border }]}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                <Ionicons name="arrow-back" size={24} color={colors.text} />
            </TouchableOpacity>

            <View style={styles.headerContent}>
                <View style={[styles.avatar, { backgroundColor: colors.primary, borderColor: colors.border }]}>
                    <Text style={[styles.avatarText, { color: '#fff' }]}>{initials}</Text>
                </View>
                <View style={styles.headerTexts}>
                    <Text style={[styles.headerName, { color: colors.text }]}>
                        {lead.full_name || `${lead.first_name} ${lead.last_name}`}
                    </Text>
                    <Text style={[styles.headerSubtitle, { color: colors.subText }]}>Lead Details & Information</Text>
                </View>
            </View>

            <TouchableOpacity
                style={[styles.statusDropdown, { backgroundColor: colors.cardBackground, borderColor: colors.border }, currentStatus === 'Qualified' && { opacity: 0.8 }]}
                onPress={() => setStatusModalVisible(true)}
                disabled={currentStatus === 'Qualified'}
            >
                <View style={styles.statusIcon}>
                    <Ionicons
                        name={isContactedStatus(currentStatus) ? 'checkmark-circle' : 'time'}
                        size={16}
                        color={colors.text}
                    />
                </View>
                <Text style={[styles.statusText, { color: colors.text }]} numberOfLines={1}>
                    {currentStatus || 'Select Status'}
                </Text>
                {currentStatus !== 'Qualified' && <Ionicons name="chevron-down" size={16} color={colors.subText} />}
            </TouchableOpacity>
        </View>
    );

    const renderTabs = () => (
        <View style={[styles.tabsContainer, { backgroundColor: colors.headerBackground, borderBottomColor: colors.border }]}>
            <TouchableOpacity
                style={[styles.tab, activeTab === 'Overview' && { borderBottomColor: colors.primary }]}
                onPress={() => setActiveTab('Overview')}
            >
                <Ionicons
                    name="person-outline"
                    size={18}
                    color={activeTab === 'Overview' ? colors.primary : colors.subText}
                />
                <Text style={[styles.tabText, { color: colors.subText }, activeTab === 'Overview' && { color: colors.primary }]}>
                    Overview
                </Text>
            </TouchableOpacity>

            <TouchableOpacity
                style={[styles.tab, activeTab === 'Timeline' && { borderBottomColor: colors.primary }]}
                onPress={() => setActiveTab('Timeline')}
            >
                <MaterialCommunityIcons
                    name="history"
                    size={18}
                    color={activeTab === 'Timeline' ? colors.primary : colors.subText}
                />
                <Text style={[styles.tabText, { color: colors.subText }, activeTab === 'Timeline' && { color: colors.primary }]}>
                    Timeline
                </Text>
            </TouchableOpacity>
        </View>
    );

    const renderDetailItem = (icon: any, label: string, value: string | null | undefined, isLink = false, rightAction?: React.ReactNode) => (
        <View style={[styles.detailItem, { borderColor: colors.border }]}>
            <View style={styles.detailIconContainer}>
                {/* Clone icon with theme color */}
                {React.cloneElement(icon, { color: colors.primary })}
            </View>
            <View style={styles.detailContent}>
                <Text style={[styles.detailLabel, { color: colors.subText }]}>{label}</Text>
                <Text style={[styles.detailValue, { color: colors.text }, isLink && { color: colors.primary }]} numberOfLines={1}>
                    {value || 'N/A'}
                </Text>
            </View>
            {rightAction && <View style={{ marginLeft: 8 }}>{rightAction}</View>}
        </View>
    );

    const renderOverview = () => (
        <ScrollView style={styles.scrollContent} showsVerticalScrollIndicator={false}>
            {/* Task Buttons */}
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 16 }}
                contentContainerStyle={{ flexDirection: 'row', gap: 8, paddingHorizontal: 4 }}
            >
                <TouchableOpacity
                    style={[styles.taskButton, { backgroundColor: theme === 'dark' ? '#B45309' : '#F59E0B' }]}
                    onPress={() => navigation.navigate('openTask', { leadId: lead.id, leadName: lead.full_name, taskStatus: 'Open' })}
                >
                    <Ionicons name="folder-open-outline" size={18} color="#fff" />
                    <Text style={styles.taskButtonText}>Open Tasks</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.taskButton, { backgroundColor: theme === 'dark' ? '#0F766E' : '#14B8A6' }]}
                    onPress={() => navigation.navigate('createTask', { leadId: lead.id, leadName: lead.full_name })}
                >
                    <Ionicons name="add-circle-outline" size={18} color="#fff" />
                    <Text style={styles.taskButtonText}>Create Task</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.taskButton, { backgroundColor: theme === 'dark' ? '#991B1B' : '#EF4444' }]}
                    onPress={() => navigation.navigate('openTask', { leadId: lead.id, leadName: lead.full_name, taskStatus: 'Closed' })}
                >
                    <Ionicons name="checkmark-circle-outline" size={18} color="#fff" />
                    <Text style={styles.taskButtonText}>Closed Tasks</Text>
                </TouchableOpacity>
                {isContactedStatus(currentStatus) && (
                    <TouchableOpacity
                        style={[styles.taskButton, { backgroundColor: theme === 'dark' ? '#5B21B6' : '#8B5CF6' }]}
                        onPress={handleConvertToDeal}
                    >
                        <MaterialCommunityIcons name="briefcase-plus-outline" size={18} color="#fff" />
                        <Text style={styles.taskButtonText}>Convert to Deal</Text>
                    </TouchableOpacity>
                )}
                <TouchableOpacity
                    style={[styles.editButton, { backgroundColor: theme === 'dark' ? colors.iconBackground : '#F1F5F9' }]}
                    onPress={() => navigation.navigate('createLead', { lead: lead })}
                >
                    <Ionicons name="create-outline" size={18} color={colors.text} />
                    <Text style={[styles.editButtonText, { color: colors.text }]}>Edit</Text>
                </TouchableOpacity>
            </ScrollView>

            {/* Personal Information */}
            <View style={[styles.sectionCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                <View style={[styles.sectionHeader, { backgroundColor: theme === 'dark' ? colors.iconBackground : '#F8FAFC', borderBottomColor: colors.border }]}>
                    <Ionicons name="person" size={18} color={colors.primary} />
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Personal Information</Text>
                </View>
                <View style={styles.sectionBody}>
                    {renderDetailItem(
                        <Ionicons name="person-outline" size={16} />,
                        'Full Name',
                        lead.full_name || `${lead.first_name} ${lead.last_name}`
                    )}
                    {renderDetailItem(
                        <Ionicons name="mail-outline" size={16} />,
                        'Email',
                        lead.email
                    )}
                    {renderDetailItem(
                        <Ionicons name="call-outline" size={16} />,
                        'Phone',
                        lead.phone,
                        false,
                        lead.phone ? (
                            <TouchableOpacity
                                onPress={() => Linking.openURL(`tel:${lead.phone}`)}
                                style={{
                                    width: 32,
                                    height: 32,
                                    borderRadius: 16,
                                    backgroundColor: theme === 'dark' ? '#064E3B' : '#ECFDF5',
                                    justifyContent: 'center',
                                    alignItems: 'center'
                                }}
                            >
                                <Ionicons name="call" size={16} color="#10B981" />
                            </TouchableOpacity>
                        ) : undefined
                    )}
                </View>
            </View>

            {/* Site Visit */}
            <View style={[styles.sectionCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                <View style={[styles.sectionHeader, { backgroundColor: theme === 'dark' ? colors.iconBackground : '#F8FAFC', borderBottomColor: colors.border }]}>
                    <Ionicons name="location" size={18} color={colors.primary} />
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Site Visit</Text>
                </View>
                <View style={styles.sectionBody}>
                    <View style={styles.simpleRow}>
                        <Text style={[styles.detailLabel, { color: colors.subText }]}>Preferred Site</Text>
                        <Text style={[styles.detailValue, { color: colors.text }]}>{lead.location || 'All Projects'}</Text>
                    </View>
                </View>
            </View>

            {/* Lead Details */}
            <View style={[styles.sectionCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                <View style={[styles.sectionHeader, { backgroundColor: theme === 'dark' ? colors.iconBackground : '#F8FAFC', borderBottomColor: colors.border }]}>
                    <Ionicons name="information-circle" size={18} color={colors.primary} />
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Lead Details</Text>
                </View>
                <View style={styles.gridBody}>
                    <View style={[styles.gridItem, { borderColor: colors.border }]}>
                        <Ionicons name="log-in-outline" size={16} color={colors.primary} style={{ marginBottom: 4 }} />
                        <Text style={[styles.detailLabel, { color: colors.subText }]}>Lead Source</Text>
                        <Text style={[styles.detailValue, { color: colors.text }]}>{lead.lead_source || 'N/A'}</Text>
                    </View>
                    <View style={[styles.gridItem, { borderColor: colors.border }]}>
                        <Ionicons name="calendar-outline" size={16} color={colors.primary} style={{ marginBottom: 4 }} />
                        <Text style={[styles.detailLabel, { color: colors.subText }]}>Lead Date and Time</Text>
                        <Text style={[styles.detailValue, { color: colors.text }]}>{formatDate(lead.created_at)}</Text>
                    </View>
                    <View style={[styles.gridItem, { borderColor: colors.border }]}>
                        <Ionicons name="globe-outline" size={16} color={colors.primary} style={{ marginBottom: 4 }} />
                        <Text style={[styles.detailLabel, { color: colors.subText }]}>Website</Text>
                        <Text style={[styles.detailValue, { color: colors.primary }]} numberOfLines={1}>maxpinegroup.in</Text>
                    </View>
                    <View style={[styles.gridItem, { borderColor: colors.border }]}>
                        <Ionicons name="link-outline" size={16} color={colors.primary} style={{ marginBottom: 4 }} />
                        <Text style={[styles.detailLabel, { color: colors.subText }]}>Web Page</Text>
                        <Text style={[styles.detailValue, { color: colors.primary }]} numberOfLines={1}>Unknown</Text>
                    </View>
                </View>
            </View>

            <View style={{ height: 20 }} />
        </ScrollView>
    );

    const renderTimelineEvent = ({ item, index }: { item: TimelineEvent, index: number }) => {
        let iconName = 'ellipse';
        let iconColor = '#CBD5E1';

        switch (item.event_type) {
            case 'document':
                iconName = 'document-text';
                iconColor = '#3B82F6';
                break;
            case 'call':
                iconName = 'call';
                iconColor = '#10B981';
                break;
            case 'status_change':
                iconName = 'swap-horizontal';
                iconColor = '#F59E0B';
                break;
            case 'assignment':
                iconName = 'person-add';
                iconColor = '#8B5CF6';
                break;
            default:
                iconName = 'information-circle';
                iconColor = '#64748B';
        }

        const isLast = index === timelineEvents.length - 1;

        return (
            <View style={styles.timelineItem}>
                {/* Line & Dot */}
                <View style={styles.timelineLeft}>
                    <View style={[styles.timelineIconContainer, { backgroundColor: iconColor + '20' }]}>
                        <Ionicons name={iconName as any} size={16} color={iconColor} />
                    </View>
                    {!isLast && <View style={[styles.timelineLine, { backgroundColor: colors.border }]} />}
                </View>

                {/* Content */}
                <View style={styles.timelineContent}>
                    <View style={styles.timelineHeader}>
                        <Text style={[styles.timelineTitle, { color: colors.text }]}>{item.title}</Text>
                        <Text style={[styles.timelineDate, { color: colors.subText }]}>{formatTimelineDate(item.event_date || item.created_at || '')}</Text>
                    </View>
                    {item.description && (
                        <Text style={[styles.timelineDescription, { color: colors.subText }]}>{item.description}</Text>
                    )}
                    <Text style={[styles.timelineAuthor, { color: colors.subText }]}>By: System</Text>
                </View>
            </View>
        );
    };

    const renderTimeline = () => (
        <View style={[styles.timelineContainer, { backgroundColor: colors.background }]}>
            {loadingTimeline && !refreshingTimeline ? (
                <View style={styles.centerContainer}>
                    <ActivityIndicator size="large" color={theme === 'dark' ? '#38BDF8' : '#0056D2'} />
                </View>
            ) : (
                <FlatList
                    data={timelineEvents}
                    keyExtractor={(item) => item.id}
                    renderItem={renderTimelineEvent}
                    contentContainerStyle={styles.timelineList}
                    refreshControl={
                        <RefreshControl refreshing={refreshingTimeline} onRefresh={onRefreshTimeline} tintColor={colors.text} />
                    }
                    ListEmptyComponent={
                        <View style={styles.centerContainer}>
                            <Text style={[styles.emptyText, { color: colors.subText }]}>No timeline events found</Text>
                        </View>
                    }
                />
            )}
        </View>
    );

    const renderStatusModal = () => (
        <Modal
            visible={statusModalVisible}
            transparent={true}
            animationType="fade"
            onRequestClose={() => setStatusModalVisible(false)}
        >
            <TouchableOpacity
                style={styles.modalOverlay}
                activeOpacity={1}
                onPress={() => setStatusModalVisible(false)}
            >
                <View style={[styles.dropdownMenu, { backgroundColor: colors.cardBackground }]}>
                    {STATUS_OPTIONS.map((status, index) => {
                        const currentIndex = STATUS_OPTIONS.indexOf(currentStatus as LeadStatus);
                        const isPreviousStatus = index < currentIndex;
                        const isJunkDisabled = isContactedStatus(currentStatus) && status === 'Junk Lead';
                        const isDisabled = isPreviousStatus || isJunkDisabled;

                        return (
                            <TouchableOpacity
                                key={status}
                                disabled={isDisabled}
                                style={[
                                    styles.dropdownItem,
                                    currentStatus === status && { backgroundColor: theme === 'dark' ? colors.iconBackground : '#F0F9FF' },
                                    isDisabled && styles.dropdownItemDisabled
                                ]}
                                onPress={() => handleStatusChange(status)}
                            >
                                <Text style={[
                                    styles.dropdownItemText,
                                    { color: colors.text },
                                    currentStatus === status && { color: theme === 'dark' ? '#38BDF8' : '#0056D2' },
                                    isDisabled && styles.dropdownItemTextDisabled
                                ]}>
                                    {status}
                                </Text>
                                {currentStatus === status && (
                                    <Ionicons name="checkmark" size={18} color={theme === 'dark' ? '#38BDF8' : '#0056D2'} />
                                )}
                            </TouchableOpacity>
                        );
                    })}
                </View>
            </TouchableOpacity>
        </Modal>
    );

    const renderSuccessModal = () => (
        <Modal
            visible={successModalVisible}
            transparent={true}
            animationType="fade"
        >
            <View style={styles.successModalOverlay}>
                <View style={[styles.successModalContent, { backgroundColor: colors.cardBackground }]}>
                    <View style={styles.successIconContainer}>
                        <Ionicons name="checkmark" size={40} color="#84CC16" />
                    </View>
                    <Text style={[styles.successTitle, { color: colors.text }]}>Success!</Text>
                    <Text style={[styles.successMessage, { color: colors.subText }]}>
                        {isContactedStatus(currentStatus)
                            ? 'Lead marked as Contacted and moved to Deals section'
                            : 'Status and description updated successfully'}
                    </Text>
                </View>
            </View>
        </Modal>
    );

    return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} backgroundColor={colors.headerBackground} />
            {renderHeader()}
            {renderTabs()}
            <View style={[styles.content, { backgroundColor: colors.background }]}>
                {activeTab === 'Overview' ? renderOverview() : renderTimeline()}
            </View>
            {renderStatusModal()}
            {renderSuccessModal()}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    },
    header: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    backButton: {
        padding: 4,
        marginRight: 8,
    },
    headerContent: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 10,
        borderWidth: 1,
    },
    avatarText: {
        fontSize: 16,
        fontWeight: 'bold',
    },
    headerTexts: {
        flex: 1,
    },
    headerName: {
        fontSize: 16,
        fontWeight: 'bold',
        textTransform: 'uppercase',
    },
    headerSubtitle: {
        fontSize: 12,
    },
    statusDropdown: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 8,
        minWidth: 140,
        justifyContent: 'space-between',
        height: 40,
    },
    statusIcon: {
        marginRight: 6,
    },
    statusText: {
        fontSize: 13,
        fontWeight: '600',
        flex: 1,
        marginRight: 8,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.2)',
        justifyContent: 'flex-start',
        paddingTop: Platform.OS === 'ios' ? 120 : 100,
        alignItems: 'flex-end',
        paddingRight: 16,
    },
    dropdownMenu: {
        borderRadius: 8,
        padding: 4,
        width: 200,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 3.84,
        elevation: 5,
    },
    dropdownItem: {
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 6,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    dropdownItemText: {
        fontSize: 14,
    },
    dropdownItemDisabled: {
        opacity: 0.5,
    },
    dropdownItemTextDisabled: {
        color: '#94A3B8',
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
        paddingVertical: 12,
        paddingHorizontal: 16,
        gap: 6,
        borderBottomWidth: 2,
        borderBottomColor: 'transparent',
    },
    tabText: {
        fontSize: 14,
        fontWeight: '600',
    },
    content: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 20,
    },
    taskButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 6,
        gap: 6,
    },
    taskButtonText: {
        color: '#fff',
        fontSize: 13,
        fontWeight: '600',
    },
    editButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 6,
        gap: 6,
        marginLeft: 'auto',
    },
    editButtonText: {
        fontSize: 13,
        fontWeight: '600',
    },
    sectionCard: {
        borderRadius: 8,
        marginBottom: 16,
        borderWidth: 1,
        overflow: 'hidden',
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 12,
        borderBottomWidth: 1,
        gap: 8,
    },
    sectionTitle: {
        fontSize: 14,
        fontWeight: '700',
    },
    sectionBody: {
        padding: 16,
        gap: 16,
    },
    detailItem: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderRadius: 6,
        padding: 12,
    },
    detailIconContainer: {
        marginRight: 12,
    },
    detailContent: {
        flex: 1,
    },
    detailLabel: {
        fontSize: 12,
        marginBottom: 2,
    },
    detailValue: {
        fontSize: 14,
        fontWeight: '600',
    },
    simpleRow: {
        gap: 4,
    },
    gridBody: {
        padding: 16,
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 16,
    },
    gridItem: {
        width: '47%',
        borderWidth: 1,
        borderRadius: 6,
        padding: 12,
    },
    timelineContainer: {
        flex: 1,
    },
    timelineList: {
        padding: 16,
    },
    timelineItem: {
        flexDirection: 'row',
    },
    timelineLeft: {
        alignItems: 'center',
        marginRight: 12,
        width: 20,
    },
    timelineIconContainer: {
        width: 20,
        height: 20,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 4,
    },
    timelineLine: {
        width: 2,
        flex: 1,
        backgroundColor: '#E2E8F0',
    },
    timelineContent: {
        flex: 1,
        paddingBottom: 24,
    },
    timelineHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 4,
    },
    timelineTitle: {
        fontSize: 14,
        fontWeight: '600',
    },
    timelineDate: {
        fontSize: 12,
    },
    timelineDescription: {
        fontSize: 13,
        marginTop: 2,
        marginBottom: 4,
    },
    timelineAuthor: {
        fontSize: 11,
    },
    emptyText: {
        fontSize: 14,
    },
    successModalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    successModalContent: {
        width: '80%',
        backgroundColor: '#fff',
        borderRadius: 16,
        padding: 24,
        alignItems: 'center',
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 4,
        elevation: 5,
    },
    successIconContainer: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: '#ECFCCB',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    successTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        marginBottom: 8,
    },
    successMessage: {
        fontSize: 14,
        textAlign: 'center',
    },
});
