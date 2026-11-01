import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    SafeAreaView,
    Alert
} from 'react-native';
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';
import { DrawerContentScrollView, type DrawerContentComponentProps } from '@react-navigation/drawer';
import ComingSoonModal from './ComingSoonModal';
import { vibrate } from '../utils/haptics';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../hooks/useAuth';
import type { CrmRole, CrmUserProfile } from '../types/user';

type SidebarMenuItem = {
    id: string;
    label: string;
    routeName?: string;
    complete: boolean;
    roles?: CrmRole[];
    children?: SidebarMenuItem[];
};

const SIDEBAR_MENU: SidebarMenuItem[] = [
    { id: 'dashboard', label: 'Dashboard', routeName: 'dashboard', complete: true },
    {
        id: 'hrmsHub',
        label: 'Personal HRMS',
        complete: true,
        children: [
            { id: 'hrmsDashboard', label: 'HRMS Overview', routeName: 'hrmsDashboard', complete: true },
            { id: 'hrmsAttendance', label: 'Attendance & Shifts', routeName: 'hrmsAttendance', complete: true },
            { id: 'hrmsLeaves', label: 'Leave Management', routeName: 'hrmsLeaves', complete: true },
            { id: 'hrmsPerformance', label: 'Performance & KPIs', routeName: 'hrmsPerformance', complete: true },
            { id: 'hrmsTasks', label: 'HR Tasks', routeName: 'hrmsTasks', complete: true },
            { id: 'hrmsDocuments', label: 'Document Vault', routeName: 'hrmsDocuments', complete: true },
            { id: 'hrmsPayslips', label: 'Payroll & Payslips', routeName: 'hrmsPayslips', complete: true },
            { id: 'hrmsTeam', label: 'Team HRMS Space', routeName: 'hrmsTeam', complete: true, roles: ['channel_partner', 'manager', 'administrator'] },
        ]
    },
    { id: 'inventory', label: 'Inventory Management', routeName: 'inventories', complete: true },
    {
        id: 'leadsManagement',
        label: 'Leads Management',
        complete: true,
        children: [
            { id: 'viewLeads', label: 'View Leads', routeName: 'leads', complete: true },
            { id: 'createLead', label: 'Create Lead', routeName: 'createLead', complete: true },
        ],
    },
    {
        id: 'dealsManagement',
        label: 'Deals Management',
        complete: true,
        children: [
            { id: 'deals', label: 'View Deals', routeName: 'deals', complete: true },
            { id: 'wonDeals', label: 'Won Deals', routeName: 'wonDeals', complete: true },
            { id: 'lostDeals', label: 'Lost Deals', routeName: 'lostDeals', complete: true },
            { id: 'reopenRequests', label: 'Reopen Requests', routeName: 'reopenRequests', complete: true },
            { id: 'unitReleaseRequests', label: 'Unit Release Requests', routeName: 'unitReleaseRequests', complete: true },
        ],
    },
    {
        id: 'taskManagement',
        label: 'Task Management',
        complete: true,
        children: [
            { id: 'openTasks', label: 'Open Tasks', routeName: 'openTask', complete: true },
            { id: 'closedTasks', label: 'Closed Tasks', routeName: 'closedTask', complete: true },
        ],
    },
    { id: 'teamManagement', label: 'Team Management', routeName: 'teamManagement', complete: true, roles: ['channel_partner'] },
];

function isMenuItemVisible(item: SidebarMenuItem, user: CrmUserProfile | null) {
    if (!item.roles || item.roles.length === 0) return true;
    if (!user) return false;
    return item.roles.includes(user.role);
}

function getVisibleMenuItems(items: SidebarMenuItem[], user: CrmUserProfile | null): SidebarMenuItem[] {
    return items
        .filter((item) => isMenuItemVisible(item, user))
        .map((item) => {
            if (!item.children || item.children.length === 0) return item;

            const children: SidebarMenuItem[] = getVisibleMenuItems(item.children, user);
            if (children.length === 0) return { ...item, children: undefined };
            return { ...item, children };
        })
        .filter((item) => {
            if (item.children && item.children.length > 0) return true;
            return Boolean(item.routeName);
        });
}

export default function Sidebar(props: DrawerContentComponentProps) {
    const { colors } = useTheme();
    const { user } = useAuth();
    const [showComingSoon, setShowComingSoon] = useState(false);
    const [comingSoonFeature, setComingSoonFeature] = useState('');
    const [openAccordionId, setOpenAccordionId] = useState<string | null>(null);
    const { navigation } = props;
    const { logout } = useAuth();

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

    const menuItems = useMemo(() => getVisibleMenuItems(SIDEBAR_MENU, user), [user]);
    const activeRoute = props.state.routes[props.state.index]?.name;

    const menuItemThemeStyle = useMemo(
        () => ({
            backgroundColor: colors.cardBackground,
            borderColor: colors.border,
            shadowColor: colors.text,
        }),
        [colors.cardBackground, colors.border, colors.text]
    );

    const menuItemActiveStyle = useMemo(() => ({ borderColor: colors.info }), [colors.info]);
    const activeBorderThemeStyle = useMemo(() => ({ borderColor: colors.info }), [colors.info]);
    const iconBgDefaultStyle = useMemo(() => ({ backgroundColor: colors.iconBackground }), [colors.iconBackground]);
    const iconBgActiveStyle = useMemo(() => ({ backgroundColor: colors.accent }), [colors.accent]);
    const decorativeCircleStyle = useMemo(() => ({ backgroundColor: colors.accent }), [colors.accent]);

    const childRouteToParentId = useMemo(() => {
        const map = new Map<string, string>();
        for (const item of menuItems) {
            if (!item.children || item.children.length === 0) continue;
            for (const child of item.children) {
                if (child.routeName) {
                    map.set(child.routeName, item.id);
                }
            }
        }
        return map;
    }, [menuItems]);

    const activeAccordionId = useMemo(() => {
        if (!activeRoute) return null;
        return childRouteToParentId.get(activeRoute) ?? null;
    }, [activeRoute, childRouteToParentId]);

    useEffect(() => {
        if (!activeAccordionId) return;
        setOpenAccordionId(activeAccordionId);
    }, [activeAccordionId]);

    const handleNavigate = useCallback(
        (item: SidebarMenuItem) => {
            vibrate();
            if (item.complete) {
                if (item.routeName) {
                    navigation.closeDrawer();
                    navigation.navigate(item.routeName as never);
                }
                return;
            }
            setComingSoonFeature(item.label);
            setShowComingSoon(true);
        },
        [navigation]
    );

    const handleAccordionToggle = useCallback((id: string) => {
        vibrate();
        setOpenAccordionId((prev) => (prev === id ? null : id));
    }, []);

    const renderIcon = useCallback(
        (menuId: string, complete: boolean) => {
            const iconColor = complete ? colors.primary : colors.subText;
            if (menuId === 'dashboard') return <Ionicons name="grid-outline" size={20} color={iconColor} />;
            if (menuId === 'hrmsHub') return <Ionicons name="person-circle-outline" size={20} color={iconColor} />;
            if (menuId === 'hrmsDashboard') return <Ionicons name="speedometer-outline" size={18} color={iconColor} />;
            if (menuId === 'hrmsAttendance') return <Ionicons name="time-outline" size={18} color={iconColor} />;
            if (menuId === 'hrmsLeaves') return <Ionicons name="calendar-outline" size={18} color={iconColor} />;
            if (menuId === 'hrmsPerformance') return <Ionicons name="trending-up-outline" size={18} color={iconColor} />;
            if (menuId === 'hrmsTasks') return <Ionicons name="checkbox-outline" size={18} color={iconColor} />;
            if (menuId === 'hrmsDocuments') return <Ionicons name="folder-open-outline" size={18} color={iconColor} />;
            if (menuId === 'hrmsPayslips') return <Ionicons name="receipt-outline" size={18} color={iconColor} />;
            if (menuId === 'hrmsTeam') return <Ionicons name="people-circle-outline" size={18} color={iconColor} />;
            if (menuId === 'inventory') return <Ionicons name="cube-outline" size={20} color={iconColor} />;
            if (menuId === 'leadsManagement') return <Ionicons name="people-outline" size={20} color={iconColor} />;
            if (menuId === 'viewLeads') return <Ionicons name="list" size={18} color={iconColor} />;
            if (menuId === 'createLead') return <Ionicons name="add-circle-outline" size={18} color={iconColor} />;
            if (menuId === 'dealsManagement') return <FontAwesome5 name="handshake" size={16} color={iconColor} />;
            if (menuId === 'deals') return <FontAwesome5 name="handshake" size={16} color={iconColor} />;
            if (menuId === 'wonDeals') return <Ionicons name="trophy-outline" size={18} color={iconColor} />;
            if (menuId === 'lostDeals') return <Ionicons name="close-circle-outline" size={18} color={iconColor} />;
            if (menuId === 'reopenRequests') return <Ionicons name="refresh-outline" size={18} color={iconColor} />;
            if (menuId === 'unitReleaseRequests') return <Ionicons name="home-outline" size={18} color={iconColor} />;
            if (menuId === 'taskManagement') return <Ionicons name="clipboard-outline" size={20} color={iconColor} />;
            if (menuId === 'openTasks') return <Ionicons name="folder-open-outline" size={18} color={iconColor} />;
            if (menuId === 'closedTasks') return <Ionicons name="checkmark-circle-outline" size={18} color={iconColor} />;
            if (menuId === 'teamManagement') return <Ionicons name="people-outline" size={20} color={iconColor} />;
            return <Ionicons name="ellipse-outline" size={18} color={iconColor} />;
        },
        [colors.primary, colors.subText]
    );

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <SafeAreaView style={styles.safeArea}>
                <View style={[styles.header, { borderBottomColor: colors.border }]}>
                    <TouchableOpacity onPress={() => navigation.closeDrawer()} style={styles.backButton}>
                        <Ionicons name="chevron-back" size={24} color={colors.subText} />
                    </TouchableOpacity>
                    <Text style={[styles.title, { color: colors.text }]}>Menu</Text>
                    <View style={{ width: 24 }} />
                </View>

                <DrawerContentScrollView {...props} contentContainerStyle={styles.menuItems}>
                    {menuItems.map((item) => {
                        const isAccordion = Boolean(item.children && item.children.length > 0);
                        const isExpanded = openAccordionId === item.id;
                        const isActive =
                            (item.routeName && activeRoute === item.routeName) ||
                            (item.id === 'dashboard' && activeRoute === 'dashboardContent') ||
                            (isAccordion && item.children?.some((c) => c.routeName === activeRoute));

                        return (
                            <View key={item.id}>
                                <TouchableOpacity
                                    style={[
                                        styles.menuItem,
                                        menuItemThemeStyle,
                                        item.complete && isActive ? menuItemActiveStyle : null
                                    ]}
                                    onPress={() => {
                                        if (isAccordion) {
                                            handleAccordionToggle(item.id);
                                            return;
                                        }
                                        handleNavigate(item);
                                    }}
                                >
                                    <View style={[styles.iconContainer, isActive ? iconBgActiveStyle : iconBgDefaultStyle]}>
                                        {renderIcon(item.id, item.complete)}
                                    </View>
                                    <Text style={[styles.menuLabel, { color: colors.text }]}>{item.label}</Text>
                                    {isAccordion && (
                                        <Ionicons
                                            name={isExpanded ? 'chevron-up' : 'chevron-down'}
                                            size={18}
                                            color={colors.subText}
                                            style={styles.accordionChevron}
                                        />
                                    )}

                                    {item.complete && isActive && <View style={[styles.activeBorder, activeBorderThemeStyle]} />}
                                </TouchableOpacity>

                                {isAccordion && isExpanded && (
                                    <View style={styles.subMenuContainer}>
                                        {item.children?.map((child) => {
                                            const isChildActive = Boolean(child.routeName && activeRoute === child.routeName);

                                            return (
                                                <TouchableOpacity
                                                    key={child.id}
                                                    style={[
                                                        styles.subMenuItem,
                                                        menuItemThemeStyle,
                                                        child.complete && isChildActive ? menuItemActiveStyle : null
                                                    ]}
                                                    onPress={() => handleNavigate(child)}
                                                >
                                                    <View style={[styles.subIconContainer, isChildActive ? iconBgActiveStyle : iconBgDefaultStyle]}>
                                                        {renderIcon(child.id, child.complete)}
                                                    </View>
                                                    <Text style={[styles.subMenuLabel, { color: colors.text }]}>{child.label}</Text>
                                                    {child.complete && isChildActive && <View style={[styles.activeBorder, activeBorderThemeStyle]} />}
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                )}
                            </View>
                        );
                    })}
                </DrawerContentScrollView>

                <View style={[styles.footer, { borderTopColor: colors.border + '30' }]}>
                    <TouchableOpacity style={[styles.logoutBtn, { borderColor: colors.border + '50' }]} onPress={handleLogout}>
                        <Ionicons name="log-out-outline" size={22} color={colors.text} />
                        <Text style={[styles.logoutText, { color: colors.text }]}>Logout Account</Text>
                    </TouchableOpacity>

                    <View style={styles.appInfo}>
                        <Text style={[styles.appName, { color: colors.subText }]}>Vishray</Text>
                        <Text style={[styles.appVersion, { color: colors.subText + '70' }]}>App Version 2.4.12-Stable</Text>
                    </View>
                </View>

                <View style={[styles.decorativeCircle, decorativeCircleStyle]} />
            </SafeAreaView>

            <ComingSoonModal
                visible={showComingSoon}
                onClose={() => setShowComingSoon(false)}
                featureName={comingSoonFeature}
            />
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
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 16,
        borderBottomWidth: 1,
    },
    backButton: {
        padding: 4,
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
    },
    menuItems: {
        padding: 16,
        paddingTop: 8
    },
    menuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 12,
        borderRadius: 8,
        marginBottom: 12,
        borderWidth: 1,
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1,
        position: 'relative',
    },
    activeBorder: {
        position: 'absolute',
        top: 0, left: 0, right: 0, bottom: 0,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderRadius: 8,
    },
    iconContainer: {
        width: 32,
        height: 32,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    menuLabel: {
        fontSize: 14,
        fontWeight: '600',
    },
    accordionChevron: {
        marginLeft: 'auto',
        paddingLeft: 12,
    },
    subMenuContainer: {
        marginTop: -4,
        marginBottom: 8,
    },
    subMenuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingRight: 12,
        paddingLeft: 32,
        borderRadius: 8,
        marginBottom: 8,
        borderWidth: 1,
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 2,
        elevation: 1,
        position: 'relative',
    },
    subIconContainer: {
        width: 28,
        height: 28,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 10,
    },
    subMenuLabel: {
        fontSize: 13,
        fontWeight: '600',
    },
    decorativeCircle: {
        position: 'absolute',
        bottom: -20,
        left: -20,
        width: 80,
        height: 80,
        borderRadius: 40,
        opacity: 0.8,
        zIndex: -1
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
