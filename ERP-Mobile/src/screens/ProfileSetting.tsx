import React from 'react';
import { View, Text, StyleSheet, Image, ScrollView, TouchableOpacity, SafeAreaView, StatusBar, Alert, Platform, Switch, ActivityIndicator } from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../context/ThemeContext';

const THEME_COLOR = '#20B1A9';

export default function ProfileSettingScreen({ navigation }: any) {
    const { user, logout, loading: authLoading } = useAuth();
    const { theme, colors, toggleTheme } = useTheme();

    const handleLogout = () => {
        if (Platform.OS === 'web') {
            if (window.confirm('Are you sure you want to logout?')) {
                logout().then(() => {
                    navigation.replace('welcome');
                });
            }
        } else {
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
                            navigation.replace('welcome');
                        },
                    },
                ]
            );
        }
    };

    if (authLoading) {
        return (
            <View style={[styles.safeArea, { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }]}>
                <ActivityIndicator size="large" color={THEME_COLOR} />
            </View>
        );
    }

    return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} backgroundColor={colors.background} />
            
            <View style={[styles.header, { backgroundColor: colors.background }]}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerButton}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Profile</Text>
                <TouchableOpacity 
                    style={styles.headerButton}
                    onPress={() => Alert.alert('Settings', 'Settings functionality coming soon.')}
                >
                    <Ionicons name="settings-sharp" size={24} color={colors.text} />
                </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Profile Avatar Section */}
                <View style={styles.avatarSection}>
                    <View style={styles.avatarContainer}>
                        {user?.profile_image ? (
                            <Image source={{ uri: user.profile_image }} style={styles.avatar} />
                        ) : (
                            <View style={styles.avatarPlaceholder}>
                                <Text style={styles.avatarPlaceholderText}>{user?.name?.charAt(0).toUpperCase() || 'U'}</Text>
                            </View>
                        )}
                        <View style={styles.verifiedBadge}>
                            <MaterialIcons name="verified" size={14} color="#FFF" />
                        </View>
                    </View>
                    
                    <Text style={[styles.profileName, { color: colors.text }]}>{user?.name || (user as any)?.full_name || 'User Profile'}</Text>
                    <View style={styles.roleContainer}>
                        <Text style={styles.roleTextVerified}>
                            Verified {user?.role ? (user.role === 'owner' ? 'Seller' : user.role.charAt(0).toUpperCase() + user.role.slice(1)) : 'User'}
                        </Text>
                        <Text style={styles.roleTextDot}> • </Text>
                        <Text style={[styles.roleTextSince, { color: colors.text }]}>Member since 2024</Text>
                    </View>
                </View>

                {/* Contact Information */}
                <Text style={[styles.sectionHeading, { color: colors.text }]}>CONTACT INFORMATION</Text>
                <View style={[styles.infoCard, { backgroundColor: colors.cardBackground }]}>
                    <View style={styles.iconBox}>
                        <Ionicons name="mail" size={20} color={THEME_COLOR} />
                    </View>
                    <View style={styles.infoContent}>
                        <Text style={styles.infoLabel}>EMAIL</Text>
                        <Text style={[styles.infoValue, { color: colors.text }]}>{user?.email || 'N/A'}</Text>
                    </View>
                </View>

                <View style={[styles.infoCard, { backgroundColor: colors.cardBackground }]}>
                    <View style={styles.iconBox}>
                        <Ionicons name="call" size={20} color={THEME_COLOR} />
                    </View>
                    <View style={styles.infoContent}>
                        <Text style={styles.infoLabel}>PHONE</Text>
                        <Text style={[styles.infoValue, { color: colors.text }]}>{user?.phone || 'N/A'}</Text>
                    </View>
                </View>

                {/* Buying Preferences */}
                <Text style={[styles.sectionHeading, { color: colors.text }]}>{user?.role === 'owner' ? 'SELLING PREFERENCES' : 'BUYING PREFERENCES'}</Text>
                <View style={styles.prefsRow}>
                    <View style={[styles.prefCard, { backgroundColor: colors.cardBackground }]}>
                        <View style={styles.iconBoxTransparent}>
                            <Ionicons name="location" size={20} color={THEME_COLOR} />
                        </View>
                        <Text style={styles.infoLabel}>CITY</Text>
                        <Text style={[styles.infoValueSmall, { color: colors.text }]}>{user?.city || 'N/A'}</Text>
                    </View>
                    <View style={[styles.prefCard, { backgroundColor: colors.cardBackground }]}>
                        <View style={styles.iconBoxTransparent}>
                            <Ionicons name="cash" size={20} color={THEME_COLOR} />
                        </View>
                        <Text style={styles.infoLabel}>BUDGET</Text>
                        <Text style={[styles.infoValueSmall, { color: colors.text }]}>{user?.budget || 'N/A'}</Text>
                    </View>
                </View>

                {/* Account Settings */}
                <Text style={[styles.sectionHeading, { color: colors.text }]}>ACCOUNT SETTINGS</Text>
                <View style={[styles.settingsBlock, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                    <TouchableOpacity style={styles.settingsItem} onPress={() => navigation.navigate('editProfile')}>
                        <Ionicons name="person" size={20} color={colors.text} style={styles.settingsIcon} />
                        <Text style={[styles.settingsItemText, { color: colors.text }]}>Edit Profile</Text>
                        <Ionicons name="chevron-forward" size={18} color={colors.text} />
                    </TouchableOpacity>
                    <View style={[styles.divider, { backgroundColor: colors.border }]} />
                    
                    <TouchableOpacity style={styles.settingsItem}>
                        <Ionicons name="lock-closed" size={20} color={colors.text} style={styles.settingsIcon} />
                        <Text style={[styles.settingsItemText, { color: colors.text }]}>Change Password</Text>
                        <Ionicons name="chevron-forward" size={18} color={colors.text} />
                    </TouchableOpacity>
                    <View style={[styles.divider, { backgroundColor: colors.border }]} />

                    <TouchableOpacity style={styles.settingsItem}>
                        <Ionicons name="notifications" size={20} color={colors.text} style={styles.settingsIcon} />
                        <Text style={[styles.settingsItemText, { color: colors.text }]}>Manage Notifications</Text>
                        <Ionicons name="chevron-forward" size={18} color={colors.text} />
                    </TouchableOpacity>
                    <View style={[styles.divider, { backgroundColor: colors.border }]} />

                    {String(user?.role) === 'owner' && (
                        <>
                            <TouchableOpacity style={styles.settingsItem} onPress={() => navigation.navigate('subscriptionPlans')}>
                                <Ionicons name="star" size={20} color="#FFB800" style={styles.settingsIcon} />
                                <Text style={[styles.settingsItemText, { color: colors.text }]}>Subscription & Plans</Text>
                                <Ionicons name="chevron-forward" size={18} color={colors.text} />
                            </TouchableOpacity>
                            <View style={[styles.divider, { backgroundColor: colors.border }]} />
                        </>
                    )}

                    <View style={styles.settingsItem}>
                        <Ionicons name="moon" size={20} color={colors.text} style={styles.settingsIcon} />
                        <Text style={[styles.settingsItemText, { color: colors.text }]}>Dark Mode</Text>
                        <Switch
                            value={theme === 'dark'}
                            onValueChange={toggleTheme}
                            trackColor={{ false: '#D1D1D6', true: THEME_COLOR }}
                            thumbColor={'#ffffff'}
                        />
                    </View>
                    <View style={[styles.divider, { backgroundColor: colors.border }]} />

                    <TouchableOpacity style={styles.settingsItem} onPress={handleLogout}>
                        <Ionicons name="log-out-outline" size={22} color="#FF3B30" style={styles.settingsIcon} />
                        <Text style={[styles.settingsItemText, { color: '#FF3B30' }]}>Logout</Text>
                    </TouchableOpacity>
                </View>

            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: '#FFF', paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0, },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 15, backgroundColor: '#FFF' },
    headerTitle: { fontSize: 18, fontWeight: '700', color: '#111' },
    headerButton: { padding: 4 },
    scrollContent: { paddingHorizontal: 20, paddingBottom: 40 },
    
    avatarSection: { alignItems: 'center', marginTop: 10, marginBottom: 30 },
    avatarContainer: { position: 'relative', marginBottom: 15 },
    avatar: { width: 100, height: 100, borderRadius: 50 },
    avatarPlaceholder: { width: 100, height: 100, borderRadius: 50, backgroundColor: '#D2B48C', justifyContent: 'center', alignItems: 'center' },
    avatarPlaceholderText: { fontSize: 36, fontWeight: 'bold', color: '#FFF' },
    verifiedBadge: { position: 'absolute', bottom: 0, right: 0, backgroundColor: '#2D5BD0', width: 26, height: 26, borderRadius: 13, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: '#FFF' },
    
    profileName: { fontSize: 22, fontWeight: '700', color: '#111', marginBottom: 6 },
    roleContainer: { flexDirection: 'row', alignItems: 'center' },
    roleTextVerified: { fontSize: 13, fontWeight: '700', color: '#2D5BD0' },
    roleTextDot: { fontSize: 13, color: '#999', marginHorizontal: 4 },
    roleTextSince: { fontSize: 13, color: '#777', fontWeight: '500' },
    
    sectionHeading: { fontSize: 12, fontWeight: '700', color: '#111', marginTop: 10, marginBottom: 15, letterSpacing: 0.8 },
    
    infoCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#F8F9FA', borderRadius: 12, padding: 16, marginBottom: 12 },
    iconBox: { width: 40, height: 40, borderRadius: 8, backgroundColor: '#E6F7F5', justifyContent: 'center', alignItems: 'center', marginRight: 15 },
    iconBoxTransparent: { width: 30, height: 30, justifyContent: 'center', alignItems: 'flex-start', marginBottom: 5 },
    infoContent: { flex: 1 },
    infoLabel: { fontSize: 11, color: '#999', fontWeight: '600', marginBottom: 4 },
    infoValue: { fontSize: 15, color: '#111', fontWeight: '600' },
    infoValueSmall: { fontSize: 14, color: '#111', fontWeight: '600' },
    
    prefsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 30 },
    prefCard: { flex: 1, backgroundColor: '#F8F9FA', borderRadius: 12, padding: 16, marginRight: 10 },
    
    settingsBlock: { backgroundColor: '#FFF', borderRadius: 12, borderWidth: 1, borderColor: '#F0F0F0', overflow: 'hidden', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.03, shadowRadius: 5, elevation: 2, marginBottom: 20 },
    settingsItem: { flexDirection: 'row', alignItems: 'center', padding: 16 },
    settingsIcon: { marginRight: 12 },
    settingsItemText: { flex: 1, fontSize: 15, fontWeight: '600', color: '#333' },
    divider: { height: 1, backgroundColor: '#F5F5F5', marginLeft: 48 },
});
