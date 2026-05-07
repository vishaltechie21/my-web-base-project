import React, { useState } from 'react';
import {
    StyleSheet,
    View,
    Text,
    TouchableOpacity,
    SafeAreaView,
    Image,
    Platform,
    StatusBar,
} from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { COLORS } from '../constants/theme';
import { vibrate } from '../utils/haptics';

// Defining a custom green for the requested greenish theme
const THEME_GREEN = '#20B2AA';
const DARK_GREEN = '#1c8468ff';

type Role = 'broker' | 'owner' | 'buyer';

type Props = {
    navigation: any;
    route?: any; // Add route to receive params
};

export default function RoleSelectionScreen({ navigation, route }: Props) {
    const [selectedRole, setSelectedRole] = useState<Role | null>(null);
    const [viewMode, setViewMode] = useState<'main' | 'affiliate'>('main');
    const [selectedSubRole, setSelectedSubRole] = useState<'independent' | 'channel' | null>(null);

    // Get user data from navigation params (from Google login)
    const userData = route?.params?.userData;
    
    console.log('📥 [ROLE SELECTION] Received user data:', userData);

    const handleContinue = async () => {
        if (viewMode === 'main') {
            if (!selectedRole) return;
            vibrate();

            if (selectedRole === 'broker') {
                setViewMode('affiliate');
            } else {
                // For buyer/owner, navigate to onboarding form with user data
                console.log('📤 [ROLE SELECTION] Navigating to onboarding with user data:', userData);
                navigation.navigate('onboarding', { 
                    role: selectedRole,
                    userData: userData // Pass Google user data
                });
            }
        } else {
            if (!selectedSubRole) return;
            vibrate();
            // Pass Google user data to register screen
            console.log('📤 [ROLE SELECTION] Navigating to register with user data:', userData);
            navigation.navigate('register', { 
                agentStatus: selectedSubRole,
                userData: userData // Pass Google user data
            });
        }
    };



    const roles = [
        {
            id: 'broker' as Role,
            title: 'Affiliate',
            description: 'Manage listings and facilitate deals',
            icon: 'handshake-outline',
        },
        {
            id: 'owner' as Role,
            title: 'Seller',
            description: 'List your property and manage tenants',
            icon: 'home-account',
        },
        {
            id: 'buyer' as Role,
            title: 'Buyer',
            description: 'Find your dream home or commercial space',
            icon: 'cart-outline',
        },
    ];

    const subRoles = [
        {
            id: 'independent' as const,
            title: 'Independent Agent',
            subtitle: 'Individual',
            description: 'Work independently and manage your own portfolio',
            icon: 'account-outline',
        },
        {
            id: 'channel' as const,
            title: 'Channel Partner',
            subtitle: 'Groups / Partner',
            description: 'Collaborate as a team or organization',
            icon: 'account-group-outline',
        },
    ];

    const handleBack = () => {
        if (viewMode === 'affiliate') {
            setViewMode('main');
            setSelectedSubRole(null);
        } else {
            navigation.goBack();
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <ExpoStatusBar style="dark" />
            <TouchableOpacity style={styles.backButtonTop} onPress={handleBack} activeOpacity={0.85}>
                <Ionicons name="return-up-back" size={24} color={DARK_GREEN} />
            </TouchableOpacity>

            <View style={styles.content}>

                {/* Logo Section */}
                <View style={styles.logoContainer}>
                    <Image
                        source={require('@/assets/images/Maxpine_logo.png')}
                        style={styles.logo}
                        resizeMode="contain"
                    />
                </View>

                {viewMode === 'main' ? (
                    <>
                        <Text style={styles.title}>Welcome back to{'\n'}Maxpine</Text>
                        <Text style={styles.subtitle}>Choose your role to continue to your dashboard</Text>

                        <View style={styles.rolesContainer}>
                            {roles.map((role) => (
                                <TouchableOpacity
                                    key={role.id}
                                    style={[
                                        styles.roleCard,
                                        selectedRole === role.id && styles.selectedRoleCard,
                                    ]}
                                    onPress={() => {
                                        vibrate();
                                        setSelectedRole(role.id);
                                    }}
                                    activeOpacity={0.7}
                                >
                                    <View style={[
                                        styles.iconContainer,
                                        selectedRole === role.id && styles.selectedIconContainer
                                    ]}>
                                        <MaterialCommunityIcons
                                            name={role.icon as any}
                                            size={30}
                                            color={selectedRole === role.id ? COLORS.white : THEME_GREEN}
                                        />
                                    </View>
                                    <View style={styles.roleTextContainer}>
                                        <Text style={styles.roleTitle}>{role.title}</Text>
                                        <Text style={styles.roleDescription}>{role.description}</Text>
                                    </View>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </>
                ) : (
                    <>
                        <Text style={styles.title}>Sign up as{'\n'}Affiliate</Text>
                        <Text style={styles.subtitle}>Select the option that best describes your professional setup</Text>

                        <View style={styles.rolesContainer}>
                            {subRoles.map((role) => (
                                <TouchableOpacity
                                    key={role.id}
                                    style={[
                                        styles.roleCard,
                                        selectedSubRole === role.id && styles.selectedRoleCard,
                                    ]}
                                    onPress={() => {
                                        vibrate();
                                        setSelectedSubRole(role.id);
                                    }}
                                    activeOpacity={0.7}
                                >
                                    <View style={[
                                        styles.iconContainer,
                                        selectedSubRole === role.id && styles.selectedIconContainer
                                    ]}>
                                        <MaterialCommunityIcons
                                            name={role.icon as any}
                                            size={30}
                                            color={selectedSubRole === role.id ? COLORS.white : THEME_GREEN}
                                        />
                                    </View>
                                    <View style={styles.roleTextContainer}>
                                        <Text style={styles.roleTitle}>{role.title}</Text>
                                        <Text style={styles.roleSubtitle}>{role.subtitle}</Text>
                                        <Text style={styles.roleDescription}>{role.description}</Text>
                                    </View>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </>
                )}

                <TouchableOpacity
                    style={[
                        styles.continueButton,
                        (viewMode === 'main' ? !selectedRole : !selectedSubRole) && styles.disabledButton
                    ]}
                    onPress={handleContinue}
                    disabled={viewMode === 'main' ? !selectedRole : !selectedSubRole}
                >
                    <>
                        <Text style={styles.continueButtonText}>Continue</Text>
                        <Ionicons name="arrow-forward" size={20} color="white" style={styles.arrowIcon} />
                    </>
                </TouchableOpacity>

                <View style={styles.footer}>
                    <Text style={styles.footerText}>Need help? </Text>
                    <TouchableOpacity>
                        <Text style={styles.supportLink}>Contact Support</Text>
                    </TouchableOpacity>
                </View>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F7FCF9', // Slightly greenish background
        paddingTop: 114,
    },
    content: {
        flex: 1,
        paddingHorizontal: 25,
        alignItems: 'center',
        justifyContent: 'center',
    },
    logoContainer: {
        width: 250,
        height: 100,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 10,
    },
    logo: {
        width: '100%',
        height: '100%',
    },
    title: {
        fontSize: 28,
        fontWeight: 'bold',
        color: DARK_GREEN,
        textAlign: 'center',
        marginBottom: 10,
        lineHeight: 34,
    },
    subtitle: {
        fontSize: 14,
        color: '#556B2F', // Olive green for subtitle
        textAlign: 'center',
        marginBottom: 35,
        paddingHorizontal: 20,
    },
    rolesContainer: {
        width: '100%',
        gap: 15,
        marginBottom: 40,
    },
    roleCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'white',
        padding: 20,
        borderRadius: 15,
        borderWidth: 1.5,
        borderColor: '#E8F5E9',
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 5,
    },
    selectedRoleCard: {
        borderColor: THEME_GREEN,
        backgroundColor: '#F1FDF6',
    },
    iconContainer: {
        width: 50,
        height: 50,
        borderRadius: 12,
        backgroundColor: '#E8FDF0',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 15,
    },
    selectedIconContainer: {
        backgroundColor: THEME_GREEN,
    },
    roleTextContainer: {
        flex: 1,
    },
    roleTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: DARK_GREEN,
        marginBottom: 4,
    },
    roleDescription: {
        fontSize: 13,
        color: '#666',
    },
    continueButton: {
        width: '100%',
        backgroundColor: THEME_GREEN,
        flexDirection: 'row',
        height: 55,
        borderRadius: 25,
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 5,
        shadowColor: THEME_GREEN,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
    },
    disabledButton: {
        backgroundColor: '#BDC3C7',
        elevation: 0,
        shadowOpacity: 0,
    },
    continueButtonText: {
        color: 'white',
        fontSize: 18,
        fontWeight: 'bold',
    },
    arrowIcon: {
        marginLeft: 10,
    },
    footer: {
        flexDirection: 'row',
        marginTop: 30,
        position: 'absolute',
        bottom: 30,
    },
    footerText: {
        color: '#888',
        fontSize: 14,
    },
    supportLink: {
        color: THEME_GREEN,
        fontSize: 14,
        fontWeight: '700',
    },
    backButtonTop: {
        position: 'absolute',
        top: 50,
        left: 16,
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#D8F1EA',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 50,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 10,
        elevation: 10,
    },
    roleSubtitle: {
        fontSize: 14,
        fontWeight: '600',
        color: THEME_GREEN,
        marginBottom: 2,
    },
});
