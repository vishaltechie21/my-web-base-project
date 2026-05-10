import React, { useState, useCallback } from 'react';
import { 
    View, Text, StyleSheet, SafeAreaView, TouchableOpacity, FlatList, 
    ActivityIndicator, Image, StatusBar, Platform 
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { PropertyService, PropertyData } from '../services/propertyService';
import { useTheme } from '../context/ThemeContext';

export default function SavedPropertiesScreen({ navigation }: any) {
    const { theme, colors } = useTheme();
    const [properties, setProperties] = useState<PropertyData[]>([]);
    const [loading, setLoading] = useState(true);

    useFocusEffect(
        useCallback(() => {
            loadSavedProperties();
        }, [])
    );

    const loadSavedProperties = async () => {
        try {
            setLoading(true);
            const savedData = await PropertyService.getSavedPropertiesLocal();
            
            // Fetch fresh list of available properties to ensure we don't show sold/inactive ones
            const availableProperties = await PropertyService.getProperties();
            const availableIds = new Set(availableProperties.map(p => p.id));
            
            // Filter saved properties to only include those that are still available
            const filtered = savedData.filter(p => !p.id || availableIds.has(p.id));
            
            // Update local storage if some properties were removed (optional but cleaner)
            if (filtered.length !== savedData.length) {
                // We don't want to auto-remove from storage yet in case it's a temp network issue,
                // but for display we use filtered.
            }

            setProperties(filtered.reverse());
        } catch (error) {
            console.error('Error syncing saved properties:', error);
            // Fallback to local data if network fails
            const localData = await PropertyService.getSavedPropertiesLocal();
            setProperties(localData.reverse());
        } finally {
            setLoading(false);
        }
    };

    const handleRemoveSaved = async (propertyId: string) => {
        await PropertyService.removeSavedPropertyLocal(propertyId);
        loadSavedProperties();
    };

    const handleContactAgent = (property: PropertyData) => {
        if (!property.id || !property.user_id) {
            alert('Seller information is missing for this property.');
            return;
        }

        navigation.navigate('chatDetail', {
            propertyId: property.id,
            sellerId: property.user_id,
            name: 'Property Agent',
            avatar: 'https://i.pravatar.cc/150'
        });
    };

    const renderItem = ({ item }: { item: PropertyData }) => (
        <TouchableOpacity 
            style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]} 
            activeOpacity={0.9} 
            onPress={() => navigation.navigate('propertyDetails', { property: item })}
        >
            <View style={styles.imageContainer}>
                {item.images && item.images.length > 0 ? (
                    <Image source={{ uri: item.images[0] }} style={styles.image} />
                ) : (
                    <View style={styles.placeholderImage}>
                        <Ionicons name="home-outline" size={40} color="#AAA" />
                    </View>
                )}
                <View style={[styles.featuredBadge, { backgroundColor: '#FF4B4B' }]}>
                    <Text style={styles.featuredText}>WISHLIST</Text>
                </View>
                <TouchableOpacity 
                    style={[styles.heartButton, { backgroundColor: colors.cardBackground }]}
                    onPress={() => item.id && handleRemoveSaved(item.id)}
                >
                    <Ionicons name="heart" size={20} color="#FF4B4B" />
                </TouchableOpacity>
            </View>
            
            <View style={styles.info}>
                <View style={styles.priceLocationRow}>
                    <Text style={[styles.price, { color: colors.primary }]}>₹{item.price?.toLocaleString() || '850,000'}</Text>
                    <View style={styles.locationContainer}>
                        <Ionicons name="location" size={14} color={colors.text + '80'} />
                        <Text style={[styles.location, { color: colors.text + '80' }]} numberOfLines={1}>{item.location || 'Beverly Hills, CA'}</Text>
                    </View>
                </View>
                
                <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>{item.title || 'The Grand Residence Luxury Villa'}</Text>
                
                <View style={styles.features}>
                    <View style={styles.featureItem}>
                        <Ionicons name="bed-outline" size={16} color={colors.text + '80'} />
                        <Text style={[styles.featureText, { color: colors.text }]}>{item.bedrooms || 4} BHK</Text>
                    </View>
                    <View style={styles.featureItem}>
                        <MaterialCommunityIcons name="shower" size={16} color={colors.text + '80'} />
                        <Text style={[styles.featureText, { color: colors.text }]}>{item.bathrooms || 3} Baths</Text>
                    </View>
                    <View style={styles.featureItem}>
                        <MaterialCommunityIcons name="ruler-square" size={16} color={colors.text + '80'} />
                        <Text style={[styles.featureText, { color: colors.text }]}>{item.size_sqft?.toLocaleString() || '3,200'} sqft</Text>
                    </View>
                </View>
                
                <TouchableOpacity style={styles.contactBtn} onPress={() => handleContactAgent(item)}>
                    <Ionicons name="chatbubble-ellipses" size={18} color="white" />
                    <Text style={styles.contactBtnText}>Contact Seller</Text>
                </TouchableOpacity>
            </View>
        </TouchableOpacity>
    );

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} backgroundColor={colors.background} />
            
            {/* Header */}
            <View style={[styles.header, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Saved Properties</Text>
                <View style={{ width: 44 }} />
            </View>

            {/* List Content */}
            {loading ? (
                <View style={styles.centerContent}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </View>
            ) : properties.length === 0 ? (
                <View style={styles.centerContent}>
                    <Ionicons name="heart-outline" size={64} color={colors.text + '80'} />
                    <Text style={[styles.emptyTitle, { color: colors.text }]}>Your Wishlist is Empty</Text>
                    <Text style={[styles.emptySubtitle, { color: colors.text + 'aa' }]}>Properties you save will appear here.</Text>
                </View>
            ) : (
                <FlatList
                    data={properties}
                    keyExtractor={(item, index) => item.id || index.toString()}
                    renderItem={renderItem}
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                />
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#FFFFFF', paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 15, height: 50, backgroundColor: 'white', borderBottomWidth: 1, borderBottomColor: '#EEE' },
    backBtn: { width: 44, height: 44, justifyContent: 'center', alignItems: 'flex-start' },
    headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1A1D1E' },
    
    centerContent: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
    emptyTitle: { marginTop: 16, fontSize: 18, color: '#333', fontWeight: 'bold' },
    emptySubtitle: { marginTop: 8, fontSize: 14, color: '#666', textAlign: 'center' },
    
    listContent: { padding: 15, paddingBottom: 30 },
    card: { backgroundColor: 'white', borderRadius: 16, marginBottom: 20, overflow: 'hidden', borderWidth: 1, borderColor: '#F0F0F0', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 5, elevation: 3 },
    imageContainer: { width: '100%', height: 200, position: 'relative' },
    image: { width: '100%', height: '100%', resizeMode: 'cover' },
    placeholderImage: { width: '100%', height: '100%', backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center' },
    featuredBadge: { position: 'absolute', bottom: 15, left: 15, backgroundColor: '#20B2AA', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12 },
    featuredText: { color: 'white', fontSize: 10, fontWeight: 'bold', letterSpacing: 0.5 },
    heartButton: { position: 'absolute', top: 15, right: 15, backgroundColor: 'white', width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },
    
    info: { padding: 15 },
    priceLocationRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
    price: { fontSize: 22, fontWeight: 'bold', color: '#1A1D1E' },
    locationContainer: { flexDirection: 'row', alignItems: 'center', maxWidth: '50%' },
    location: { fontSize: 12, color: '#666', marginLeft: 4 },
    title: { fontSize: 15, color: '#333', marginBottom: 15, fontWeight: '500' },
    
    features: { flexDirection: 'row', marginBottom: 15, alignItems: 'center' },
    featureItem: { flexDirection: 'row', alignItems: 'center', marginRight: 15 },
    featureText: { fontSize: 13, color: '#666', marginLeft: 6 },
    
    contactBtn: { backgroundColor: '#20B2AA', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 12, borderRadius: 8 },
    contactBtnText: { color: 'white', fontSize: 15, fontWeight: 'bold', marginLeft: 8 }
});
