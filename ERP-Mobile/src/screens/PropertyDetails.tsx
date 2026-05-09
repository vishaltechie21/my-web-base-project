import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, ImageBackground, TouchableOpacity, SafeAreaView, StatusBar, Platform, Share, Dimensions, FlatList, Alert, Linking } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { PropertyService, PropertyData } from '../services/propertyService';
import { vibrate } from '../utils/haptics';
import { useAuth } from '../hooks/useAuth';
import { ChatService } from '../services/chatService';

const { width } = Dimensions.get('window');

export default function PropertyDetailsScreen({ route, navigation }: any) {
    const { user } = useAuth();
    const property: PropertyData = route.params?.property || {};
    const [isSaved, setIsSaved] = useState(false);
    const [currentImageIndex, setCurrentImageIndex] = useState(0);

    useEffect(() => {
        if (property.id) {
            PropertyService.isPropertySavedLocal(property.id).then(setIsSaved);
            PropertyService.incrementView(property.id);
        }
        
        // Safety check: Don't show sold/inactive properties to non-owners
        const isOwner = user?.id === property.user_id;
        const isInactive = property.status && !['available', 'active'].includes(property.status.toLowerCase());
        
        if (isInactive && !isOwner) {
            Alert.alert(
                'Property Unavailable',
                'This property is no longer active or has been sold.',
                [{ text: 'Go Back', onPress: () => navigation.goBack() }]
            );
        }
    }, [property.id, property.status, property.user_id, user?.id, navigation]);

    const handleShare = async () => {
        try {
            await Share.share({
                message: `Check out this amazing property: ${property.title} for ₹${property.price?.toLocaleString()} located at ${property.location}\n\nVia Maxpine`,
            });
        } catch (error) {
            console.error('Error sharing', error);
        }
    };

    const toggleSaved = async () => {
        if (!property.id) return;
        const newSavedState = !isSaved;
        setIsSaved(newSavedState);
        
        if (newSavedState) {
            await PropertyService.savePropertyLocal(property);
        } else {
            await PropertyService.removeSavedPropertyLocal(property.id);
        }
    };

    const handleScroll = (event: any) => {
        const slideSize = event.nativeEvent.layoutMeasurement.width;
        const index = event.nativeEvent.contentOffset.x / slideSize;
        const roundIndex = Math.round(index);
        
        if (currentImageIndex !== roundIndex) {
            setCurrentImageIndex(roundIndex);
        }
    };

    const imagesToDisplay = property.images && property.images.length > 0 
        ? property.images.map(uri => ({ uri })) 
        : [require('@/assets/images/banner.png')];

    const renderImageDot = (index: number) => (
        <View 
            key={index}
            style={[
                styles.dot, 
                currentImageIndex === index ? styles.activeDot : {}
            ]} 
        />
    );

    const isOwner = user?.id === property.user_id;

    const handleContactAgent = () => {
        if (!user) {
            Alert.alert('Sign In Required', 'Please sign in or create an account to chat with the agent.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Sign Up', onPress: () => navigation.navigate('roleSelection') }
            ]);
            return;
        }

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

    const handleScheduleVisit = async () => {
        if (!user) {
            Alert.alert('Sign In Required', 'Please sign in or create an account to schedule a visit.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Sign Up', onPress: () => navigation.navigate('roleSelection') }
            ]);
            return;
        }

        if (!property.id || !property.user_id) {
            alert('Unable to schedule visit at this time.');
            return;
        }

        try {
            vibrate();
            // Create or get chat
            const chat = await ChatService.createOrGetChat(property.id, user.id, property.user_id);
            
            // Send automated schedule message
            const scheduleMsg = `Hello, I'm interested in scheduling a visit for "${property.title}". Please let me know when it's available for a tour.`;
            await ChatService.sendMessage(chat.id, user.id, scheduleMsg);
            
            // Navigate to chat
            navigation.navigate('chatDetail', {
                chatId: chat.id,
                name: 'Property Agent',
                avatar: 'https://i.pravatar.cc/150',
                propertyId: property.id
            });
            
            alert('Schedule request sent to the agent!');
        } catch (error) {
            console.error('Error scheduling visit:', error);
            alert('Failed to send schedule request.');
        }
    };

    const handleCall = () => {
        const phone = property.contact_number;
        if (phone) {
            Linking.openURL(`tel:${phone}`);
        } else {
            Alert.alert('Contact Missing', 'No contact number available for this property.');
        }
    };

    const handleSeeInquiries = () => {
        if (!user) {
            Alert.alert('Sign In Required', 'Please sign in to handle inquiries.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Sign Up', onPress: () => navigation.navigate('roleSelection') }
            ]);
            return;
        }
        navigation.navigate('inquiries', { propertyId: property.id });
    };

    const handleOpenMaps = () => {
        const address = property.location;
        if (!address) return;
        
        const url = Platform.select({
            ios: `maps:0,0?q=${address}`,
            android: `geo:0,0?q=${address}`,
        });

        if (url) {
            Linking.canOpenURL(url).then(supported => {
                if (supported) {
                    Linking.openURL(url);
                } else {
                    // Fallback to Google Maps URL in browser
                    const browserUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`;
                    Linking.openURL(browserUrl);
                }
            });
        }
    };

    return (
        <View style={styles.container}>
            <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
            
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                {/* Image Header with Carousel */}
                <View style={styles.headerImageContainer}>
                    <FlatList
                        data={imagesToDisplay}
                        horizontal
                        pagingEnabled
                        showsHorizontalScrollIndicator={false}
                        onScroll={handleScroll}
                        scrollEventThrottle={16}
                        keyExtractor={(_, index) => index.toString()}
                        renderItem={({ item }) => (
                            <ImageBackground 
                                source={item.uri ? { uri: item.uri } : item} 
                                style={styles.headerImage}
                            >
                                <SafeAreaView style={styles.headerSafeArea}>
                                    <View style={styles.headerTop}>
                                        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconButton}>
                                            <Ionicons name="arrow-back" size={24} color="white" />
                                        </TouchableOpacity>
                                        <View style={styles.headerRightControls}>
                                            <TouchableOpacity onPress={handleShare} style={[styles.iconButton, { marginRight: 10 }]}>
                                                <Ionicons name="share-social" size={20} color="white" />
                                            </TouchableOpacity>
                                            <TouchableOpacity onPress={toggleSaved} style={styles.iconButton}>
                                                <Ionicons name={isSaved ? "heart" : "heart-outline"} size={20} color={isSaved ? "#FF4B4B" : "white"} />
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                </SafeAreaView>
                            </ImageBackground>
                        )}
                    />
                    {imagesToDisplay.length > 1 && (
                        <View style={styles.imageDotsContainer}>
                            {imagesToDisplay.map((_, i) => renderImageDot(i))}
                        </View>
                    )}
                </View>

                {/* Details Section */}
                <View style={styles.detailsContainer}>
                    <View style={styles.priceRow}>
                        <Text style={styles.price}>₹{property.price?.toLocaleString() || '1,250,000'}{property.listing_type === 'Rent' || property.listing_type === 'Lease' ? '/mo' : ''}</Text>
                        {(property.listing_type === 'Rent' || property.listing_type === 'Lease') && (
                            <View style={[styles.badgeContainer, { backgroundColor: property.listing_type === 'Rent' ? '#3182CE' : '#805AD5' }]}>
                                <Text style={styles.badgeText}>FOR {property.listing_type.toUpperCase()}</Text>
                            </View>
                        )}
                    </View>
                    <Text style={styles.title}>{property.title || 'Modern Minimalist Villa'}</Text>
                    
                    <View style={styles.locationContainer}>
                        <Ionicons name="location" size={16} color="#666" style={{ marginTop: 2 }} />
                        <Text style={styles.locationText}>{property.location || 'Location not specified'}</Text>
                    </View>

                    {property.contact_number ? (
                        <TouchableOpacity style={[styles.locationContainer, { marginBottom: 15 }]} onPress={handleCall}>
                            <Ionicons name="call" size={16} color="#20B2AA" style={{ marginTop: 2 }} />
                            <Text style={[styles.locationText, { color: '#20B2AA', fontWeight: '600' }]}>{property.contact_number}</Text>
                        </TouchableOpacity>
                    ) : null}

                    {/* Quick Stats */}
                    <View style={styles.statsCard}>
                        {property.bedrooms !== undefined && property.bedrooms > 0 && (
                            <>
                                <View style={styles.statItem}>
                                    <Ionicons name="bed" size={24} color="#20B2AA" />
                                    <Text style={styles.statValue}>{property.bedrooms}</Text>
                                    <Text style={styles.statLabel}>BEDS</Text>
                                </View>
                                {(property.bathrooms! > 0 || property.size_sqft! > 0) && <View style={styles.statDivider} />}
                            </>
                        )}
                        
                        {property.bathrooms !== undefined && property.bathrooms > 0 && (
                            <>
                                <View style={styles.statItem}>
                                    <MaterialCommunityIcons name="shower" size={24} color="#20B2AA" />
                                    <Text style={styles.statValue}>{property.bathrooms}</Text>
                                    <Text style={styles.statLabel}>BATHS</Text>
                                </View>
                                {property.size_sqft! > 0 && <View style={styles.statDivider} />}
                            </>
                        )}
                        
                        {property.size_sqft !== undefined && property.size_sqft > 0 && (
                            <View style={styles.statItem}>
                                <MaterialCommunityIcons name="ruler-square" size={24} color="#20B2AA" />
                                <Text style={styles.statValue}>{property.size_sqft.toLocaleString()}</Text>
                                <Text style={styles.statLabel}>SQ FT</Text>
                            </View>
                        )}
                        
                        {(!property.bedrooms && !property.bathrooms && !property.size_sqft) && (
                            <View style={styles.statItem}>
                                <Ionicons name="business" size={24} color="#20B2AA" />
                                <Text style={styles.statValue}>{property.listing_type || 'N/A'}</Text>
                                <Text style={styles.statLabel}>TYPE</Text>
                            </View>
                        )}
                    </View>

                    {/* Description */}
                    <Text style={styles.sectionTitle}>Description</Text>
                    <Text style={styles.descriptionText}>
                        {property.description || "Experience the pinnacle of modern luxury in this stunning minimalist villa. Featuring open-concept living spaces, floor-to-ceiling glass walls, and premium finishes throughout. The chef's kitchen flows seamlessly into the private backyard oasis."}
                    </Text>
                    <TouchableOpacity>
                        <Text style={styles.readMoreText}>Read More</Text>
                    </TouchableOpacity>

                    {/* Amenities */}
                    {property.amenities && property.amenities.length > 0 && (
                        <>
                            <Text style={styles.sectionTitle}>Amenities</Text>
                            <View style={styles.amenitiesGrid}>
                                {property.amenities.map((amenity, index) => (
                                    <View key={index} style={styles.amenityRow}>
                                        <View style={styles.amenityIconContainer}>
                                            <Ionicons name="checkmark-circle-outline" size={18} color="#20B2AA" />
                                        </View>
                                        <Text style={styles.amenityText}>{amenity}</Text>
                                    </View>
                                ))}
                            </View>
                        </>
                    )}

                    {/* Location Match */}
                    <Text style={styles.sectionTitle}>Location</Text>
                    <TouchableOpacity style={[styles.mapPlaceholder, { backgroundColor: '#EAE5DF', justifyContent: 'center', alignItems: 'center' }]} onPress={handleOpenMaps} activeOpacity={0.9}>
                        <Ionicons name="map" size={80} color="#D1CCC5" style={{ position: 'absolute' }} />
                        <View style={styles.mapMarker}>
                            <View style={styles.mapMarkerInner} />
                        </View>
                        <View style={styles.viewInMapsBtn}>
                            <Ionicons name="map-outline" size={16} color="#333" style={{ marginRight: 6 }} />
                            <Text style={styles.viewInMapsText}>View in Maps</Text>
                        </View>
                    </TouchableOpacity>
                    <View style={{ height: 100 }} />
                </View>
            </ScrollView>

            {/* Bottom Actions */}
            <View style={styles.bottomBar}>
                {isOwner ? (
                    <TouchableOpacity style={styles.fullWidthBtn} onPress={handleSeeInquiries}>
                        <Text style={styles.contactBtnText}>See Inquiries</Text>
                    </TouchableOpacity>
                ) : (
                    <>
                        <TouchableOpacity style={styles.scheduleBtn} onPress={handleScheduleVisit}>
                            <Text style={styles.scheduleBtnText}>Schedule Visit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.contactBtn} onPress={handleContactAgent}>
                            <Text style={styles.contactBtnText}>Contact Agent</Text>
                        </TouchableOpacity>
                    </>
                )}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#FAFAFC' },
    scrollContent: { paddingBottom: 0 },
    headerImageContainer: { height: 300, width: '100%' },
    headerImage: { width: width, height: 300, resizeMode: 'cover', justifyContent: 'space-between' },
    headerSafeArea: { flex: 1, justifyContent: 'flex-start' },
    headerTop: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight! + 10 : 20 },
    iconButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center' },
    headerRightControls: { flexDirection: 'row' },
    imageDotsContainer: { flexDirection: 'row', justifyContent: 'center', position: 'absolute', bottom: 35, left: 0, right: 0 },
    dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)', marginHorizontal: 4 },
    activeDot: { backgroundColor: 'white', width: 8, height: 8, borderRadius: 4 },
    detailsContainer: { padding: 20, backgroundColor: '#FAFAFC', borderTopLeftRadius: 24, borderTopRightRadius: 24, marginTop: -20 },
    priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 5 },
    price: { fontSize: 28, fontWeight: 'bold', color: '#1A1D1E' },
    badgeContainer: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 8 },
    badgeText: { color: 'white', fontSize: 12, fontWeight: 'bold' },
    title: { fontSize: 20, fontWeight: '700', color: '#1A1D1E', marginBottom: 10 },
    locationContainer: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 20 },
    locationText: { fontSize: 14, color: '#666', marginLeft: 5, flex: 1, lineHeight: 20 },
    statsCard: { flexDirection: 'row', backgroundColor: 'white', borderRadius: 16, padding: 20, justifyContent: 'space-between', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 10, elevation: 2, marginBottom: 25 },
    statItem: { alignItems: 'center', flex: 1 },
    statValue: { fontSize: 16, fontWeight: 'bold', color: '#1A1D1E', marginTop: 8, marginBottom: 2 },
    statLabel: { fontSize: 11, color: '#999', letterSpacing: 0.5 },
    statDivider: { width: 1, height: 40, backgroundColor: '#F0F0F0' },
    sectionTitle: { fontSize: 18, fontWeight: 'bold', color: '#1A1D1E', marginBottom: 15, marginTop: 5 },
    descriptionText: { fontSize: 15, color: '#555', lineHeight: 24 },
    readMoreText: { color: '#20B2AA', fontWeight: 'bold', marginTop: 5, fontSize: 14 },
    amenitiesGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 20 },
    amenityRow: { flexDirection: 'row', alignItems: 'center', width: '48%', marginBottom: 15 },
    amenityIconContainer: { width: 40, height: 40, borderRadius: 8, backgroundColor: '#EDF1FA', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
    amenityText: { fontSize: 14, color: '#333' },
    mapPlaceholder: { width: '100%', height: 180, borderRadius: 12, overflow: 'hidden' },
    mapImage: { width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center' },
    mapMarker: { width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(45,91,208,0.2)', justifyContent: 'center', alignItems: 'center' },
    mapMarkerInner: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#20B2AA' },
    viewInMapsBtn: { position: 'absolute', bottom: 15, left: 15, backgroundColor: 'white', paddingHorizontal: 15, paddingVertical: 8, borderRadius: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 2 },
    viewInMapsText: { fontSize: 12, fontWeight: '600', color: '#333' },
    bottomBar: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: 'white', flexDirection: 'row', padding: 15, paddingBottom: Platform.OS === 'ios' ? 30 : 15, borderTopWidth: 1, borderTopColor: '#EEE', shadowColor: '#000', shadowOffset: { width: 0, height: -3 }, shadowOpacity: 0.05, shadowRadius: 5, elevation: 10 },
    scheduleBtn: { flex: 1, height: 50, borderRadius: 8, borderWidth: 1, borderColor: '#20B2AA', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
    scheduleBtnText: { color: '#20B2AA', fontSize: 16, fontWeight: 'bold' },
    contactBtn: { flex: 1, height: 50, borderRadius: 8, backgroundColor: '#20B2AA', justifyContent: 'center', alignItems: 'center', marginLeft: 10 },
    contactBtnText: { color: 'white', fontSize: 16, fontWeight: 'bold' },
    fullWidthBtn: { flex: 1, height: 50, borderRadius: 8, backgroundColor: '#20B2AA', justifyContent: 'center', alignItems: 'center' }
});
