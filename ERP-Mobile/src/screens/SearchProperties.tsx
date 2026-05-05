import React, { useEffect, useState } from 'react';
import { 
    View, Text, StyleSheet, SafeAreaView, TouchableOpacity, FlatList, 
    ActivityIndicator, Image, TextInput, StatusBar, Platform, Dimensions, ScrollView, Modal, FlatList as RNFlatList
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { PropertyService, PropertyData } from '../services/propertyService';
import { useTheme } from '../context/ThemeContext';

const { width } = Dimensions.get('window');

export default function SearchPropertiesScreen({ route, navigation }: any) {
    const { colors, theme } = useTheme();
    const [properties, setProperties] = useState<PropertyData[]>([]);
    const [loading, setLoading] = useState(true);
    const [viewMode, setViewMode] = useState<'LIST' | 'GRID'>('LIST');
    
    // Filters State
    const [searchQuery, setSearchQuery] = useState('');
    const [priceFilter, setPriceFilter] = useState('');
    const [bhkFilter, setBhkFilter] = useState('');
    const [typeFilter, setTypeFilter] = useState(route.params?.initialType || '');
    
    // Modal State
    const [showModal, setShowModal] = useState(false);
    const [modalData, setModalData] = useState<{ title: string, options: string[], value: string, onSelect: (v: string) => void }>({
        title: '', options: [], value: '', onSelect: () => {}
    });

    useEffect(() => {
        loadProperties();
    }, []);

    const loadProperties = async () => {
        try {
            setLoading(true);
            const data = await PropertyService.getProperties();
            setProperties(data);
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const filterProperties = () => {
        let filtered = properties;
        if (searchQuery) {
            filtered = filtered.filter(p => 
                p.title?.toLowerCase().includes(searchQuery.toLowerCase()) || 
                p.location?.toLowerCase().includes(searchQuery.toLowerCase())
            );
        }
        if (bhkFilter) {
            const bhk = parseInt(bhkFilter);
            if (!isNaN(bhk)) {
                if (bhk === 4) {
                    filtered = filtered.filter(p => (p.bedrooms || 0) >= 4);
                } else {
                    filtered = filtered.filter(p => p.bedrooms === bhk);
                }
            }
        }
        if (typeFilter) {
            filtered = filtered.filter(p => 
                p.property_category?.toLowerCase().includes(typeFilter.toLowerCase())
            );
        }
        if (priceFilter) {
            if (priceFilter === '< 50L') {
                filtered = filtered.filter(p => (p.price || 0) < 5000000);
            } else if (priceFilter === '50L - 1Cr') {
                filtered = filtered.filter(p => (p.price || 0) >= 5000000 && (p.price || 0) <= 10000000);
            } else if (priceFilter === '> 1Cr') {
                filtered = filtered.filter(p => (p.price || 0) > 10000000);
            }
        }
        return filtered;
    };
    
    const filteredProperties = filterProperties();
    
    const openPriceModal = () => {
        setModalData({
            title: 'Price Range',
            options: ['All Prices', '< 50L', '50L - 1Cr', '> 1Cr'],
            value: priceFilter || 'All Prices',
            onSelect: (v) => setPriceFilter(v === 'All Prices' ? '' : v)
        });
        setShowModal(true);
    };
    
    const openBhkModal = () => {
        setModalData({
            title: 'BHK Type',
            options: ['All BHK', '1 BHK', '2 BHK', '3 BHK', '4+ BHK'],
            value: bhkFilter || 'All BHK',
            onSelect: (v) => setBhkFilter(v === 'All BHK' ? '' : v)
        });
        setShowModal(true);
    };
    
    const openTypeModal = () => {
        setModalData({
            title: 'Property Type',
            options: ['All Types', 'Residential', 'Commercial', 'Land'],
            value: typeFilter || 'All Types',
            onSelect: (v) => setTypeFilter(v === 'All Types' ? '' : v)
        });
        setShowModal(true);
    };



    const renderItem = ({ item }: { item: PropertyData }) => {
        if (viewMode === 'GRID') {
            return (
                <TouchableOpacity 
                    style={[styles.gridCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]} 
                    activeOpacity={0.9} 
                    onPress={() => navigation.navigate('propertyDetails', { property: item })}
                >
                    <View style={styles.gridImageContainer}>
                        {item.images && item.images.length > 0 ? (
                            <Image source={{ uri: item.images[0] }} style={styles.image} />
                        ) : (
                            <View style={[styles.placeholderImage, { backgroundColor: colors.border }]}>
                                <Ionicons name="home-outline" size={30} color={colors.text + '80'} />
                            </View>
                        )}
                        <TouchableOpacity style={styles.gridHeartButton}>
                            <Ionicons name="heart" size={16} color={colors.text} />
                        </TouchableOpacity>
                    </View>
                    
                    <View style={styles.gridInfo}>
                        <Text style={[styles.gridPrice, { color: colors.primary }]}>₹{item.price?.toLocaleString() || '850,000'}</Text>
                        <Text style={[styles.gridTitle, { color: colors.text }]} numberOfLines={1}>{item.title || 'Property Name'}</Text>
                        
                        <View style={styles.gridLocationContainer}>
                            <Ionicons name="location" size={12} color={colors.text + '80'} />
                            <Text style={[styles.gridLocation, { color: colors.text + '80' }]} numberOfLines={1}>{item.location || 'Location'}</Text>
                        </View>
                        
                        <View style={styles.gridFeatures}>
                            {item.bedrooms !== undefined && item.bedrooms > 0 && (
                                <View style={styles.gridFeatureItem}>
                                    <Ionicons name="bed-outline" size={12} color={colors.text + '80'} />
                                    <Text style={[styles.gridFeatureText, { color: colors.text }]} numberOfLines={1}>{item.bedrooms} BHK</Text>
                                </View>
                            )}
                            {item.size_sqft !== undefined && item.size_sqft > 0 && (
                                <View style={styles.gridFeatureItem}>
                                    <MaterialCommunityIcons name="ruler-square" size={12} color={colors.text + '80'} />
                                    <Text style={[styles.gridFeatureText, { color: colors.text }]} numberOfLines={1}>{item.size_sqft >= 1000 ? `${(item.size_sqft / 1000).toFixed(1)}k` : item.size_sqft}</Text>
                                </View>
                            )}
                            {(!item.bedrooms && !item.size_sqft) && (
                                <View style={styles.gridFeatureItem}>
                                    <Ionicons name="business-outline" size={12} color={colors.text + '80'} />
                                    <Text style={[styles.gridFeatureText, { color: colors.text }]} numberOfLines={1}>{item.property_category || 'N/A'}</Text>
                                </View>
                            )}
                        </View>
                    </View>
                </TouchableOpacity>
            );
        }

        // LIST mode default
        return (
            <TouchableOpacity 
                style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]} 
                activeOpacity={0.9} 
                onPress={() => navigation.navigate('propertyDetails', { property: item })}
            >
                <View style={styles.imageContainer}>
                    {item.images && item.images.length > 0 ? (
                        <Image source={{ uri: item.images[0] }} style={styles.image} />
                    ) : (
                        <View style={[styles.placeholderImage, { backgroundColor: colors.border }]}>
                            <Ionicons name="home-outline" size={40} color={colors.text + '80'} />
                        </View>
                    )}
                    <TouchableOpacity style={styles.heartButton}>
                        <Ionicons name="heart" size={20} color={colors.text} />
                    </TouchableOpacity>
                </View>
                
                <View style={styles.info}>
                    <Text style={[styles.price, { color: colors.primary }]}>₹{item.price?.toLocaleString() || '850,000'}</Text>
                    <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>{item.title || 'The Grand Residence Luxury Villa'}</Text>
                    
                    <View style={styles.locationContainer}>
                        <Ionicons name="location" size={14} color={colors.text + '80'} />
                        <Text style={[styles.location, { color: colors.text + '80' }]} numberOfLines={1}>{item.location || 'Beverly Hills, CA'}</Text>
                    </View>
                    
                    <View style={styles.features}>
                        {item.bedrooms !== undefined && item.bedrooms > 0 && (
                            <View style={styles.featureItem}>
                                <Ionicons name="bed-outline" size={16} color={colors.text + '80'} />
                                <Text style={[styles.featureText, { color: colors.text }]}>{item.bedrooms} BHK</Text>
                            </View>
                        )}
                        {item.bathrooms !== undefined && item.bathrooms > 0 && (
                            <View style={styles.featureItem}>
                                <MaterialCommunityIcons name="shower" size={16} color={colors.text + '80'} />
                                <Text style={[styles.featureText, { color: colors.text }]}>{item.bathrooms} Baths</Text>
                            </View>
                        )}
                        {item.size_sqft !== undefined && item.size_sqft > 0 && (
                            <View style={styles.featureItem}>
                                <MaterialCommunityIcons name="ruler-square" size={16} color={colors.text + '80'} />
                                <Text style={[styles.featureText, { color: colors.text }]}>{item.size_sqft.toLocaleString()} sqft</Text>
                            </View>
                        )}
                        {(!item.bedrooms && !item.bathrooms && !item.size_sqft) && (
                            <View style={styles.featureItem}>
                                <Ionicons name="business" size={16} color={colors.text + '80'} />
                                <Text style={[styles.featureText, { color: colors.text }]}>{item.property_category || 'N/A'}</Text>
                            </View>
                        )}
                    </View>
                </View>
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} backgroundColor={colors.background} />
            
            {/* Header */}
            <View style={[styles.header, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Search Properties</Text>
                <TouchableOpacity style={styles.optionsBtn}>
                    <Ionicons name="options-outline" size={24} color={colors.text} />
                </TouchableOpacity>
            </View>

            {/* Search Input */}
            <View style={[styles.searchContainer, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                <Ionicons name="search" size={20} color={colors.text + '80'} />
                <TextInput
                    placeholder="Search location, project or builder"
                    style={[styles.searchInput, { color: colors.text }]}
                    placeholderTextColor={colors.text + '80'}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                />
            </View>

            {/* Filters */}
            <View style={styles.filtersContainer}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <TouchableOpacity 
                        style={[styles.filterPill, priceFilter && { backgroundColor: colors.primary, borderColor: colors.primary }]}
                        onPress={openPriceModal}
                    >
                        <Text style={[styles.filterPillText, { color: priceFilter ? '#FFF' : colors.text }]}>
                            {priceFilter || 'Price Range'}
                        </Text>
                        <Ionicons name="chevron-down" size={14} color={priceFilter ? '#FFF' : colors.text} />
                    </TouchableOpacity>
                    <TouchableOpacity 
                        style={[styles.filterPill, bhkFilter && { backgroundColor: colors.primary, borderColor: colors.primary }]}
                        onPress={openBhkModal}
                    >
                        <Text style={[styles.filterPillText, { color: bhkFilter ? '#FFF' : colors.text }]}>
                            {bhkFilter || 'BHK Type'}
                        </Text>
                        <Ionicons name="chevron-down" size={14} color={bhkFilter ? '#FFF' : colors.text} />
                    </TouchableOpacity>
                    <TouchableOpacity 
                        style={[styles.filterPill, typeFilter && { backgroundColor: colors.primary, borderColor: colors.primary }]}
                        onPress={openTypeModal}
                    >
                        <Text style={[styles.filterPillText, { color: typeFilter ? '#FFF' : colors.text }]}>
                            {typeFilter || 'Property Type'}
                        </Text>
                        <Ionicons name="chevron-down" size={14} color={typeFilter ? '#FFF' : colors.text} />
                    </TouchableOpacity>
                </ScrollView>
            </View>

            {/* Filter Selection Modal */}
            <Modal
                visible={showModal}
                transparent={true}
                animationType="slide"
                onRequestClose={() => setShowModal(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: colors.text }]}>{modalData.title}</Text>
                            <TouchableOpacity onPress={() => setShowModal(false)}>
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>
                        <RNFlatList
                            data={modalData.options}
                            keyExtractor={(item) => item}
                            renderItem={({ item }) => (
                                <TouchableOpacity 
                                    style={[styles.optionItem, modalData.value === item && { backgroundColor: colors.primary + '10' }]}
                                    onPress={() => {
                                        modalData.onSelect(item);
                                        setShowModal(false);
                                    }}
                                >
                                    <Text style={[styles.optionText, { color: colors.text, fontWeight: modalData.value === item ? 'bold' : 'normal' }]}>{item}</Text>
                                    {modalData.value === item && (
                                        <Ionicons name="checkmark" size={20} color={colors.primary} />
                                    )}
                                </TouchableOpacity>
                            )}
                        />
                    </View>
                </View>
            </Modal>

            <View style={styles.resultsHeader}>
                <Text style={[styles.resultsText, { color: colors.text + '90' }]}>
                    Showing {filteredProperties.length} results
                </Text>

                {/* View Toggle */}
                <View style={[styles.viewToggleContainer, { backgroundColor: colors.cardBackground }]}>
                    <TouchableOpacity 
                        style={[styles.toggleBtn, viewMode === 'LIST' && [styles.activeToggleBtn, { backgroundColor: colors.background }]]} 
                        onPress={() => setViewMode('LIST')}
                    >
                        <Ionicons name="list" size={16} color={viewMode === 'LIST' ? colors.primary : colors.text + '60'} />
                    </TouchableOpacity>
                    <TouchableOpacity 
                        style={[styles.toggleBtn, viewMode === 'GRID' && [styles.activeToggleBtn, { backgroundColor: colors.background }]]} 
                        onPress={() => setViewMode('GRID')}
                    >
                        <Ionicons name="grid" size={16} color={viewMode === 'GRID' ? colors.primary : colors.text + '60'} />
                    </TouchableOpacity>
                </View>
            </View>

            {/* Content area */}
            <View style={{ flex: 1 }}>
                {loading ? (
                    <View style={styles.centerContent}>
                        <ActivityIndicator size="large" color={colors.primary} />
                    </View>
                ) : filteredProperties.length === 0 ? (
                    <View style={styles.centerContent}>
                        <Ionicons name="search" size={64} color={colors.primary + '80'} />
                        <Text style={[styles.emptyTitle, { color: colors.text }]}>No Properties Found</Text>
                    </View>
                ) : (
                    <FlatList
                        key={viewMode}
                        data={filteredProperties}
                        keyExtractor={(item, index) => item.id || index.toString()}
                        renderItem={renderItem}
                        contentContainerStyle={[styles.listContent, viewMode === 'GRID' && styles.gridListContent]}
                        numColumns={viewMode === 'GRID' ? 2 : 1}
                        showsVerticalScrollIndicator={false}
                    />
                )}
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 15, height: 50, borderBottomWidth: 1 },
    backBtn: { width: 44, height: 44, justifyContent: 'center', alignItems: 'flex-start' },
    headerTitle: { fontSize: 18, fontWeight: 'bold' },
    optionsBtn: { width: 44, height: 44, justifyContent: 'center', alignItems: 'flex-end' },
    
    searchContainer: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 15, paddingHorizontal: 15, paddingVertical: 12, borderRadius: 12, marginTop: 10, borderWidth: 1 },
    searchInput: { flex: 1, marginLeft: 10, fontSize: 14 },
    
    filtersContainer: { flexDirection: 'row', marginTop: 15 },
    filterPill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, marginRight: 10, borderWidth: 1, borderColor: 'transparent', marginLeft: 15 },
    filterPillText: { fontSize: 13, marginRight: 5, fontWeight: '500' },
    
    resultsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 15, marginTop: 15, marginBottom: 5 },
    resultsText: { fontSize: 14, fontWeight: '500' },
    
    viewToggleContainer: { flexDirection: 'row', borderRadius: 20, padding: 4, elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 2 },
    toggleBtn: { paddingVertical: 6, paddingHorizontal: 12, alignItems: 'center', borderRadius: 16 },
    activeToggleBtn: { elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 1 },
    
    centerContent: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    emptyTitle: { marginTop: 16, fontSize: 18, fontWeight: '500' },
    
    listContent: { padding: 15, paddingBottom: 30 },
    gridListContent: { padding: 10, paddingBottom: 30 },
    
    // LIST VIEW STYLES
    card: { borderRadius: 16, marginBottom: 20, overflow: 'hidden', borderWidth: 1 },
    imageContainer: { width: '100%', height: 200, position: 'relative' },
    image: { width: '100%', height: '100%', resizeMode: 'cover' },
    placeholderImage: { width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center' },
    heartButton: { position: 'absolute', top: 15, right: 15, backgroundColor: 'rgba(255,255,255,0.8)', width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
    
    info: { padding: 15 },
    price: { fontSize: 20, fontWeight: 'bold', marginBottom: 4 },
    title: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
    locationContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    location: { fontSize: 13, marginLeft: 4 },
    
    features: { flexDirection: 'row', alignItems: 'center' },
    featureItem: { flexDirection: 'row', alignItems: 'center', marginRight: 15 },
    featureText: { fontSize: 13, marginLeft: 6, fontWeight: '500' },

    // GRID VIEW STYLES
    gridCard: { width: (width / 2) - 15, marginHorizontal: 5, borderRadius: 16, marginBottom: 15, overflow: 'hidden', borderWidth: 1 },
    gridImageContainer: { width: '100%', height: 140, position: 'relative' },
    gridHeartButton: { position: 'absolute', top: 10, right: 10, backgroundColor: 'rgba(255,255,255,0.8)', width: 28, height: 28, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
    gridInfo: { padding: 12 },
    gridPrice: { fontSize: 16, fontWeight: 'bold', marginBottom: 4 },
    gridTitle: { fontSize: 14, fontWeight: '700', marginBottom: 4 },
    gridLocationContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
    gridLocation: { fontSize: 11, marginLeft: 4, flex: 1 },
    gridFeatures: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    gridFeatureItem: { flexDirection: 'row', alignItems: 'center' },
    gridFeatureText: { fontSize: 11, marginLeft: 4, fontWeight: '500' },
    
    // Modal Styles
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
    modalContent: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '60%' },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
    modalTitle: { fontSize: 20, fontWeight: 'bold' },
    optionItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 15, paddingHorizontal: 10, borderRadius: 12 },
    optionText: { fontSize: 16 }
});
