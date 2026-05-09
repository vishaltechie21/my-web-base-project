import React, { useState } from 'react';
import {
    StyleSheet,
    View,
    Text,
    ScrollView,
    TextInput,
    TouchableOpacity,
    Image,
    SafeAreaView,
    ImageBackground,
    RefreshControl,
    Platform,
    StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { vibrate } from '../utils/haptics';
import { useAuth } from '../hooks/useAuth';
import { PropertyService, PropertyData } from '../services/propertyService';
import { useTheme } from '../context/ThemeContext';

const THEME_BLUE = '#20B1A9'; // Darker blue matching the screenshot
const TEXT_DARK = '#111827';
const TEXT_MUTED = '#6B7280';
const BG_GRAY = '#F9FAFB';



const FILTERS = ['Buy', 'Rent', 'Residential', 'Commercial'];

export default function BuyerHome({ navigation }: any) {
    const { user } = useAuth();
    const { colors, theme } = useTheme();
    const [activeFilter, setActiveFilter] = useState('Buy');
    const [savedIds, setSavedIds] = useState<string[]>([]);
    const [refreshing, setRefreshing] = React.useState(false);
    const [featuredProperties, setFeaturedProperties] = useState<PropertyData[]>([]);
    const [recommendedProperties, setRecommendedProperties] = useState<PropertyData[]>([]);
    const [recentProperties, setRecentProperties] = useState<PropertyData[]>([]);

    const loadSavedIds = React.useCallback(async () => {
        try {
            const saved = await PropertyService.getSavedPropertiesLocal();
            setSavedIds(saved.map(p => p.id || ''));
        } catch (e) {
            console.error('Error loading saved IDs', e);
        }
    }, []);

    const loadRecentProperties = React.useCallback(async () => {
        try {
            const userCity = user?.city;
            const [featured, recommended, recent] = await Promise.all([
                PropertyService.getFeaturedProperties(),
                PropertyService.getRecommendedProperties({ city: userCity || undefined }),
                PropertyService.getProperties()
            ]);
            
            // Sort featured properties by views descending
            const sortedFeatured = [...featured].sort((a, b) => (b.views || 0) - (a.views || 0));
            
            setFeaturedProperties(sortedFeatured);
            setRecommendedProperties(recommended);
            setRecentProperties(recent.slice(0, 10)); // just display up to 10 recents
        } catch (error) {
            console.error('Failed to load properties', error);
        }
    }, [user?.city]);

    const getFilteredList = (list: PropertyData[]) => {
        if (!activeFilter || activeFilter === 'Buy') return list;
        if (activeFilter === 'Rent') return list.filter(p => (p as any).listing_type?.toLowerCase() === 'rent');
        return list.filter(p => p.property_category?.toLowerCase() === activeFilter.toLowerCase());
    };

    const filteredFeatured = getFilteredList(featuredProperties);
    const filteredRecommended = getFilteredList(recommendedProperties);
    const filteredRecent = getFilteredList(recentProperties);

    const onRefresh = React.useCallback(async () => {
        setRefreshing(true);
        await Promise.all([loadRecentProperties(), loadSavedIds()]);
        setRefreshing(false);
    }, [loadRecentProperties, loadSavedIds]);

    React.useEffect(() => {
        loadRecentProperties();
        loadSavedIds();
    }, [loadRecentProperties, loadSavedIds]);

    const toggleSaveProperty = async (property: PropertyData) => {
        if (!property.id) return;
        vibrate();
        const isSaved = savedIds.includes(property.id);
        if (isSaved) {
            await PropertyService.removeSavedPropertyLocal(property.id);
            setSavedIds(prev => prev.filter(id => id !== property.id));
        } else {
            await PropertyService.savePropertyLocal(property);
            setSavedIds(prev => [...prev, property.id || '']);
        }
    };

    const userName = (user as any)?.full_name || user?.name || 'User';

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} backgroundColor={colors.background} />
            
            <ScrollView 
                showsVerticalScrollIndicator={false} 
                contentContainerStyle={styles.scrollContent}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[THEME_BLUE]} />
                }
            >
                
                {/* Custom Header matching the screenshot */}
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.openDrawer()} style={styles.menuBtn}>
                        <Ionicons name="menu" size={28} color={colors.text} />
                    </TouchableOpacity>
 
                    <TouchableOpacity onPress={() => navigation.navigate('profile')} style={styles.profileRow}>
                        <Image 
                            source={user?.profile_image ? { uri: user.profile_image } : { uri: 'https://i.pravatar.cc/150?u=' + (user?.id || 'guest') }} 
                            style={styles.avatar} 
                        />
                        <View style={styles.headerTexts}>
                            <Text style={[styles.greetingText, { color: colors.text + '80' }]}>Good morning,</Text>
                            <Text style={[styles.nameText, { color: colors.text }]}>{userName}</Text>
                        </View>
                    </TouchableOpacity>
                    <View style={styles.headerRightActions}>
                        <TouchableOpacity style={styles.iconButton}>
                            <View style={[styles.notificationWrapper, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                                <Ionicons name="notifications" size={22} color={colors.text} />
                            </View>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Hero Title */}
                <Text style={[styles.heroTitle, { color: colors.text }]}>Find your dream home</Text>

                {/* Search Bar */}
                <TouchableOpacity 
                    style={[styles.searchContainer, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                    activeOpacity={0.8}
                    onPress={() => { vibrate(); navigation.navigate('searchProperties'); }}
                >
                    <Ionicons name="search-outline" size={20} color={colors.text + '80'} />
                    <TextInput
                        placeholder="City, locality, or keyword"
                        style={[styles.searchInput, { color: colors.text }]}
                        placeholderTextColor={colors.text + '80'}
                        editable={false}
                        pointerEvents="none"
                    />
                </TouchableOpacity>

                {/* Filter Chips */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersContainer}>
                    {FILTERS.map((item) => (
                        <TouchableOpacity 
                            key={item} 
                            style={[styles.filterChip, activeFilter === item && styles.filterChipActive]}
                            onPress={() => {
                                vibrate();
                                setActiveFilter(item);
                            }}
                        >
                            <Text style={[styles.filterText, activeFilter === item && styles.filterTextActive]}>{item}</Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>

                {/* Featured Properties */}
                <View style={styles.sectionHeader}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Featured Properties</Text>
                    <TouchableOpacity onPress={() => navigation.navigate('searchProperties', { initialType: activeFilter === 'Buy' || activeFilter === 'Rent' ? undefined : activeFilter })}>
                        <Text style={[styles.seeAllText, { color: colors.primary }]}>See all</Text>
                    </TouchableOpacity>
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalList}>
                    {filteredFeatured.map(item => (
                        <TouchableOpacity key={item.id} style={styles.featuredCard} onPress={() => { vibrate(); navigation.navigate('propertyDetails', { property: item }); }}>
                            <ImageBackground source={{ uri: item.images?.[0] || 'https://via.placeholder.com/800' }} style={styles.featuredImage} imageStyle={{ borderRadius: 16 }}>
                                {item.is_featured && (
                                    <View style={styles.premiumBadge}>
                                        <Text style={styles.premiumText}>FEATURED</Text>
                                    </View>
                                )}
                                <TouchableOpacity 
                                    style={styles.heartBtn}
                                    onPress={(e) => {
                                        e.stopPropagation();
                                        toggleSaveProperty(item);
                                    }}
                                >
                                    <Ionicons 
                                        name={savedIds.includes(item.id || '') ? "heart" : "heart-outline"} 
                                        size={18} 
                                        color={savedIds.includes(item.id || '') ? "#FF4B4B" : "#EF4444"} 
                                    />
                                </TouchableOpacity>
                            </ImageBackground>
                            <View style={[styles.featuredInfo, { backgroundColor: colors.cardBackground }]}>
                                <Text style={[styles.featuredPrice, { color: THEME_BLUE }]}>₹{item.price?.toLocaleString() || 'N/A'}</Text>
                                <Text style={[styles.featuredTitle, { color: colors.text }]} numberOfLines={1}>{item.title}</Text>
                                <View style={styles.locationRow}>
                                    <Ionicons name="location-sharp" size={14} color={colors.text + '80'} />
                                    <Text style={[styles.locationText, { color: colors.text + '80' }]}>{item.location}</Text>
                                </View>
                                <View style={styles.statsRow}>
                                    <View style={styles.statItem}><Ionicons name="bed-outline" size={14} color={colors.text + '80'} /><Text style={[styles.statText, { color: colors.text }]}>{item.bedrooms || 0}</Text></View>
                                    <View style={styles.statItem}><Ionicons name="water-outline" size={14} color={colors.text + '80'} /><Text style={[styles.statText, { color: colors.text }]}>{item.bathrooms || 0}</Text></View>
                                    <View style={styles.statItem}><Ionicons name="scan-outline" size={14} color={colors.text + '80'} /><Text style={[styles.statText, { color: colors.text }]}>{item.size_sqft?.toLocaleString() || 0}ft²</Text></View>
                                </View>
                            </View>
                        </TouchableOpacity>
                    ))}
                </ScrollView>

                {/* Recommended for You */}
                <View style={styles.sectionHeader}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Recommended for You</Text>
                </View>

                <View style={styles.recommendedContainer}>
                    {filteredRecommended.map(item => (
                        <TouchableOpacity key={item.id} style={[styles.recommendedCard, { backgroundColor: colors.cardBackground }]} onPress={() => { vibrate(); navigation.navigate('propertyDetails', { property: item }); }}>
                            <Image source={{ uri: item.images?.[0] || 'https://via.placeholder.com/200' }} style={styles.recommendedImage} />
                            <View style={styles.recommendedInfo}>
                                <Text style={[styles.recTitle, { color: colors.text }]} numberOfLines={1}>{item.title}</Text>
                                <Text style={[styles.recPrice, { color: THEME_BLUE }]}>₹{item.price?.toLocaleString() || 'N/A'}</Text>
                                <Text style={[styles.recLocation, { color: colors.text + '80' }]} numberOfLines={1}>{item.location}</Text>
                            </View>
                            <View style={[styles.arrowBtn, { backgroundColor: colors.background }]}>
                                <Ionicons name="chevron-forward" size={16} color={colors.text} />
                            </View>
                        </TouchableOpacity>
                    ))}
                </View>

                {/* Recently Viewed */}
                <View style={styles.sectionHeader}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Recently Viewed</Text>
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.recentList}>
                    {filteredRecent.map(item => (
                        <TouchableOpacity key={item.id} style={styles.recentCard} onPress={() => { vibrate(); navigation.navigate('propertyDetails', { property: item }); }}>
                            <ImageBackground source={{ uri: item.images?.[0] || 'https://via.placeholder.com/400' }} style={styles.recentImage} imageStyle={{ borderRadius: 16 }}>
                                <View style={styles.recentOverlay}>
                                    <Text style={styles.recentPrice}>₹{item.price?.toLocaleString() || 'N/A'}</Text>
                                    <Text style={styles.recentTitle} numberOfLines={1}>{item.title}</Text>
                                </View>
                            </ImageBackground>
                        </TouchableOpacity>
                    ))}
                </ScrollView>

                <View style={{ height: 20 }} />
            </ScrollView>

            {/* Bottom Tab Bar */}
            <View style={[styles.bottomTab, { backgroundColor: colors.cardBackground, borderTopColor: colors.border }]}>
                <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); }}>
                    <Ionicons name="home" size={24} color={colors.primary} />
                    <Text style={[styles.tabLabel, { color: colors.primary }]}>Home</Text>
                </TouchableOpacity>
 
                <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); navigation.navigate('searchProperties'); }}>
                    <Ionicons name="search" size={24} color={colors.subText} />
                    <Text style={[styles.tabLabel, { color: colors.subText }]}>Search</Text>
                </TouchableOpacity>
 
                <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); navigation.navigate('savedProperties'); }}>
                    <Ionicons name="heart" size={24} color={colors.subText} />
                    <Text style={[styles.tabLabel, { color: colors.subText }]}>Saved</Text>
                </TouchableOpacity>
 
                <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); navigation.navigate('inquiries'); }}>
                    <Ionicons name="chatbubble" size={24} color={colors.subText} />
                    <Text style={[styles.tabLabel, { color: colors.subText }]}>Inquiries</Text>
                </TouchableOpacity>
 
                <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); navigation.navigate('profile'); }}>
                    <Ionicons name="person" size={24} color={colors.subText} />
                    <Text style={[styles.tabLabel, { color: colors.subText }]}>Profile</Text>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: BG_GRAY,
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    },
    scrollContent: {
        paddingTop: 10,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        marginBottom: 20,
    },
    menuBtn: {
        marginRight: 15,
    },
    headerRightActions: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    profileRow: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#E5E7EB',
    },
    headerTexts: {
        marginLeft: 12,
    },
    greetingText: {
        fontSize: 13,
        color: TEXT_MUTED,
        fontWeight: '500',
    },
    nameText: {
        fontSize: 16,
        color: TEXT_DARK,
        fontWeight: 'bold',
    },
    iconButton: {},
    notificationWrapper: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: 'white',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#F3F4F6',
    },
    heroTitle: {
        fontSize: 26,
        fontWeight: 'bold',
        color: TEXT_DARK,
        paddingHorizontal: 20,
        marginBottom: 16,
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'white',
        marginHorizontal: 20,
        paddingHorizontal: 16,
        height: 52,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: '#F3F4F6',
        marginBottom: 20,
    },
    searchInput: {
        flex: 1,
        marginLeft: 10,
        fontSize: 15,
        color: TEXT_DARK,
    },
    filtersContainer: {
        paddingHorizontal: 20,
        marginBottom: 24,
    },
    filterChip: {
        paddingHorizontal: 20,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: 'white',
        borderWidth: 1,
        borderColor: '#F3F4F6',
        marginRight: 12,
        height: 40,
        justifyContent: 'center',
    },
    filterChipActive: {
        backgroundColor: THEME_BLUE,
        borderColor: THEME_BLUE,
    },
    filterText: {
        fontSize: 14,
        color: TEXT_DARK,
        fontWeight: '500',
    },
    filterTextActive: {
        color: 'white',
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        marginBottom: 16,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: TEXT_DARK,
    },
    seeAllText: {
        fontSize: 14,
        fontWeight: '600',
        color: THEME_BLUE,
    },
    horizontalList: {
        paddingHorizontal: 20,
        paddingBottom: 24,
    },
    featuredCard: {
        width: 260,
        backgroundColor: 'white',
        borderRadius: 16,
        marginRight: 16,
        borderWidth: 1,
        borderColor: '#F3F4F6',
        overflow: 'hidden',
    },
    featuredImage: {
        width: '100%',
        height: 160,
        padding: 12,
        justifyContent: 'space-between',
    },
    premiumBadge: {
        alignSelf: 'flex-start',
        backgroundColor: THEME_BLUE,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
    },
    premiumText: {
        color: 'white',
        fontSize: 10,
        fontWeight: 'bold',
    },
    heartBtn: {
        alignSelf: 'flex-end',
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: 'white',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 2,
    },
    featuredInfo: {
        padding: 16,
    },
    featuredPrice: {
        fontSize: 18,
        fontWeight: 'bold',
        color: THEME_BLUE,
        marginBottom: 4,
    },
    featuredTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        color: TEXT_DARK,
        marginBottom: 6,
    },
    locationRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
    },
    locationText: {
        fontSize: 13,
        color: TEXT_MUTED,
        marginLeft: 4,
    },
    statsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        borderTopWidth: 1,
        borderTopColor: '#F3F4F6',
        paddingTop: 12,
    },
    statItem: {
        flexDirection: 'row',
        alignItems: 'center',
        marginRight: 16,
    },
    statText: {
        fontSize: 13,
        color: TEXT_MUTED,
        marginLeft: 6,
        fontWeight: '500',
    },
    recommendedContainer: {
        paddingHorizontal: 20,
        marginBottom: 24,
    },
    recommendedCard: {
        flexDirection: 'row',
        backgroundColor: 'white',
        padding: 12,
        borderRadius: 16,
        alignItems: 'center',
        marginBottom: 12,
        borderWidth: 1,
        borderColor: '#F3F4F6',
    },
    recommendedImage: {
        width: 64,
        height: 64,
        borderRadius: 12,
    },
    recommendedInfo: {
        flex: 1,
        marginLeft: 12,
    },
    recTitle: {
        fontSize: 15,
        fontWeight: 'bold',
        color: TEXT_DARK,
        marginBottom: 4,
    },
    recPrice: {
        fontSize: 15,
        fontWeight: 'bold',
        color: THEME_BLUE,
        marginBottom: 2,
    },
    recLocation: {
        fontSize: 11,
        color: TEXT_MUTED,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
        fontWeight: '600',
    },
    arrowBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#F3F4F6',
        justifyContent: 'center',
        alignItems: 'center',
    },
    recentList: {
        paddingHorizontal: 20,
    },
    recentCard: {
        width: 160,
        height: 120,
        marginRight: 16,
        borderRadius: 16,
    },
    recentImage: {
        width: '100%',
        height: '100%',
        justifyContent: 'flex-end',
    },
    recentOverlay: {
        padding: 12,
        backgroundColor: 'rgba(0,0,0,0.3)',
        borderBottomLeftRadius: 16,
        borderBottomRightRadius: 16,
    },
    recentPrice: {
        color: 'white',
        fontSize: 15,
        fontWeight: 'bold',
    },
    recentTitle: {
        color: 'white',
        fontSize: 11,
        marginTop: 2,
    },
    bottomTab: {
        flexDirection: 'row',
        height: 65,
        backgroundColor: 'white',
        borderTopWidth: 1,
        borderTopColor: '#F3F4F6',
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
        color: '#9CA3AF',
        marginTop: 4,
        fontWeight: '500',
    },
});
