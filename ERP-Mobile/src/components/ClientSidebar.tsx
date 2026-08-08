import React from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    SafeAreaView,
    Image,
    Alert,
    Switch,
    Platform,
    StatusBar
} from 'react-native';
import { Ionicons, MaterialCommunityIcons, FontAwesome5 } from '@expo/vector-icons';
import { DrawerContentScrollView, type DrawerContentComponentProps } from '@react-navigation/drawer';
import { vibrate } from '../utils/haptics';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../hooks/useAuth';
import { ChatService } from '../services/chatService';



type MenuItem = {
    id: string;
    label: string;
    icon: string;
    type: 'Ionicons' | 'MaterialCommunityIcons' | 'FontAwesome5';
    routeName?: string;
    badgeCount?: number;
    isToggle?: boolean;
};

type MenuSection = {
    title: string;
    items: MenuItem[];
};

export default function ClientSidebar(props: DrawerContentComponentProps) {
    const { theme, colors, toggleTheme } = useTheme();
    const { user, logout } = useAuth();
    const { navigation } = props;

    const role = user?.role || 'buyer';
    const isOwner = role === 'owner';
    const isSeller = isOwner; // In this system, owner role is the seller
    
    const [unreadInquiries, setUnreadInquiries] = React.useState(0);

    React.useEffect(() => {
        if (!user?.id) return;
        
        const fetchCount = async () => {
            try {
                const count = await ChatService.getTotalUnreadCount(user.id);
                setUnreadInquiries(count);
            } catch (error) {
                console.error('Error fetching unread count:', error);
            }
        };

        fetchCount();
        const removeChannel = ChatService.subscribeToMessagesForUser(user.id, fetchCount);
        return () => { removeChannel(); };
    }, [user?.id]);

    const BUYER_MENU: MenuSection[] = [
        {
            title: 'OVERVIEW',
            items: [
                { id: 'home', label: 'Home Dashboard', icon: 'grid-outline', type: 'Ionicons', routeName: 'homeContent' },
                { id: 'hrms', label: 'Personal HRMS', icon: 'account-clock-outline', type: 'MaterialCommunityIcons', routeName: 'hrmsDashboard' },
            ]
        },
        {
            title: 'PROPERTY HUB',
            items: [
                { id: 'appointments', label: 'My Appointments', icon: 'calendar-outline', type: 'Ionicons' },
                { id: 'alerts', label: 'Price Alerts', icon: 'notifications-outline', type: 'Ionicons' },
                { id: 'saved', label: 'Saved Searches', icon: 'heart-outline', type: 'Ionicons', routeName: 'savedProperties' },
                { id: 'analysis', label: 'Comparative Analysis', icon: 'chart-bell-curve', type: 'MaterialCommunityIcons' },
            ]
        },
        {
            title: 'COMMUNICATION',
            items: [
                { id: 'inquiries', label: 'Inquiries', icon: 'forum-outline', type: 'MaterialCommunityIcons', routeName: 'inquiries', badgeCount: unreadInquiries },
                { id: 'feedback', label: 'Feedback', icon: 'message-draw', type: 'MaterialCommunityIcons', routeName: 'feedback' },
                { id: 'support', label: 'Support & Help', icon: 'headset', type: 'MaterialCommunityIcons', routeName: 'supportHelp' },
            ]
        },
        {
            title: 'CONFIGURATION',
            items: [
                { id: 'notifications', label: 'Notification Preferences', icon: 'settings-outline', type: 'Ionicons' },
                { id: 'darkmode', label: 'Dark Mode', icon: 'moon-outline', type: 'Ionicons', isToggle: true },
            ]
        }
    ];

    const OWNER_MENU: MenuSection[] = [
        {
            title: 'OVERVIEW',
            items: [
                { id: 'home', label: 'Client Dashboard', icon: 'grid-outline', type: 'Ionicons', routeName: 'homeContent' },
                { id: 'hrms', label: 'Personal HRMS', icon: 'account-clock-outline', type: 'MaterialCommunityIcons', routeName: 'hrmsDashboard' },
            ]
        },
        {
            title: 'PROPERTY MANAGEMENT',
            items: [
                { id: 'mylistings', label: 'My Listings', icon: 'view-grid-outline', type: 'MaterialCommunityIcons', routeName: 'myListings' },
                { id: 'add', label: 'Add New Property', icon: 'home-plus-outline', type: 'MaterialCommunityIcons', routeName: 'addProperty' },
                { id: 'analytics', label: 'Performance Analytics', icon: 'chart-timeline-variant-shimmer', type: 'MaterialCommunityIcons', routeName: 'performanceAnalytics' },
            ]
        },
        {
            title: 'FINANCIALS',
            items: [
                { id: 'transactions', label: 'Transaction History', icon: 'receipt', type: 'MaterialCommunityIcons', routeName: 'transactionHistory' },
                { id: 'requests', label: 'Payment Requests', icon: 'cash-plus', type: 'MaterialCommunityIcons', routeName: 'paymentRequests' },
                { id: 'payouts', label: 'Payout Settings', icon: 'card-account-details-outline', type: 'MaterialCommunityIcons', routeName: 'payoutSettings' },
            ]
        },
        {
            title: 'COMMUNICATION',
            items: [
                { id: 'inquiries', label: 'Inquiries', icon: 'forum-outline', type: 'MaterialCommunityIcons', routeName: 'inquiries', badgeCount: unreadInquiries },
            ]
        },
        {
            title: 'CONFIGURATION',
            items: [
                { id: 'darkmode', label: 'Dark Mode', icon: 'moon-outline', type: 'Ionicons', isToggle: true },
                { id: 'support', label: 'Support & Help', icon: 'headset', type: 'MaterialCommunityIcons', routeName: 'supportHelp' },
                { id: 'feedback', label: 'Feedback', icon: 'message-draw', type: 'MaterialCommunityIcons', routeName: 'feedback' },
            ]
        }
    ];

    const currentMenu = isOwner ? OWNER_MENU : BUYER_MENU;

    const handleLogout = async () => {
        vibrate();
        Alert.alert(
            'Logout',
            'Are you sure you want to logout?',
            [
                { text: 'Cancel', style: 'cancel' },
                { 
                    text: 'Logout', 
                    style: 'destructive',
                    onPress: async () => {
                        await logout();
                        navigation.reset({ routes: [{ name: 'login' }] });
                    }
                }
            ]
        );
    };



    const activeRouteName = props.state.routeNames[props.state.index];

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <SafeAreaView style={[styles.safeArea, { paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 }]}>
                {/* Profile Header */}
                <View style={styles.profileSection}>
                    <View style={styles.avatarWrapper}>
                        <View style={[styles.avatarRing, { borderColor: colors.primary + '30' }]}>
                            <Image 
                                source={user?.profile_image ? { uri: user.profile_image } : { uri: 'https://i.pravatar.cc/150?u=' + (user?.id || 'guest') }} 
                                style={styles.avatar} 
                            />
                        </View>
                        <View style={[styles.statusDot, { backgroundColor: '#4CAF50', borderColor: colors.background }]} />
                        {isSeller ? (
                            <View style={[styles.verifiedBadge, { borderColor: colors.white }]}>
                                <Ionicons name="checkmark-sharp" size={10} color={colors.white} />
                            </View>
                        ) : (
                            <View style={[styles.verifiedBadge, { backgroundColor: '#FF8C00', borderColor: colors.white }]}>
                                <Ionicons name="checkmark-sharp" size={10} color={colors.white} />
                            </View>
                        )}
                    </View>
                    
                    <Text style={[styles.userName, { color: colors.text }]}>{user?.name || (user as any)?.full_name || 'User Name'}</Text>
                    <View style={[styles.roleBadge, { backgroundColor: isSeller ? colors.primary + '15' : '#FF8C00' + '15' }]}>
                        <Text style={[styles.roleText, { color: isSeller ? colors.primary : '#FF8C00' }]}>
                            {isSeller ? 'VERIFIED SELLER' : 'VERIFIED BUYER'}
                        </Text>
                    </View>
                </View>

                <DrawerContentScrollView {...props} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                    {currentMenu.map((section, sIdx) => (
                        <View key={section.title} style={styles.section}>
                            <Text style={[styles.sectionTitle, { color: colors.subText }]}>{section.title}</Text>
                            {section.items.map((item) => {
                                const isActive = item.routeName === activeRouteName;
                                
                                return (
                                    <TouchableOpacity
                                        key={item.id}
                                        style={[
                                            styles.menuItem,
                                            isActive && [styles.activeMenuItem, { backgroundColor: colors.primary }]
                                        ]}
                                        onPress={() => {
                                            if (item.isToggle) return;
                                            vibrate();
                                            if (item.routeName) {
                                                navigation.navigate(item.routeName as any);
                                            } else {
                                                Alert.alert('Coming Soon', `${item.label} feature is coming soon!`);
                                            }
                                        }}
                                        disabled={item.isToggle}
                                    >
                                        <View style={styles.menuItemLeft}>
                                            <View style={styles.iconBox}>
                                                {item.type === 'Ionicons' && <Ionicons name={item.icon as any} size={22} color={isActive ? colors.white : colors.text} />}
                                                {item.type === 'MaterialCommunityIcons' && <MaterialCommunityIcons name={item.icon as any} size={22} color={isActive ? colors.white : colors.text} />}
                                                {item.type === 'FontAwesome5' && <FontAwesome5 name={item.icon as any} size={18} color={isActive ? colors.white : colors.text} />}
                                            </View>
                                            <Text style={[styles.menuLabel, { color: isActive ? colors.white : colors.text }]}>
                                                {item.label}
                                            </Text>
                                        </View>
                                        
                                        {item.isToggle && (
                                            <Switch
                                                value={theme === 'dark'}
                                                onValueChange={toggleTheme}
                                                trackColor={{ false: '#D1D1D6', true: colors.primary }}
                                                thumbColor={colors.white}
                                                style={{ transform: [{ scaleX: 0.8 }, { scaleY: 0.8 }] }}
                                            />
                                        )}
                                        
                                        {item.badgeCount !== undefined && !isActive && (
                                            <View style={[styles.badge, { backgroundColor: colors.primary }]}>
                                                <Text style={[styles.badgeText, { color: colors.white }]}>{item.badgeCount}</Text>
                                            </View>
                                        )}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    ))}
                </DrawerContentScrollView>

                {/* Footer Section */}
                <View style={[styles.footer, { borderTopColor: colors.border + '30' }]}>
                    <TouchableOpacity style={[styles.logoutBtn, { borderColor: colors.border + '50' }]} onPress={handleLogout}>
                        <Ionicons name="log-out-outline" size={22} color={colors.text} />
                        <Text style={[styles.logoutText, { color: colors.text }]}>Logout Account</Text>
                    </TouchableOpacity>
                    
                    <View style={styles.appInfo}>
                        <Text style={[styles.appName, { color: colors.subText }]}>MAXPINE</Text>
                        <Text style={[styles.appVersion, { color: colors.subText + '70' }]}>App Version 2.4.12-Stable</Text>
                    </View>
                </View>
            </SafeAreaView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    safeArea: {
        flex: 1,
    },
    scrollContent: {
        paddingTop: 10,
        paddingBottom: 20,
    },
    profileSection: {
        alignItems: 'center',
        paddingVertical: 20,
        paddingTop: Platform.OS === 'ios' ? 0 : 20,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(0,0,0,0.02)',
    },
    avatarWrapper: {
        position: 'relative',
        marginBottom: 15,
    },
    avatarRing: {
        padding: 4,
        borderWidth: 2,
        borderRadius: 55,
    },
    avatar: {
        width: 90,
        height: 90,
        borderRadius: 45,
    },
    statusDot: {
        position: 'absolute',
        bottom: 5,
        right: 8,
        width: 18,
        height: 18,
        borderRadius: 9,
        borderWidth: 3,
    },
    verifiedBadge: {
        position: 'absolute',
        top: 0,
        right: 0,
        backgroundColor: '#4CAF50',
        width: 22,
        height: 22,
        borderRadius: 11,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
    },
    userName: {
        fontSize: 22,
        fontWeight: 'bold',
        marginBottom: 8,
    },
    roleBadge: {
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 20,
    },
    roleText: {
        fontSize: 11,
        fontWeight: 'bold',
        letterSpacing: 1,
    },
    section: {
        marginBottom: 25,
        paddingHorizontal: 16,
    },
    sectionTitle: {
        fontSize: 12,
        fontWeight: 'bold',
        letterSpacing: 1,
        marginBottom: 15,
        paddingLeft: 8,
    },
    menuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 12,
        paddingHorizontal: 12,
        borderRadius: 12,
        marginBottom: 4,
    },
    activeMenuItem: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 4,
    },
    menuItemLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    iconBox: {
        width: 32,
        alignItems: 'center',
        marginRight: 12,
    },
    menuLabel: {
        fontSize: 15,
        fontWeight: '600',
    },
    badge: {
        minWidth: 20,
        height: 20,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 6,
    },
    badgeText: {
        fontSize: 10,
        fontWeight: 'bold',
    },
    footer: {
        padding: 20,
        borderTopWidth: 1,
    },
    logoutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        borderRadius: 12,
        borderWidth: 1,
        marginBottom: 20,
    },
    logoutText: {
        fontSize: 16,
        fontWeight: 'bold',
        marginLeft: 10,
    },
    appInfo: {
        alignItems: 'center',
    },
    appName: {
        fontSize: 11,
        fontWeight: 'bold',
        letterSpacing: 1.5,
        marginBottom: 4,
    },
    appVersion: {
        fontSize: 10,
    },
});
