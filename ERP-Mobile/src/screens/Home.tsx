import React from 'react';
import {
    StyleSheet,
    View,
    Text,
    ScrollView,
    TextInput,
    TouchableOpacity,
    Image,
    SafeAreaView,
    Dimensions,
    ImageBackground,
    RefreshControl,
    Alert,
    Platform,
    StatusBar,
    ActivityIndicator
} from 'react-native';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { vibrate } from '../utils/haptics';
import { useAuth } from '../hooks/useAuth';
import { PropertyService, PropertyData } from '../services/propertyService';
import BuyerHome from './BuyerHome';
import { useTheme } from '../context/ThemeContext';

const THEME_COLOR = '#20B1A9';

const { width } = Dimensions.get('window');

const NAV_ITEMS = [
    { id: '1', label: 'Buy', icon: 'cart-outline', type: 'Ionicons' },
    { id: '2', label: 'Sell', icon: 'tag-outline', type: 'MaterialCommunityIcons', routeName: 'addProperty' },
    { id: '3', label: 'Flats', icon: 'business-outline', type: 'Ionicons' },
    { id: '4', label: 'Apartments', icon: 'home-outline', type: 'Ionicons' },
];

// Categories will be managed via state now.

export default function HomeScreen({ navigation }: any) {
    const { user, loading: authLoading } = useAuth();
    const { colors, theme } = useTheme();
    const [recentProperties, setRecentProperties] = React.useState<PropertyData[]>([]);
    const [refreshing, setRefreshing] = React.useState(false);
    const [checkingLimit, setCheckingLimit] = React.useState(false);

    // Dynamic real categories
    const [categories, setCategories] = React.useState([
        { id: '1', title: 'Residential', query: 'Residential', listings: '0 Listings', image: require('@/assets/images/homes.png') },
        { id: '2', title: 'Plots & Land', query: 'Land', listings: '0 Listings', image: require('@/assets/images/plots.png') },
        { id: '3', title: 'Flats', query: 'Flats', listings: '0 Listings', image: require('@/assets/images/buildings.png') },
    ]);

    const onRefresh = React.useCallback(async () => {
        setRefreshing(true);
        await loadRecentProperties();
        setRefreshing(false);
    }, []);

    React.useEffect(() => {
        if (!authLoading && user?.role !== 'buyer') {
            loadRecentProperties();
        }
    }, [user?.role, authLoading]);

    if (authLoading) {
        return (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
                <ActivityIndicator size="large" color={THEME_COLOR} />
            </View>
        );
    }

    if (user?.role === 'buyer') {
        return <BuyerHome navigation={navigation} />;
    }

    const loadRecentProperties = async () => {
        try {
            const data = await PropertyService.getProperties();
            setRecentProperties(data.slice(0, 5));

            // Calculate real category counts
            const residentialCount = data.filter(p => p.property_category === 'Residential').length;
            const plotsCount = data.filter(p => p.property_category === 'Land' || p.property_category === 'Plot').length;
            const flatsCount = data.filter(p => p.property_category === 'Flat' || p.property_category === 'Commercial' || (p.property_category === 'Residential' && (p.title?.toLowerCase().includes('flat') || p.description?.toLowerCase().includes('flat')))).length;

            setCategories([
                { id: '1', title: 'Residential', query: 'Residential', listings: `${residentialCount} Listings`, image: require('@/assets/images/homes.png') },
                { id: '2', title: 'Plots & Land', query: 'Land', listings: `${plotsCount} Listings`, image: require('@/assets/images/plots.png') },
                { id: '3', title: 'Flats', query: 'Flat', listings: `${flatsCount} Listings`, image: require('@/assets/images/buildings.png') },
            ]);
        } catch (error) {
            console.error(error);
        }
    };

    const visibleNavItems = NAV_ITEMS.filter(item => {
        if (item.label === 'Sell' && (user?.role as string) === 'buyer') {
            return false;
        }
        return true;
    });

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} backgroundColor={colors.background} />
            <ExpoStatusBar style={theme === 'dark' ? 'light' : 'dark'} />

            {/* Header */}
            <View style={[styles.header, { backgroundColor: colors.cardBackground, borderBottomColor: colors.border }]}>
                <View style={styles.headerLeft}>
                    <TouchableOpacity onPress={() => navigation.openDrawer()} style={styles.logoContainer}>
                        <Ionicons name="menu" size={28} color={colors.text} />
                    </TouchableOpacity>
                    <Text style={[styles.headerTitle, { color: colors.text }]}>Vishray</Text>
                </View>
                <View style={styles.headerRight}>
                    <TouchableOpacity style={styles.iconButton}>
                        <Ionicons name="notifications-outline" size={24} color={colors.text} />
                        <View style={styles.notificationBadge} />
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.iconButton}
                        onPress={() => { vibrate(); navigation.navigate('profile'); }}
                    >
                        {user?.profile_image ? (
                            <Image
                                source={{ uri: user.profile_image }}
                                style={{ width: 34, height: 34, borderRadius: 17 }}
                            />
                        ) : (
                            <Ionicons name="person-circle-outline" size={34} color={colors.text} />
                        )}
                    </TouchableOpacity>
                </View>
            </View>

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[THEME_COLOR]} />
                }
            >
                {/* Search Bar */}
                <TouchableOpacity
                    style={[styles.searchContainer, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                    activeOpacity={0.8}
                    onPress={() => { vibrate(); navigation.navigate('searchProperties'); }}
                >
                    <Ionicons name="search-outline" size={20} color={colors.text + '80'} />
                    <TextInput
                        placeholder="Search for homes, plots, or buildings"
                        style={[styles.searchInput, { color: colors.text }]}
                        placeholderTextColor={colors.text + '80'}
                        editable={false}
                        pointerEvents="none"
                    />
                </TouchableOpacity>

                {/* Banner Section */}
                <View style={styles.bannerContainer}>
                    <ImageBackground
                        source={require('@/assets/images/banner.png')}
                        style={styles.bannerImage}
                        imageStyle={{ borderRadius: 20 }}
                    >
                        <LinearGradient
                            colors={['transparent', 'rgba(0,0,0,0.7)']}
                            style={styles.bannerGradient}
                        >
                            <View style={styles.featuredBadge}>
                                <Text style={styles.featuredText}>FEATURED</Text>
                            </View>
                            <Text style={styles.bannerTitle}>Hot Deals</Text>
                            <Text style={styles.bannerSubtitle}>Explore exclusive properties at best prices</Text>
                        </LinearGradient>
                    </ImageBackground>
                </View>

                {/* Quick Actions Grid */}
                <View style={styles.navGrid}>
                    {visibleNavItems.map((item) => (
                        <TouchableOpacity
                            key={item.id}
                            style={styles.navItem}
                            onPress={async () => {
                                vibrate();
                                if (!user && (item.label === 'Buy' || item.label === 'Sell')) {
                                    navigation.navigate('roleSelection');
                                    return;
                                }

                                if (item.label === 'Sell') {
                                    try {
                                        setCheckingLimit(true);
                                        const userId = await PropertyService.getUserId();
                                        const check = await PropertyService.checkListingLimit(userId);
                                        setCheckingLimit(false);
                                        if (!check.allowed) {
                                            Alert.alert(
                                                'Listing Limit Reach',
                                                check.reason || 'You have reached your listing limit. Please upgrade to continue.',
                                                [
                                                    { text: 'Cancel', style: 'cancel' },
                                                    { text: 'View Plans', onPress: () => navigation.navigate('subscriptionPlans') }
                                                ]
                                            );
                                            return;
                                        }
                                    } catch (error) {
                                        setCheckingLimit(false);
                                        console.log('Limit check failed, proceeding to screen', error);
                                    }
                                }

                                if (item.routeName) {
                                    navigation.navigate(item.routeName);
                                } else {
                                    navigation.navigate('searchProperties');
                                }
                            }}
                        >
                            <View style={[styles.navIconContainer, { backgroundColor: theme === 'dark' ? '#111827' : '#E9EEF1' }]}>
                                {item.label === 'Sell' && checkingLimit ? (
                                    <ActivityIndicator size="small" color={THEME_COLOR} />
                                ) : (
                                    item.type === 'Ionicons' ? (
                                        <Ionicons name={item.icon as any} size={24} color={THEME_COLOR} />
                                    ) : (
                                        <MaterialCommunityIcons name={item.icon as any} size={24} color={THEME_COLOR} />
                                    )
                                )}
                            </View>
                            <Text style={[styles.navLabel, { color: colors.text }]}>{item.label}</Text>
                        </TouchableOpacity>
                    ))}
                </View>

                {/* Categories Section */}
                <View style={styles.sectionHeader}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Categories</Text>
                    <TouchableOpacity>
                        <Text style={styles.viewAllText}>View all</Text>
                    </TouchableOpacity>
                </View>

                {categories.map((cat) => (
                    <TouchableOpacity
                        key={cat.id}
                        style={styles.categoryCard}
                        activeOpacity={0.9}
                        onPress={() => { vibrate(); navigation.navigate('searchProperties', { initialType: cat.query }); }}
                    >
                        <ImageBackground
                            source={cat.image}
                            style={styles.categoryImage}
                            imageStyle={{ borderRadius: 15 }}
                        >
                            <LinearGradient
                                colors={['rgba(0,0,0,0.2)', 'rgba(0,0,0,0.6)']}
                                style={styles.categoryGradient}
                            >
                                <View style={styles.categoryContent}>
                                    <View>
                                        <Text style={styles.categoryTitle}>{cat.title}</Text>
                                        <Text style={styles.categorySubtitle}>{cat.listings}</Text>
                                    </View>
                                    <Ionicons name="chevron-forward" size={24} color="white" />
                                </View>
                            </LinearGradient>
                        </ImageBackground>
                    </TouchableOpacity>
                ))}

                {recentProperties.length > 0 && (
                    <View style={styles.recentSection}>
                        <View style={styles.sectionHeader}>
                            <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent Properties</Text>
                            <TouchableOpacity onPress={() => navigation.navigate('searchProperties')}>
                                <Text style={styles.viewAllText}>View all</Text>
                            </TouchableOpacity>
                        </View>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ paddingHorizontal: 20 }}>
                            {recentProperties.map((prop, idx) => (
                                <TouchableOpacity
                                    key={idx}
                                    style={[styles.recentPropCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                                    onPress={() => { vibrate(); navigation.navigate('propertyDetails', { property: prop }); }}
                                >
                                    {prop.images && prop.images.length > 0 ? (
                                        <Image source={{ uri: prop.images[0] }} style={[styles.recentPropImage, prop.status === 'sold' && { opacity: 0.7 }]} />
                                    ) : (
                                        <View style={[styles.propImagePlaceholder, { backgroundColor: colors.border }]}>
                                            <Ionicons name="home-outline" size={30} color={colors.text + '80'} />
                                        </View>
                                    )}
                                    {prop.status === 'sold' && (
                                        <View style={styles.soldBadgeHome}>
                                            <Text style={styles.soldBadgeText}>SOLD</Text>
                                        </View>
                                    )}
                                    <View style={[styles.recentPropInfo, prop.status === 'sold' && { opacity: 0.6 }]}>
                                        <Text style={[styles.recentPropPrice, { color: THEME_COLOR }]}>₹{prop.price?.toLocaleString()}</Text>
                                        <Text style={[styles.recentPropTitle, { color: colors.text }]} numberOfLines={1}>{prop.title}</Text>
                                        <Text style={[styles.recentPropLocation, { color: colors.text + '80' }]} numberOfLines={1}><Ionicons name="location" size={12} color={colors.text + '80'} /> {prop.location}</Text>
                                    </View>
                                </TouchableOpacity>
                            ))}
                        </ScrollView>
                    </View>
                )}

                {/* Spacer padding for bottom tab */}
                <View style={{ height: 20 }} />
            </ScrollView>

            {/* Bottom Tab Bar */}
            <View style={[styles.bottomTab, { backgroundColor: colors.cardBackground, borderTopColor: colors.border }]}>
                <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); }}>
                    <Ionicons name="home" size={24} color={THEME_COLOR} />
                    <Text style={[styles.tabLabel, { color: THEME_COLOR }]}>Home</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); navigation.navigate('searchProperties'); }}>
                    <Ionicons name="search" size={24} color={colors.text + '80'} />
                    <Text style={[styles.tabLabel, { color: colors.text + '80' }]}>Search</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); navigation.navigate('savedProperties'); }}>
                    <Ionicons name="heart-outline" size={24} color={colors.text + '80'} />
                    <Text style={[styles.tabLabel, { color: colors.text + '80' }]}>Saved</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.tabItem} onPress={() => {
                    vibrate();
                    if (!user) {
                        Alert.alert(
                            'Sign In Required',
                            'Please sign in to view your inquiries and chats.',
                            [
                                { text: 'Cancel', style: 'cancel' },
                                { text: 'Sign In', onPress: () => navigation.navigate('login') }
                            ]
                        );
                        return;
                    }
                    navigation.navigate('inquiries');
                }}>
                    <Ionicons name="chatbubbles-outline" size={24} color={colors.text + '80'} />
                    <Text style={[styles.tabLabel, { color: colors.text + '80' }]}>Inquiries</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); navigation.navigate('profile'); }}>
                    <Ionicons name="person-outline" size={24} color={colors.text + '80'} />
                    <Text style={[styles.tabLabel, { color: colors.text + '80' }]}>Profile</Text>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#F8F9FA',
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 15,
        backgroundColor: 'white',
        borderBottomWidth: 1,
        borderBottomColor: '#EEE',
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    logoContainer: {
        marginRight: 10,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#333',
    },
    headerRight: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    iconButton: {
        marginLeft: 15,
        position: 'relative',
    },
    notificationBadge: {
        position: 'absolute',
        top: 2,
        right: 2,
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: THEME_COLOR,
        borderWidth: 1,
        borderColor: 'white',
    },
    scrollContent: {
        paddingBottom: 100,
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'white',
        marginHorizontal: 20,
        marginTop: 20,
        paddingHorizontal: 15,
        paddingVertical: 12,
        borderRadius: 15,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 5,
        elevation: 2,
    },
    searchInput: {
        flex: 1,
        marginLeft: 10,
        fontSize: 16,
        color: '#333',
    },
    bannerContainer: {
        marginHorizontal: 20,
        marginTop: 20,
        height: 200,
    },
    bannerImage: {
        width: '100%',
        height: '100%',
        justifyContent: 'flex-end',
    },
    bannerGradient: {
        width: '100%',
        height: '100%',
        borderRadius: 20,
        padding: 20,
        justifyContent: 'flex-end',
    },
    featuredBadge: {
        position: 'absolute',
        top: 15,
        left: 15,
        backgroundColor: THEME_COLOR,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
    },
    featuredText: {
        color: 'white',
        fontSize: 10,
        fontWeight: 'bold',
    },
    bannerTitle: {
        color: 'white',
        fontSize: 24,
        fontWeight: 'bold',
        marginBottom: 5,
    },
    bannerSubtitle: {
        color: 'rgba(255,255,255,0.9)',
        fontSize: 14,
    },
    navGrid: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        marginTop: 25,
    },
    navItem: {
        flex: 1,
        alignItems: 'center',
        paddingHorizontal: 5,
    },
    navIconContainer: {
        width: width > 600 ? 100 : 55,
        height: width > 600 ? 100 : 55,
        backgroundColor: '#E9EEF1',
        borderRadius: width > 600 ? 20 : 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 8,
    },
    navLabel: {
        fontSize: 12,
        color: '#666',
        fontWeight: '500',
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        marginTop: 30,
        marginBottom: 15,
    },
    sectionTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#333',
    },
    viewAllText: {
        color: THEME_COLOR,
        fontSize: 14,
        fontWeight: '500',
    },
    categoryCard: {
        marginHorizontal: 20,
        height: 140,
        marginBottom: 15,
        borderRadius: 15,
        overflow: 'hidden',
    },
    categoryImage: {
        width: '100%',
        height: '100%',
    },
    categoryGradient: {
        width: '100%',
        height: '100%',
        justifyContent: 'flex-end',
        padding: 20,
    },
    categoryContent: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    categoryTitle: {
        color: 'white',
        fontSize: 22,
        fontWeight: 'bold',
    },
    categorySubtitle: {
        color: 'rgba(255,255,255,0.8)',
        fontSize: 14,
    },
    recentSection: {
        marginTop: 10,
        marginBottom: 20,
    },
    recentPropCard: {
        width: 220,
        backgroundColor: 'white',
        borderRadius: 15,
        marginRight: 15,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: '#EFEFEF',
    },
    recentPropImage: {
        width: '100%',
        height: 120,
        resizeMode: 'cover',
    },
    propImagePlaceholder: {
        width: '100%',
        height: 120,
        backgroundColor: '#F0F0F0',
        justifyContent: 'center',
        alignItems: 'center',
    },
    recentPropInfo: {
        padding: 12,
    },
    recentPropPrice: {
        fontSize: 16,
        fontWeight: 'bold',
        color: THEME_COLOR,
        marginBottom: 4,
    },
    recentPropTitle: {
        fontSize: 14,
        fontWeight: 'bold',
        color: '#333',
        marginBottom: 4,
    },
    recentPropLocation: {
        fontSize: 12,
        color: '#666',
    },
    bottomTab: {
        flexDirection: 'row',
        height: 70,
        backgroundColor: 'white',
        borderTopWidth: 1,
        borderTopColor: '#EEE',
        paddingHorizontal: 10,
        alignItems: 'center',
        justifyContent: 'space-around',
    },
    tabItem: {
        alignItems: 'center',
        justifyContent: 'center',
        flex: 1,
    },
    tabLabel: {
        fontSize: 11,
        color: '#999',
        marginTop: 4,
    },
    fabSpacer: {
        width: 60,
    },
    fab: {
        position: 'absolute',
        top: -25,
        left: (width - 60) / 2,
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: '#20B2AA',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#20B2AA',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
        elevation: 8,
    },
    soldBadgeHome: {
        position: 'absolute',
        top: 10,
        right: 10,
        backgroundColor: 'rgba(0,0,0,0.6)',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 4,
    },
    soldBadgeText: {
        color: 'white',
        fontSize: 10,
        fontWeight: 'bold',
    },
});
