import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    SafeAreaView,
    Platform,
    StatusBar,
    FlatList,
    TextInput,
    ScrollView,
    Modal,
} from 'react-native';
import { Ionicons, Feather, AntDesign } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

type Props = {
    navigation: any;
    route: any;
};

// Filter Types
type FilterType = 'all' | 'calls' | 'emails' | 'meetings';

const FILTERS: { id: FilterType; label: string }[] = [
    { id: 'all', label: 'All Tasks' },
    { id: 'calls', label: 'Calls' },
    { id: 'emails', label: 'Emails' },
    { id: 'meetings', label: 'Meetings' },
];

type TaskItem = {
    id: string;
    type: 'call' | 'meeting' | 'email';
    title: string;
    priority: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
    status: 'OPEN' | 'CLOSED';
    description?: string;
    meetingDateTime?: string;
    dueDateTime?: string;
    leadName?: string;
    creatorName?: string;
    creatorRole?: string;
    createdAt?: string;
};

const TASK_DATA: TaskItem[] = [
    {
        id: '1',
        type: 'call',
        title: 'Explain all details about pro',
        priority: 'NORMAL',
        status: 'OPEN',
        description: 'testing completed',
        dueDateTime: 'Due: 06/02/2026 at 13:12',
        leadName: 'sunil',
        creatorName: 'vishal',
        creatorRole: 'Agent',
        createdAt: '30/01/2026',
    },
    {
        id: '2',
        type: 'call',
        title: 'generating test call task',
        priority: 'LOW',
        status: 'OPEN',
        description: '',
        dueDateTime: 'Due: 31/01/2026 at 10:14',
        leadName: 'anish',
        creatorName: 'Anish Pandey',
        creatorRole: 'Agent',
        createdAt: '30/01/2026',
    },
    {
        id: '3',
        type: 'meeting',
        title: 'testing',
        priority: 'NORMAL',
        status: 'OPEN',
        description: 'testinggggg',
        meetingDateTime: '31/01/2026 at 15:45',
        dueDateTime: 'Due: 31/01/2026 at 15:45',
        leadName: 'anish',
        creatorName: 'Anish Pandey',
        creatorRole: 'Agent',
        createdAt: '30/01/2026',
    },
];

export default function OpenTaskScreen({ navigation, route }: Props) {
    const { theme, colors } = useTheme();
    const { leadName, taskStatus = 'Open' } = route.params || {};
    const [selectedFilter, setSelectedFilter] = useState<FilterType>('all');
    const [searchInput, setSearchInput] = useState('');
    const [showFilters, setShowFilters] = useState(false);

    // Filter Logic
    const getFilteredData = () => {
        if (taskStatus === 'Closed') {
            return [] as TaskItem[];
        }

        const base = TASK_DATA;

        const byType =
            selectedFilter === 'all'
                ? base
                : base.filter((t) => {
                    if (selectedFilter === 'calls') return t.type === 'call';
                    if (selectedFilter === 'emails') return t.type === 'email';
                    return t.type === 'meeting';
                });

        const query = searchInput.trim().toLowerCase();
        if (!query) return byType;

        return byType.filter((t) => {
            const haystack = [
                t.title,
                t.description,
                t.leadName,
                t.creatorName,
                t.creatorRole,
                t.meetingDateTime,
                t.dueDateTime,
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return haystack.includes(query);
        });
    };

    const getTaskTypeVisual = (type: TaskItem['type']) => {
        if (type === 'call') {
            return theme === 'dark'
                ? { strip: '#60A5FA', iconBg: '#1E3A8A', iconColor: '#DBEAFE' }
                : { strip: '#2563EB', iconBg: '#DBEAFE', iconColor: '#2563EB' };
        }
        if (type === 'email') {
            return theme === 'dark'
                ? { strip: '#A78BFA', iconBg: '#3B0764', iconColor: '#EDE9FE' }
                : { strip: '#7C3AED', iconBg: '#EDE9FE', iconColor: '#7C3AED' };
        }
        return theme === 'dark'
            ? { strip: '#34D399', iconBg: '#064E3B', iconColor: '#D1FAE5' }
            : { strip: '#059669', iconBg: '#D1FAE5', iconColor: '#059669' };
    };

    const getTaskTypeIcon = (type: TaskItem['type'], iconColor: string) => {
        if (type === 'call') return <Ionicons name="call" size={14} color={iconColor} />;
        if (type === 'email') return <Feather name="mail" size={14} color={iconColor} />;
        return <AntDesign name="calendar" size={14} color={iconColor} />;
    };

    const getPriorityStyle = (priority: TaskItem['priority']) => {
        if (priority === 'LOW') return { backgroundColor: theme === 'dark' ? '#1F2937' : '#F3F4F6', color: theme === 'dark' ? '#E5E7EB' : '#374151' };
        if (priority === 'HIGH') return { backgroundColor: theme === 'dark' ? '#7F1D1D' : '#FEE2E2', color: theme === 'dark' ? '#FCA5A5' : '#B91C1C' };
        if (priority === 'URGENT') return { backgroundColor: theme === 'dark' ? '#7C2D12' : '#FFEDD5', color: theme === 'dark' ? '#FDBA74' : '#C2410C' };
        return { backgroundColor: theme === 'dark' ? '#0F766E' : '#E0F2F1', color: theme === 'dark' ? '#5EEAD4' : '#0F766E' };
    };

    const getStatusStyle = (status: TaskItem['status']) => {
        if (status === 'CLOSED') return { backgroundColor: theme === 'dark' ? '#1F2937' : '#F3F4F6', color: theme === 'dark' ? '#E5E7EB' : '#374151' };
        return { backgroundColor: theme === 'dark' ? '#7C2D12' : '#FEF3C7', color: theme === 'dark' ? '#FDBA74' : '#B45309' };
    };

    const getHeaderSubtitle = () => {
        if (taskStatus === 'Closed') return 'View and manage completed tasks';
        return 'View and manage open task activities';
    };

    const getEmptyText = () => {
        if (taskStatus === 'Closed') return 'Tasks will appear here once they are created.';
        if (searchInput.trim()) return 'No tasks match your search. Try adjusting your search terms.';
        if (selectedFilter !== 'all') return `No ${selectedFilter} tasks found. Try selecting a different filter.`;
        return 'Tasks will appear here once they are created.';
    };

    const getTabIcon = (key: FilterType) => {
        if (key === 'all') return <Ionicons name="clipboard-outline" size={14} color={selectedFilter === key ? '#fff' : colors.subText} style={styles.tabIcon} />;
        if (key === 'calls') return <Ionicons name="call-outline" size={14} color={selectedFilter === key ? '#fff' : colors.subText} style={styles.tabIcon} />;
        if (key === 'emails') return <Feather name="mail" size={14} color={selectedFilter === key ? '#fff' : colors.subText} style={styles.tabIcon} />;
        return <AntDesign name="calendar" size={14} color={selectedFilter === key ? '#fff' : colors.subText} style={styles.tabIcon} />;
    };

    const getFilterButtonLabel = () => (showFilters ? 'Hide Filters' : 'Show Filters');

    const data = getFilteredData();

    const renderItem = ({ item }: { item: TaskItem }) => {
        const visual = getTaskTypeVisual(item.type);
        const priorityStyle = getPriorityStyle(item.priority);
        const statusStyle = getStatusStyle(item.status);
        return (
            <TouchableOpacity
                activeOpacity={0.85}
                style={[styles.taskItem, { backgroundColor: theme === 'dark' ? colors.cardBackground : '#F9FAFB', borderLeftColor: visual.strip }]}
            >
                <View style={styles.taskRow}>
                    <View style={[styles.taskIconCircle, { backgroundColor: visual.iconBg }]}>
                        {getTaskTypeIcon(item.type, visual.iconColor)}
                    </View>
                    <View style={styles.taskBody}>
                        <View style={styles.taskTitleRow}>
                            <Text style={[styles.taskTitle, { color: colors.text }]} numberOfLines={1}>
                                {item.title}
                            </Text>
                            <View style={[styles.badge, { backgroundColor: priorityStyle.backgroundColor }]}>
                                <Text style={[styles.pillText, { color: priorityStyle.color }]}>{item.priority}</Text>
                            </View>
                            <View style={[styles.badge, { backgroundColor: statusStyle.backgroundColor }]}>
                                <Text style={[styles.pillText, { color: statusStyle.color }]}>{item.status}</Text>
                            </View>
                        </View>

                        {!!item.description && (
                            <Text style={[styles.taskDescription, { color: colors.subText }]} numberOfLines={2}>
                                {item.description}
                            </Text>
                        )}

                        {!!item.meetingDateTime && (
                            <View style={styles.metaRow}>
                                <AntDesign name="calendar" size={12} color={theme === 'dark' ? '#34D399' : '#059669'} style={styles.metaIcon} />
                                <Text style={[styles.metaText, { color: theme === 'dark' ? '#34D399' : '#059669' }]}>{item.meetingDateTime}</Text>
                            </View>
                        )}

                        {!!item.dueDateTime && (
                            <View style={styles.metaRow}>
                                <Feather name="clock" size={12} color={theme === 'dark' ? '#FB923C' : '#EA580C'} style={styles.metaIcon} />
                                <Text style={[styles.metaText, { color: theme === 'dark' ? '#FB923C' : '#EA580C' }]}>{item.dueDateTime}</Text>
                            </View>
                        )}

                        <View style={styles.footerRow}>
                            {!!item.leadName && (
                                <View style={styles.footerItem}>
                                    <Ionicons name="person-outline" size={12} color={colors.subText} style={styles.footerIcon} />
                                    <Text style={[styles.footerText, { color: colors.subText }]} numberOfLines={1}>{item.leadName}</Text>
                                </View>
                            )}
                            <View style={styles.footerItem}>
                                <Ionicons name="person-outline" size={12} color={colors.subText} style={styles.footerIcon} />
                                <Text style={[styles.footerText, { color: colors.subText }]} numberOfLines={1}>
                                    {item.creatorName}{item.creatorRole ? ` (${item.creatorRole})` : ''}
                                </Text>
                            </View>
                            {!!item.createdAt && (
                                <View style={styles.footerItem}>
                                    <Feather name="clock" size={12} color={colors.subText} style={styles.footerIcon} />
                                    <Text style={[styles.footerText, { color: colors.subText }]} numberOfLines={1}>{item.createdAt}</Text>
                                </View>
                            )}
                        </View>
                    </View>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.subText} style={styles.chevron} />
            </TouchableOpacity>
        );
    };

    const baseCount = taskStatus === 'Closed' ? 0 : TASK_DATA.length;
    const pageTitle = taskStatus === 'Closed' ? 'Closed Tasks' : 'Open Tasks';

    const showBack = Boolean(leadName);

    return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} backgroundColor={colors.headerBackground} />

            {/* Header */}
            <View style={[styles.header, { backgroundColor: colors.headerBackground }]}>
                {showBack ? (
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                        <Ionicons name="chevron-back" size={24} color={colors.text} />
                    </TouchableOpacity>
                ) : (
                    <View style={styles.backButtonPlaceholder} />
                )}
                <Text style={[styles.headerNavTitle, { color: colors.text }]} numberOfLines={1}>
                    {leadName ? `${leadName}'s Tasks` : pageTitle}
                </Text>
                <View style={[styles.badgeContainer, { backgroundColor: theme === 'dark' ? '#042F2E' : '#E0F2F1' }]}>
                    <Text style={[styles.badgeText, { color: theme === 'dark' ? '#2DD4BF' : '#26A69A' }]}>{baseCount}</Text>
                </View>
            </View>

            <View style={styles.mainContainer}>
                <View style={[styles.cardContainer, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                    <View style={[styles.cardHeader, { borderBottomColor: colors.border }]}>
                        <View style={styles.cardHeaderLeft}>
                            <View style={[styles.pageIconCircle, { backgroundColor: colors.primary }]}>
                                <Ionicons name="list" size={20} color="#fff" />
                            </View>
                            <View style={styles.headerTitles}>
                                <Text style={[styles.pageTitle, { color: colors.text }]}>{taskStatus === 'Closed' ? 'Closed Tasks' : 'Open Tasks'}</Text>
                                <Text style={[styles.pageSubtitle, { color: colors.subText }]}>{getHeaderSubtitle()}</Text>
                            </View>
                        </View>

                        <View style={styles.cardHeaderRight}>
                            <View style={[styles.searchContainer, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                                <Ionicons name="search" size={18} color={colors.subText} style={styles.searchIcon} />
                                <TextInput
                                    placeholder="Search tasks by subject, description, lead, or creator..."
                                    value={searchInput}
                                    onChangeText={setSearchInput}
                                    style={[styles.searchInput, { color: colors.text }]}
                                    placeholderTextColor={colors.subText}
                                />
                                {!!searchInput && (
                                    <TouchableOpacity onPress={() => setSearchInput('')} style={styles.clearSearch}>
                                        <Ionicons name="close" size={16} color={colors.subText} />
                                    </TouchableOpacity>
                                )}
                            </View>

                            <TouchableOpacity
                                activeOpacity={0.85}
                                style={[
                                    styles.filterButton,
                                    { backgroundColor: showFilters ? colors.cardBackground : colors.primary, borderColor: colors.primary },
                                ]}
                                onPress={() => setShowFilters((v) => !v)}
                            >
                                <Ionicons name="filter" size={16} color={showFilters ? colors.primary : '#fff'} style={styles.filterIcon} />
                                <Text style={[styles.filterButtonText, { color: showFilters ? colors.primary : '#fff' }]}>{getFilterButtonLabel()}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    <View style={[styles.tabsSection, { borderBottomColor: colors.border }]}>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsScroll}>
                            {FILTERS.map((filter) => (
                                <TouchableOpacity
                                    key={filter.id}
                                    activeOpacity={0.85}
                                    style={[
                                        styles.tab,
                                        selectedFilter === filter.id
                                            ? { backgroundColor: colors.primary, borderColor: colors.primary }
                                            : { backgroundColor: colors.cardBackground, borderColor: 'transparent' },
                                    ]}
                                    onPress={() => setSelectedFilter(filter.id)}
                                >
                                    {getTabIcon(filter.id)}
                                    <Text style={[
                                        styles.tabText,
                                        { color: selectedFilter === filter.id ? '#fff' : colors.subText }
                                    ]}>
                                        {filter.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                    </View>

                    <View style={styles.listSection}>
                        {data.length > 0 ? (
                            <FlatList
                                data={data}
                                keyExtractor={(item) => item.id}
                                renderItem={renderItem}
                                showsVerticalScrollIndicator={false}
                                contentContainerStyle={styles.listContent}
                            />
                        ) : (
                            <View style={styles.emptyState}>
                                <View style={[styles.emptyIconCircle, { backgroundColor: theme === 'dark' ? '#0B1220' : '#F3F4F6' }]}>
                                    <Ionicons name="list" size={26} color={colors.subText} />
                                </View>
                                <Text style={[styles.emptyTitle, { color: colors.text }]}>No tasks found</Text>
                                <Text style={[styles.emptySubtitle, { color: colors.subText }]}>{getEmptyText()}</Text>
                            </View>
                        )}
                    </View>
                </View>
            </View>

            {/* Decorative Circle */}
            <View style={[styles.decorativeCircle, { backgroundColor: colors.primary, opacity: 0.1 }]} />

            <Modal visible={showFilters} transparent animationType="fade" onRequestClose={() => setShowFilters(false)}>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalContent, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: colors.text }]}>Filters</Text>
                            <TouchableOpacity onPress={() => setShowFilters(false)} style={styles.modalClose}>
                                <Ionicons name="close" size={20} color={colors.subText} />
                            </TouchableOpacity>
                        </View>
                        <Text style={[styles.modalText, { color: colors.subText }]}>Filters UI will be added here.</Text>
                    </View>
                </View>
            </Modal>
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
        paddingVertical: 12,
    },
    backButton: {
        padding: 4,
    },
    backButtonPlaceholder: {
        width: 32,
        height: 32,
    },
    headerNavTitle: {
        fontSize: 18,
        fontWeight: '700',
        flex: 1,
        textAlign: 'center',
        paddingHorizontal: 12,
    },
    badgeContainer: {
        width: 24,
        height: 24,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    badgeText: {
        fontSize: 12,
        fontWeight: '700',
    },
    mainContainer: {
        flex: 1,
        paddingHorizontal: 20,
        paddingTop: 16,
    },
    cardContainer: {
        borderWidth: 1,
        borderRadius: 12,
        overflow: 'hidden',
        width: '100%',
        maxWidth: 1100,
        alignSelf: 'center',
    },
    cardHeader: {
        padding: 16,
        borderBottomWidth: 1,
        gap: 12,
        ...(Platform.OS === 'web'
            ? { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }
            : { flexDirection: 'column' }),
    },
    cardHeaderLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
        minWidth: 0,
    },
    pageIconCircle: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitles: {
        flex: 1,
        minWidth: 0,
    },
    pageTitle: {
        fontSize: 22,
        fontWeight: '700',
    },
    pageSubtitle: {
        fontSize: 13,
        marginTop: 2,
    },
    cardHeaderRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        ...(Platform.OS === 'web' ? { flex: 1, justifyContent: 'flex-end' } : { flex: 1 }),
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 12,
        height: 44,
        flex: 1,
        minWidth: 200,
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.05,
                shadowRadius: 2,
            },
            android: {
                elevation: 1,
            },
        }),
    },
    searchIcon: {
        marginRight: 12,
    },
    searchInput: {
        flex: 1,
        fontSize: 15,
    },
    clearSearch: {
        paddingLeft: 8,
        paddingVertical: 6,
    },
    filterButton: {
        borderWidth: 2,
        borderRadius: 10,
        paddingHorizontal: 14,
        height: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
    },
    filterIcon: {
        marginRight: 8,
    },
    filterButtonText: {
        fontSize: 13,
        fontWeight: '700',
    },
    tabsSection: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
    },
    tabsScroll: {
        gap: 10,
        alignItems: 'center',
    },
    tab: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 10,
        borderWidth: 1,
    },
    tabIcon: {
        marginRight: 6,
    },
    tabText: {
        fontSize: 13,
        fontWeight: '700',
    },
    listContent: {
        padding: 16,
        paddingBottom: 24,
    },
    listSection: {
        flex: 1,
    },
    taskItem: {
        borderLeftWidth: 4,
        borderRadius: 10,
        padding: 14,
        marginBottom: 12,
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        overflow: 'hidden',
    },
    taskRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        flex: 1,
    },
    taskIconCircle: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    taskBody: {
        flex: 1,
        minWidth: 0,
    },
    taskTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
    },
    taskTitle: {
        fontSize: 15,
        fontWeight: '800',
        flexShrink: 1,
    },
    badge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 999,
    },
    pillText: {
        fontSize: 10,
        fontWeight: '800',
    },
    taskDescription: {
        marginTop: 8,
        fontSize: 13,
        lineHeight: 18,
    },
    metaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 8,
    },
    metaIcon: {
        marginRight: 6,
    },
    metaText: {
        fontSize: 12,
        fontWeight: '700',
    },
    footerRow: {
        flexDirection: 'row',
        marginTop: 8,
        flexWrap: 'wrap',
        gap: 12,
    },
    footerItem: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    footerIcon: {
        marginRight: 6,
    },
    footerText: {
        fontSize: 11,
        fontWeight: '700',
        maxWidth: 240,
    },
    chevron: {
        marginLeft: 10,
        marginTop: 10,
    },
    emptyState: {
        padding: 48,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyIconCircle: {
        width: 64,
        height: 64,
        borderRadius: 32,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 14,
    },
    emptyTitle: {
        fontSize: 18,
        fontWeight: '800',
        marginBottom: 8,
    },
    emptySubtitle: {
        fontSize: 13,
        textAlign: 'center',
        maxWidth: 480,
    },
    decorativeCircle: {
        position: 'absolute',
        bottom: -20,
        left: -20,
        width: 80,
        height: 80,
        borderRadius: 40,
        zIndex: -1,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.35)',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
    },
    modalContent: {
        width: '100%',
        maxWidth: 520,
        borderRadius: 12,
        borderWidth: 1,
        padding: 16,
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    modalTitle: {
        fontSize: 16,
        fontWeight: '800',
    },
    modalClose: {
        padding: 6,
    },
    modalText: {
        fontSize: 13,
        lineHeight: 18,
    },
});
