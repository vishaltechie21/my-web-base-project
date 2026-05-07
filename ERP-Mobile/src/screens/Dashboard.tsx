import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    Image,
    ScrollView,
    TouchableOpacity,
    SafeAreaView,
    Platform,
    StatusBar,
    Animated,
} from 'react-native';
import { Ionicons, MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import ComingSoonModal from '../components/ComingSoonModal';
import { useAuth } from '../hooks/useAuth';
import { ProjectService } from '../services/projectService';
import { LeadService } from '../services/leadService';
import { UserService } from '../services/userService';
import { useTheme } from '../context/ThemeContext';

const TEAL_COLOR = '#20B2AA';
const CARD_BG_TEAL = '#E0F2F1';
const CARD_ICON_TEAL = '#20B2AA';
const CARD_BG_BEIGE = '#FFF4E5';
const CARD_ICON_ORANGE = '#F59E0B';
const CARD_BG_EMERALD = '#E8F5E9';
const CARD_ICON_EMERALD = '#10B981';

type Props = {
    navigation: any;
    route: any;
};

export default function DashboardScreen({ navigation, route }: Props) {
    const { user, loading } = useAuth();
    const { theme, colors } = useTheme();
    const [showComingSoon, setShowComingSoon] = useState(false);

    // Auth & Approval Check
    useEffect(() => {
        if (!loading && !user) {
            console.log('[Dashboard] No authenticated/approved user found, redirecting to login');
            navigation.replace('login');
        }
    }, [user, loading, navigation]);
    const [comingSoonFeature, setComingSoonFeature] = useState('');
    const [inventoryCount, setInventoryCount] = useState(0);
    
    // Success Toast State
    const [showToast, setShowToast] = useState(false);
    const toastOpacity = React.useRef(new Animated.Value(0)).current;
    const [leadCount, setLeadCount] = useState(0);
    const [agentCount, setAgentCount] = useState(0);

    const loadStats = useCallback(async () => {
        if (!user) return;

        try {
            const [projects, leads, agentsResult] = await Promise.all([
                user.organization_id ? ProjectService.getProjects(user.organization_id) : Promise.resolve([]),
                (user.role === 'administrator' || user.role === 'organization' || user.role === 'manager')
                    ? (user.organization_id ? LeadService.getLeads(user.organization_id) : Promise.resolve([]))
                    : user.role === 'channel_partner'
                        ? LeadService.getChannelPartnerLeads(user.id)
                        : LeadService.getMyLeads(user.id),
                user.role === 'channel_partner'
                    ? UserService.listAgents(user.id, user.role)
                    : Promise.resolve({ agents: [] })
            ]);
            setInventoryCount(projects.length);
            setLeadCount(leads.length);
            setAgentCount((agentsResult?.agents || []).length);
        } catch (error) {
            console.error('Error loading stats:', error);
        }
    }, [user]);

    useEffect(() => {
        loadStats();
    }, [loadStats]);

    const getCardStyle = (bgLight: string, borderColor: string) => {
        return {
            backgroundColor: theme === 'dark' ? colors.cardBackground : bgLight,
            borderColor: theme === 'dark' ? colors.border : borderColor
        };
    };

    useEffect(() => {
        console.log('Dashboard Route Params:', route.params);
        if (route.params?.signupSuccess) {
            console.log('Signup success detected, showing toast...');
            setShowToast(true);
            toastOpacity.setValue(0);
            Animated.sequence([
                Animated.timing(toastOpacity, {
                    toValue: 1,
                    duration: 500,
                    useNativeDriver: true,
                }),
                Animated.delay(4000),
                Animated.timing(toastOpacity, {
                    toValue: 0,
                    duration: 500,
                    useNativeDriver: true,
                }),
            ]).start(() => {
                setShowToast(false);
                navigation.setParams({ signupSuccess: undefined });
            });
        }
    }, [route.params, navigation, toastOpacity]);

    return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} backgroundColor={colors.background} />
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Header */}
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.openDrawer()}>
                        <Ionicons name="menu-outline" size={28} color={colors.text} />
                    </TouchableOpacity>
                    <View style={styles.headerRight}>
                        <TouchableOpacity
                            style={styles.iconButton}
                            onPress={() => {
                                setComingSoonFeature('Notifications');
                                setShowComingSoon(true);
                            }}
                        >
                            <Ionicons name="notifications-outline" size={26} color={colors.text} />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => navigation.navigate('profile')}>
                            {user?.profile_image ? (
                                <Image
                                    source={{ uri: user.profile_image }}
                                    style={styles.avatar}
                                />
                            ) : (
                                <View style={styles.avatarPlaceholder}>
                                    <Text style={styles.avatarText}>
                                        {user?.name?.charAt(0).toUpperCase() || 'U'}
                                    </Text>
                                </View>
                            )}
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Greeting */}
                <View style={styles.greetingContainer}>
                    <View style={styles.greetingRow}>
                        <Text style={[styles.greetingText, { color: colors.text }]}>
                            Hello {user?.name?.split(' ')[0] || 'User'}
                        </Text>
                        <Text style={styles.handEmoji}>👋</Text>
                    </View>
                    <Text style={[styles.subGreetingText, { color: colors.subText }]}>Here&apos;s your business today.</Text>
                </View>

                {/* Stats Grid */}
                <View style={styles.statsGrid}>
                    {/* Inventories */}
                    <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => navigation.navigate('inventories')}
                        style={[styles.statCard, getCardStyle(CARD_BG_TEAL, '#cadbebb3')]}
                    >
                        <View style={styles.statContent}>
                            <Text style={[styles.statLabel, { color: theme === 'dark' ? colors.subText : '#444' }]}>Inventories</Text>
                            <Text style={[styles.statValue, { color: colors.text }]}>{inventoryCount}</Text>
                        </View>
                        <View style={[styles.statIconContainer, { backgroundColor: CARD_ICON_TEAL }]}>
                            <MaterialIcons name="inventory" size={20} color="#fff" />
                        </View>
                    </TouchableOpacity>

                    {/* Open Task */}
                    <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => navigation.navigate('openTask')}
                        style={[styles.statCard, getCardStyle(CARD_BG_BEIGE, '#ebdcc5')]}
                    >
                        <View style={styles.statContent}>
                            <Text style={[styles.statLabel, { color: theme === 'dark' ? colors.subText : '#444' }]}>Open Task</Text>
                            <Text style={[styles.statValue, { color: colors.text }]}>03</Text>
                        </View>
                        <View style={[styles.statIconContainer, { backgroundColor: CARD_ICON_ORANGE }]}>
                            <FontAwesome5 name="edit" size={16} color="#fff" />
                        </View>
                    </TouchableOpacity>
                    
                    {/* Leads */}
                    <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => navigation.navigate('leads')}
                        style={[styles.statCard, getCardStyle('#E8EAF6', '#c5cae9')]}
                    >
                        <View style={styles.statContent}>
                            <Text style={[styles.statLabel, { color: theme === 'dark' ? colors.subText : '#444' }]}>Total Leads</Text>
                            <Text style={[styles.statValue, { color: colors.text }]}>{leadCount}</Text>
                        </View>
                        <View style={[styles.statIconContainer, { backgroundColor: '#3F51B5' }]}>
                            <Ionicons name="people" size={18} color="#fff" />
                        </View>
                    </TouchableOpacity>


                    {/* Won Deal's - Disabled */}
                    <TouchableOpacity
                        activeOpacity={1}
                        onPress={() => {
                            setComingSoonFeature('Won Deals');
                            setShowComingSoon(true);
                        }}
                        style={[styles.statCard, styles.disabledCard, getCardStyle(CARD_BG_EMERALD, '#cbe7cd')]}
                    >
                        <View style={styles.statContent}>
                            <Text style={[styles.statLabel, styles.disabledText, { color: theme === 'dark' ? colors.subText : '#444' }]}>Won Deal&apos;s</Text>
                            <Text style={[styles.statValue, styles.disabledText, { color: colors.text }]}>10</Text>
                        </View>
                        <View style={[styles.statIconContainer, styles.disabledIcon, { backgroundColor: CARD_ICON_EMERALD }]}>
                            <Ionicons name="trophy-outline" size={18} color="#fff" />
                        </View>
                    </TouchableOpacity>
                </View>

                {user?.role === 'channel_partner' && (
                    <View style={styles.teamSection}>
                        <Text style={[styles.sectionTitle, { color: colors.text }]}>Team Members</Text>
                        <View style={[styles.teamCard, { backgroundColor: theme === 'dark' ? colors.cardBackground : '#F4F7FF', borderColor: theme === 'dark' ? colors.border : '#DDE6FF' }]}>
                            <View style={styles.teamInfo}>
                                <Text style={[styles.teamName, { color: colors.text }]} numberOfLines={1}>
                                    {user?.name || 'Team Member'}
                                </Text>
                                <Text style={[styles.teamCount, { color: colors.subText }]}>
                                    {agentCount} Agents
                                </Text>
                            </View>
                            <View style={styles.teamIconContainer}>
                                <Ionicons name="people" size={18} color="#fff" />
                            </View>
                        </View>
                    </View>
                )}

                <View style={{ height: 40 }} />

            </ScrollView>

            <ComingSoonModal
                visible={showComingSoon}
                onClose={() => setShowComingSoon(false)}
                featureName={comingSoonFeature}
            />

            {/* Success Toast */}
            {showToast && (
                <Animated.View style={[styles.toastContainer, { opacity: toastOpacity }]}>
                    <View style={styles.toastContent}>
                        <Ionicons name="checkmark-circle" size={24} color="#fff" />
                        <Text style={styles.toastText}>Successfully Signed Up!</Text>
                    </View>
                </Animated.View>
            )}
        </SafeAreaView >
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingBottom: 20,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 16,
    },
    headerRight: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    iconButton: {
        marginRight: 16,
    },
    avatar: {
        width: 36,
        height: 36,
        borderRadius: 18,
    },
    avatarPlaceholder: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: TEAL_COLOR,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#fff',
    },
    greetingContainer: {
        marginBottom: 24,
    },
    greetingRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    greetingText: {
        fontSize: 24,
        fontWeight: '700',
        marginRight: 8,
    },
    handEmoji: {
        fontSize: 24,
    },
    subGreetingText: {
        fontSize: 16,
        marginTop: 4,
    },
    statsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        marginBottom: 24,
    },
    statCard: {
        width: '48%', // Approx 2 per row
        borderRadius: 12,
        padding: 16,
        marginBottom: 16,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderWidth: 1,
        // Shadow for subtle depth
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.05,
                shadowRadius: 3,
            },
            android: {
                elevation: 2,
            },
            web: {
                boxShadow: '0px 2px 4px rgba(0,0,0,0.05)',
            }
        })
    },
    statContent: {
        flex: 1,
    },
    statLabel: {
        fontSize: 13,
        fontWeight: '600',
        marginBottom: 8,
    },
    statValue: {
        fontSize: 20,
        fontWeight: '700',
    },
    statIconContainer: {
        width: 36,
        height: 36,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 8,
    },
    disabledCard: {
        opacity: 0.5,
    },
    disabledText: {
        opacity: 0.7,
    },
    disabledIcon: {
        opacity: 0.7,
    },
    teamSection: {
        marginBottom: 24,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '700',
        marginBottom: 12,
    },
    teamCard: {
        borderRadius: 12,
        padding: 16,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderWidth: 1,
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.05,
                shadowRadius: 3,
            },
            android: {
                elevation: 2,
            },
            web: {
                boxShadow: '0px 2px 4px rgba(0,0,0,0.05)',
            }
        })
    },
    teamInfo: {
        flex: 1,
    },
    teamName: {
        fontSize: 15,
        fontWeight: '700',
        marginBottom: 6,
    },
    teamCount: {
        fontSize: 13,
        fontWeight: '600',
    },
    teamIconContainer: {
        width: 36,
        height: 36,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#4B7BE5',
        marginLeft: 12,
    },
    toastContainer: {
        position: 'absolute',
        bottom: 50,
        left: 20,
        right: 20,
        alignItems: 'center',
        zIndex: 9999,
    },
    toastContent: {
        flexDirection: 'row',
        backgroundColor: '#2E7D32',
        paddingHorizontal: 20,
        paddingVertical: 12,
        borderRadius: 25,
        alignItems: 'center',
        elevation: 5,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3.84,
    },
    toastText: {
        color: '#fff',
        marginLeft: 10,
        fontSize: 16,
        fontWeight: '600',
    },
});
