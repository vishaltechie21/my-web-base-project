import React, { useEffect, useState } from 'react';
import { supabase } from '../config/supabase';
import {
    View,
    Text,
    StyleSheet,
    SafeAreaView,
    TouchableOpacity,
    FlatList,
    Image,
    ActivityIndicator,
    Alert,
    StatusBar,
    Dimensions,
    ScrollView,
    Modal,
    TextInput,
    ScrollView as RNScrollView,
    Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons, MaterialCommunityIcons, Feather } from '@expo/vector-icons';
import { PropertyService, PropertyData } from '../services/propertyService';
import { vibrate } from '../utils/haptics';
import { useTheme } from '../context/ThemeContext';

const { height } = Dimensions.get('window');
const PRIMARY_BLUE = '#20B1A9'; 

export default function MyListingsScreen({ navigation }: any) {
    const { colors, theme } = useTheme();
    const [activeTab, setActiveTab] = useState('All');
    const [properties, setProperties] = useState<PropertyData[]>([]);
    const [loading, setLoading] = useState(true);
    const [soldModalVisible, setSoldModalVisible] = useState(false);
    const [selectedProperty, setSelectedProperty] = useState<PropertyData | null>(null);
    const [soldPrice, setSoldPrice] = useState('');
    const [soldToName, setSoldToName] = useState('');
    const [soldToPhone, setSoldToPhone] = useState('');
    const [saleNotes, setSaleNotes] = useState('');
    const [transactionModalVisible, setTransactionModalVisible] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [showConfetti, setShowConfetti] = useState(false);
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});
    const insets = useSafeAreaInsets();
    const confettiAnim = React.useRef(new Animated.Value(0)).current;

    const startConfetti = () => {
        setShowConfetti(true);
        confettiAnim.setValue(0);
        Animated.timing(confettiAnim, {
            toValue: 1,
            duration: 3000,
            useNativeDriver: true,
        }).start(() => setShowConfetti(false));
    };

    useEffect(() => {
        loadProperties();
    }, []);

    const loadProperties = async () => {
        try {
            setLoading(true);
            const data = await PropertyService.getMyProperties();
            setProperties(data);
        } catch (error: any) {
            Alert.alert('Error', error.message || 'Failed to load properties');
        } finally {
            setLoading(false);
        }
    };

    const handleEdit = (property: PropertyData) => {
        vibrate();
        navigation.navigate('addProperty', { editProperty: property });
    };

    const handleMarkSold = (property: PropertyData) => {
        vibrate();
        setSelectedProperty(property);
        setSoldPrice(property.price?.toString() || '');
        setSoldToName('');
        setSoldToPhone('');
        setSaleNotes('');
        setSoldModalVisible(true);
    };

    const validateSoldForm = () => {
        const errors: Record<string, string> = {};
        if (!soldPrice || isNaN(Number(soldPrice))) {
            errors.soldPrice = 'Please enter a valid sale price';
        }
        if (!soldToName.trim()) {
            errors.soldToName = 'Buyer name is required';
        }
        if (!soldToPhone.trim()) {
            errors.soldToPhone = 'Buyer phone number is required';
        } else if (soldToPhone.length !== 10) {
            errors.soldToPhone = 'Please enter a valid 10-digit number';
        }
        
        setFormErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const confirmSold = async () => {
        if (!selectedProperty?.id) return;
        if (!validateSoldForm()) {
            vibrate();
            return;
        }
        try {
            setLoading(true);
            await PropertyService.updateProperty(selectedProperty.id, { 
                status: 'sold',
                sold_price: Number(soldPrice),
                sold_date: new Date().toISOString(),
                sold_to_name: soldToName,
                sold_to_phone: soldToPhone,
                sale_notes: saleNotes
            });
            setSoldModalVisible(false);
            await loadProperties();
            startConfetti();

            // Rule 3 Alert: Check if they hit the 3-sold limit
            const userId = await PropertyService.getUserId();
            const { count: soldCount } = await supabase
                .from('properties')
                .select('id', { count: 'exact', head: true })
                .eq('user_id', userId)
                .eq('status', 'sold');

            if ((soldCount || 0) >= 3) {
                const sub = await PropertyService.getActiveSubscription(userId);
                if (!sub || sub.plan.price === 0) {
                    setTimeout(() => {
                        Alert.alert(
                            'Business Expansion! 🚀',
                            'Congratulations on your 3rd sale! You have reached the limit for free listings. To list more properties, please upgrade to a professional plan.',
                            [
                                { text: 'View Plans', onPress: () => navigation.navigate('subscriptionPlans') }, 
                                { text: 'Got it', style: 'cancel' }
                            ]
                        );
                    }, 3500); // Show after confetti
                }
            }
        } catch (error: any) {
            Alert.alert('Error', error.message || 'Failed to update property');
        } finally {
            setLoading(false);
        }
    };

    const handleViewTransaction = (property: PropertyData) => {
        vibrate();
        setSelectedProperty(property);
        setTransactionModalVisible(true);
    };

    const handleDelete = async (id: string) => {
        vibrate();
        Alert.alert(
            'Delete Property',
            'Are you sure you want to delete this property? This action cannot be undone.',
            [
                { text: 'Cancel', style: 'cancel' },
                { 
                    text: 'Delete', 
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            setLoading(true);
                            await PropertyService.deleteProperty(id);
                            await loadProperties();
                        } catch (error: any) {
                            Alert.alert('Error', error.message || 'Failed to delete property');
                        } finally {
                            setLoading(false);
                        }
                    }
                }
            ]
        );
    };

    const getStatusText = (status: string | undefined) => {
        if (!status) return 'ACTIVE';
        return status.toUpperCase();
    };

    const getStatusColor = (status: string | undefined) => {
        if (status?.toLowerCase() === 'pending') return '#F59E0B';
        if (status?.toLowerCase() === 'sold') return '#374151';
        return '#10B981'; // active
    };

    const getStatusBG = (status: string | undefined) => {
        if (status?.toLowerCase() === 'pending') return '#FEF3C7';
        if (status?.toLowerCase() === 'sold') return '#F3F4F6';
        return '#D1FAE5'; // active
    };

    const renderItem = ({ item }: { item: PropertyData }) => {
        const isSold = item.status?.toLowerCase() === 'sold';

        return (
            <View style={[styles.card, isSold && styles.soldCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                {/* Image Section */}
                <View style={styles.imageContainer}>
                    {item.images && item.images.length > 0 ? (
                        <Image 
                            source={{ uri: item.images[0] }} 
                            style={[styles.cardImage, isSold && styles.grayscaleImage]} 
                        />
                    ) : (
                        <View style={styles.placeholderImage}>
                            <Ionicons name="home-outline" size={40} color="#AAA" />
                        </View>
                    )}
                    <View style={[styles.statusBadge, { backgroundColor: getStatusBG(item.status) }]}>
                        <Text style={[styles.statusText, { color: getStatusColor(item.status) }]}>
                            {getStatusText(item.status)}
                        </Text>
                    </View>
                </View>

                {/* Info Section */}
                <View style={[styles.cardContent, { backgroundColor: colors.cardBackground }]}>
                    <View style={styles.titleRow}>
                        <Text style={[styles.propertyTitle, { color: colors.text }]} numberOfLines={1}>
                            {item.title || `${item.listing_type} - ${item.property_category}`}
                        </Text>
                        <Text style={styles.propertyPrice}>
                            ₹{Number(item.price).toLocaleString()}
                        </Text>
                    </View>

                    <View style={styles.locationRow}>
                        <Ionicons name="location-sharp" size={14} color={colors.text + '80'} />
                        <Text style={[styles.locationText, { color: colors.text + '80' }]} numberOfLines={1}>{item.location}</Text>
                    </View>

                    <View style={[styles.specsRow, { borderTopColor: colors.border }]}>
                        <View style={styles.specItem}>
                            <Ionicons name="bed-outline" size={16} color={colors.text} />
                            <Text style={[styles.specText, { color: colors.text + '80' }]}>{item.bedrooms || 0} Beds</Text>
                        </View>
                        <View style={styles.specItem}>
                            <MaterialCommunityIcons name="bathtub-outline" size={16} color={colors.text} />
                            <Text style={[styles.specText, { color: colors.text + '80' }]}>{item.bathrooms || 0} Baths</Text>
                        </View>
                        <View style={styles.specItem}>
                            <MaterialCommunityIcons name="vector-square" size={16} color={colors.text} />
                            <Text style={[styles.specText, { color: colors.text + '80' }]}>{item.size_sqft || 0} sqft</Text>
                        </View>
                    </View>

                    {/* Actions */}
                    {isSold ? (
                        <TouchableOpacity 
                            style={[styles.viewTransactionBtn, { backgroundColor: colors.background, borderColor: colors.border }]}
                            onPress={() => handleViewTransaction(item)}
                        >
                            <Text style={[styles.viewTransactionText, { color: colors.text + '80' }]}>View Transaction</Text>
                        </TouchableOpacity>
                    ) : (
                        <View style={styles.cardActions}>
                            <TouchableOpacity 
                                style={[styles.actionButton, { backgroundColor: colors.border + '30' }]}
                                onPress={() => handleEdit(item)}
                            >
                                <Feather name="edit-2" size={16} color={colors.text} />
                                <Text style={[styles.actionButtonText, { color: colors.text }]}>Edit</Text>
                            </TouchableOpacity>
                            <TouchableOpacity 
                                style={[styles.actionButton, { backgroundColor: colors.border + '30' }]}
                                onPress={() => handleMarkSold(item)}
                            >
                                <Ionicons name="checkmark-circle-outline" size={18} color={colors.text} />
                                <Text style={[styles.actionButtonText, { color: colors.text }]}>Sold</Text>
                            </TouchableOpacity>
                            <TouchableOpacity 
                                style={[styles.deleteButton, { backgroundColor: colors.border + '30' }]}
                                onPress={() => handleDelete(item.id!)}
                            >
                                <Feather name="trash-2" size={18} color={colors.text + '80'} />
                            </TouchableOpacity>
                        </View>
                    )}
                </View>
            </View>
        );
    };

    const counts = {
        all: properties.length,
        active: properties.filter(p => !p.status || p.status === 'available' || p.status === 'active').length,
        inactive: properties.filter(p => p.status === 'inactive').length,
        pending: properties.filter(p => p.status === 'pending').length,
        sold: properties.filter(p => p.status === 'sold').length,
    };

    const filteredProperties = properties.filter(p => {
        const matchesTab = 
            activeTab === 'Active' ? (!p.status || p.status === 'available' || p.status === 'active') :
            activeTab === 'Pending' ? p.status === 'pending' :
            activeTab === 'Sold' ? p.status === 'sold' :
            activeTab === 'Inactive' ? p.status === 'inactive' : true;
        
        const q = searchQuery.toLowerCase();
        const matchesSearch = 
            (p.title || '').toLowerCase().includes(q) || 
            (p.sold_to_name || '').toLowerCase().includes(q) ||
            (p.location || '').toLowerCase().includes(q);

        return matchesTab && matchesSearch;
    });

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} />
            
            {/* Header */}
            <View style={[styles.header, { backgroundColor: colors.cardBackground, paddingTop: insets.top + 10 }]}>
                <View style={styles.headerLeft}>
                    <View style={[styles.headerIconContainer, { backgroundColor: colors.border + '30' }]}>
                        <MaterialCommunityIcons name="office-building" size={20} color={PRIMARY_BLUE} />
                    </View>
                    <Text style={[styles.headerTitle, { color: colors.text }]}>My Listings</Text>
                </View>
                <View style={styles.headerRight}>
                    <TouchableOpacity 
                        style={styles.headerIconButton}
                        onPress={() => { vibrate(); }}
                    >
                        <Ionicons name="search" size={24} color={colors.text} />
                    </TouchableOpacity>
                    <TouchableOpacity 
                        style={styles.headerAddButton}
                        onPress={() => {
                            vibrate();
                            navigation.navigate('addProperty');
                        }}
                    >
                        <Ionicons name="add" size={24} color="#FFF" />
                    </TouchableOpacity>
                </View>
            </View>

            {/* Search Bar */}
            <View style={[styles.searchContainer, { backgroundColor: colors.cardBackground }]}>
                <View style={[styles.searchWrapper, { backgroundColor: colors.background, borderColor: colors.border }]}>
                    <Ionicons name="search" size={20} color={colors.text + '50'} />
                    <TextInput
                        style={[styles.searchInput, { color: colors.text }]}
                        placeholder="Search by title or buyer..."
                        placeholderTextColor={colors.text + '50'}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                    />
                    {searchQuery !== '' && (
                        <TouchableOpacity onPress={() => setSearchQuery('')}>
                            <Ionicons name="close-circle" size={18} color={colors.text + '50'} />
                        </TouchableOpacity>
                    )}
                </View>
            </View>


           

            {/* Tabs */}
            <View style={{ height: 50, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                <ScrollView 
                    horizontal 
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.tabsScrollContent}
                >
                    {[
                        { key: 'All', label: 'All', count: counts.all },
                        { key: 'Active', label: 'Active', count: counts.active },
                        { key: 'Inactive', label: 'Inactive', count: counts.inactive },
                        { key: 'Pending', label: 'Pending', count: counts.pending },
                        { key: 'Sold', label: 'Sold', count: counts.sold }
                    ].map((tab) => (
                        <TouchableOpacity 
                            key={tab.key} 
                            style={[
                                styles.tabBtn, 
                                activeTab === tab.key && styles.activeTabBtn,
                                { borderBottomColor: activeTab === tab.key ? PRIMARY_BLUE : 'transparent' }
                            ]}
                            onPress={() => {
                                vibrate();
                                setActiveTab(tab.key);
                            }}
                        >
                            <Text style={[
                                styles.tabLabel, 
                                { color: activeTab === tab.key ? PRIMARY_BLUE : colors.text + '80' }
                            ]}>
                                {tab.label} ({tab.count})
                            </Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            </View>


            

            {/* Content */}
            <View style={styles.content}>
                {loading ? (
                    <View style={styles.centerContent}>
                        <ActivityIndicator size="large" color={PRIMARY_BLUE} />
                    </View>
                ) : filteredProperties.length === 0 ? (
                    <View style={styles.centerContent}>
                        <Ionicons name="home-outline" size={60} color="#CCC" />
                        <Text style={styles.emptyText}>No properties found.</Text>
                    </View>
                ) : (
                    <FlatList
                        data={filteredProperties}
                        keyExtractor={(item) => item.id || Math.random().toString()}
                        renderItem={renderItem}
                        contentContainerStyle={styles.listPadding}
                        showsVerticalScrollIndicator={false}
                    />
                )}
            </View>

            {/* Floating Action Button */}
            <TouchableOpacity 
                style={styles.fab}
                onPress={() => { vibrate(); navigation.navigate('addProperty'); }}
            >
                <Ionicons name="add" size={32} color="#FFF" />
            </TouchableOpacity>

            {/* Bottom Tab Navigation */}
            <View style={[styles.bottomNav, { backgroundColor: colors.cardBackground, borderTopColor: colors.border }]}>
                <TouchableOpacity style={styles.bottomNavTab} onPress={() => { vibrate(); navigation.navigate('home'); }}>
                    <Ionicons name="home-outline" size={24} color={colors.text + '80'} />
                    <Text style={[styles.bottomNavLabel, { color: colors.text + '80' }]}>HOME</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.bottomNavTab} onPress={() => vibrate()}>
                    <Ionicons name="search-outline" size={24} color={colors.text + '80'} />
                    <Text style={[styles.bottomNavLabel, { color: colors.text + '80' }]}>SEARCH</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.bottomNavTab} onPress={() => vibrate()}>
                    <Ionicons name="heart-outline" size={24} color={colors.text + '80'} />
                    <Text style={[styles.bottomNavLabel, { color: colors.text + '80' }]}>SAVED</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.bottomNavTab} onPress={() => vibrate()}>
                    <Ionicons name="chatbubble-outline" size={24} color={colors.text + '80'} />
                    <Text style={[styles.bottomNavLabel, { color: colors.text + '80' }]}>INQUIRIES</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.bottomNavTab} onPress={() => { vibrate(); navigation.navigate('profile'); }}>
                    <Ionicons name="person-outline" size={24} color={colors.text + '80'} />
                    <Text style={[styles.bottomNavLabel, { color: colors.text + '80' }]}>PROFILE</Text>
                </TouchableOpacity>
            </View>

            {/* Sold Modal */}
            <Modal
                animationType="slide"
                transparent={true}
                visible={soldModalVisible}
                onRequestClose={() => setSoldModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: colors.text }]}>Mark as Sold</Text>
                            <TouchableOpacity onPress={() => setSoldModalVisible(false)}>
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>
                        
                        <RNScrollView style={styles.modalBody}>
                            <View style={styles.labelRow}>
                                <Text style={[styles.modalLabel, { color: colors.text }]}>Sale Price (₹)</Text>
                                <Text style={styles.charCount}>{soldPrice.length}/15</Text>
                            </View>
                            <TextInput
                                style={[styles.modalInput, { backgroundColor: colors.background, color: colors.text, borderColor: formErrors.soldPrice ? colors.error : colors.border }]}
                                value={soldPrice}
                                onChangeText={(val) => {
                                    setSoldPrice(val);
                                    if (formErrors.soldPrice) setFormErrors(prev => ({ ...prev, soldPrice: '' }));
                                }}
                                keyboardType="numeric"
                                placeholder="Enter actual sale price"
                                placeholderTextColor={colors.text + '50'}
                                maxLength={15}
                            />
                            {!!formErrors.soldPrice && <Text style={styles.errorText}>{formErrors.soldPrice}</Text>}
                            
                            <View style={styles.labelRow}>
                                <Text style={[styles.modalLabel, { color: colors.text }]}>Buyer Name</Text>
                                <Text style={styles.charCount}>{soldToName.length}/50</Text>
                            </View>
                            <TextInput
                                style={[styles.modalInput, { backgroundColor: colors.background, color: colors.text, borderColor: formErrors.soldToName ? colors.error : colors.border }]}
                                value={soldToName}
                                onChangeText={(val) => {
                                    setSoldToName(val);
                                    if (formErrors.soldToName) setFormErrors(prev => ({ ...prev, soldToName: '' }));
                                }}
                                placeholder="Who bought it?"
                                placeholderTextColor={colors.text + '50'}
                                maxLength={50}
                            />
                            {!!formErrors.soldToName && <Text style={styles.errorText}>{formErrors.soldToName}</Text>}

                            <View style={styles.labelRow}>
                                <Text style={[styles.modalLabel, { color: colors.text }]}>Buyer Phone</Text>
                                <Text style={styles.charCount}>{soldToPhone.length}/10</Text>
                            </View>
                            <TextInput
                                style={[styles.modalInput, { backgroundColor: colors.background, color: colors.text, borderColor: formErrors.soldToPhone ? colors.error : colors.border }]}
                                value={soldToPhone}
                                onChangeText={(val) => {
                                    setSoldToPhone(val.replace(/[^0-9]/g, ''));
                                    if (formErrors.soldToPhone) setFormErrors(prev => ({ ...prev, soldToPhone: '' }));
                                }}
                                keyboardType="phone-pad"
                                placeholder="Buyer's contact number"
                                placeholderTextColor={colors.text + '50'}
                                maxLength={10}
                            />
                            {!!formErrors.soldToPhone && <Text style={styles.errorText}>{formErrors.soldToPhone}</Text>}

                            <View style={styles.labelRow}>
                                <Text style={[styles.modalLabel, { color: colors.text }]}>Sale Notes</Text>
                                <Text style={styles.charCount}>{saleNotes.length}/500</Text>
                            </View>
                            <TextInput
                                style={[styles.modalInput, { backgroundColor: colors.background, color: colors.text, borderColor: colors.border, height: 80 }]}
                                value={saleNotes}
                                onChangeText={setSaleNotes}
                                multiline
                                placeholder="Any additional notes about the deal"
                                placeholderTextColor={colors.text + '50'}
                                maxLength={500}
                                textAlignVertical="top"
                            />
                        </RNScrollView>
                        <TouchableOpacity style={styles.confirmBtn} onPress={confirmSold}>
                            <Text style={styles.confirmBtnText}>Confirm Sale</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Transaction Details Modal */}
            <Modal
                animationType="fade"
                transparent={true}
                visible={transactionModalVisible}
                onRequestClose={() => setTransactionModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: colors.text }]}>Transaction Details</Text>
                            <TouchableOpacity onPress={() => setTransactionModalVisible(false)}>
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>
                        <View style={styles.modalBody}>
                            <View style={styles.detailRow}>
                                <Text style={[styles.detailLabel, { color: colors.text + '80' }]}>Sold On:</Text>
                                <Text style={[styles.detailValue, { color: colors.text }]}>
                                    {selectedProperty?.sold_date ? new Date(selectedProperty.sold_date).toLocaleDateString() : 'N/A'}
                                </Text>
                            </View>
                            <View style={styles.detailRow}>
                                <Text style={[styles.detailLabel, { color: colors.text + '80' }]}>Sale Price:</Text>
                                <Text style={[styles.detailValue, { color: PRIMARY_BLUE }]}>
                                    ₹{selectedProperty?.sold_price?.toLocaleString() || 'N/A'}
                                </Text>
                            </View>
                            <View style={styles.detailRow}>
                                <Text style={[styles.detailLabel, { color: colors.text + '80' }]}>Buyer:</Text>
                                <Text style={[styles.detailValue, { color: colors.text }]}>
                                    {selectedProperty?.sold_to_name || 'Anonymous'}
                                </Text>
                            </View>
                            {selectedProperty?.sold_to_phone && (
                                <View style={styles.detailRow}>
                                    <Text style={[styles.detailLabel, { color: colors.text + '80' }]}>Contact:</Text>
                                    <Text style={[styles.detailValue, { color: colors.text }]}>{selectedProperty.sold_to_phone}</Text>
                                </View>
                            )}
                            {selectedProperty?.sale_notes && (
                                <View style={{ marginTop: 15 }}>
                                    <Text style={[styles.detailLabel, { color: colors.text + '80' }]}>Notes:</Text>
                                    <Text style={[styles.detailValue, { color: colors.text, marginTop: 5 }]}>{selectedProperty.sale_notes}</Text>
                                </View>
                            )}
                        </View>
                        <TouchableOpacity 
                            style={[styles.confirmBtn, { backgroundColor: colors.border + '30' }]} 
                            onPress={() => setTransactionModalVisible(false)}
                        >
                            <Text style={[styles.confirmBtnText, { color: colors.text }]}>Close</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Simple Confetti Animation Overlay */}
            {showConfetti && (
                <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                    {[...Array(20)].map((_, i) => (
                        <Animated.View
                            key={i}
                            style={[
                                styles.confettiPiece,
                                {
                                    backgroundColor: ['#f44336', '#e91e63', '#9c27b0', '#673ab7', '#3f51b5', '#2196f3', '#03a9f4', '#00bcd4', '#009688', '#4caf50', '#8bc34a', '#cddc39', '#ffeb3b', '#ffc107', '#ff9800', '#ff5722'][Math.floor(Math.random() * 16)],
                                    left: `${Math.random() * 100}%`,
                                    transform: [
                                        {
                                            translateY: confettiAnim.interpolate({
                                                inputRange: [0, 1],
                                                outputRange: [-100, height + 100],
                                            }),
                                        },
                                        { rotate: `${Math.random() * 360}deg` },
                                    ],
                                }
                            ]}
                        />
                    ))}
                    <View style={styles.partyOverlay}>
                        <Text style={styles.partyText}>🎉 SOLD! 🎉</Text>
                    </View>
                </View>
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingBottom: 12,
    },
    searchContainer: {
        paddingHorizontal: 16,
        paddingBottom: 12,
    },
    searchWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        height: 45,
        borderRadius: 12,
        borderWidth: 1,
    },
    searchInput: {
        flex: 1,
        marginLeft: 8,
        fontSize: 14,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    headerIconContainer: {
        width: 38,
        height: 38,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 10,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: 'bold',
    },
    headerRight: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    headerIconButton: {
        padding: 8,
        marginRight: 8,
    },
    headerAddButton: {
        width: 40,
        height: 40,
        backgroundColor: PRIMARY_BLUE,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
    },
    tabsContainer: {
        flexDirection: 'row',
        height: 50,
    },
    tabsScrollContent: {
        paddingHorizontal: 16,
        alignItems: 'center',
    },
    tabBtn: {
        paddingVertical: 12,
        marginRight: 20,
        borderBottomWidth: 2,
        borderBottomColor: 'transparent',
    },
    activeTabBtn: {
        borderBottomColor: PRIMARY_BLUE,
    },
    tabLabel: {
        fontSize: 14,
        fontWeight: '600',
    },
    activeTabLabel: {
        color: PRIMARY_BLUE,
    },
    content: {
        flex: 1,
    },
    listPadding: {
        padding: 16,
        paddingBottom: 100,
    },
    centerContent: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyText: {
        marginTop: 10,
        fontSize: 16,
    },
    card: {
        borderRadius: 16,
        marginBottom: 20,
        overflow: 'hidden',
        borderWidth: 1,
        elevation: 3,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 10,
    },
    soldCard: {
        opacity: 0.95,
    },
    imageContainer: {
        width: '100%',
        height: 180,
        backgroundColor: '#E5E7EB',
        position: 'relative',
    },
    cardImage: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
    },
    grayscaleImage: {
        opacity: 0.7,
    },
    placeholderImage: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    statusBadge: {
        position: 'absolute',
        top: 12,
        left: 12,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    statusText: {
        fontSize: 11,
        fontWeight: 'bold',
        letterSpacing: 0.5,
    },
    cardContent: {
        padding: 16,
    },
    titleRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 6,
    },
    propertyTitle: {
        flex: 1,
        fontSize: 18,
        fontWeight: 'bold',
        marginRight: 10,
    },
    propertyPrice: {
        fontSize: 18,
        fontWeight: 'bold',
        color: PRIMARY_BLUE,
    },
    locationRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
    },
    locationText: {
        fontSize: 14,
        marginLeft: 4,
    },
    specsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        borderTopWidth: 1,
        marginBottom: 16,
    },
    specItem: {
        flexDirection: 'row',
        alignItems: 'center',
        marginRight: 16,
    },
    specText: {
        fontSize: 13,
        marginLeft: 6,
        fontWeight: '500',
    },
    cardActions: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    actionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 10,
        flex: 1,
        marginRight: 8,
    },
    actionButtonText: {
        fontSize: 14,
        fontWeight: '600',
        marginLeft: 8,
    },
    deleteButton: {
        width: 42,
        height: 42,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    viewTransactionBtn: {
        paddingVertical: 12,
        alignItems: 'center',
        borderRadius: 10,
        borderWidth: 1,
    },
    viewTransactionText: {
        fontSize: 14,
        fontWeight: '600',
    },
    fab: {
        position: 'absolute',
        bottom: 85,
        right: 20,
        width: 60,
        height: 60,
        backgroundColor: PRIMARY_BLUE,
        borderRadius: 30,
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 5,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
    },
    bottomNav: {
        flexDirection: 'row',
        height: 75,
        borderTopWidth: 1,
        paddingHorizontal: 8,
    },
    bottomNavTab: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    bottomNavLabel: {
        fontSize: 10,
        fontWeight: 'bold',
        marginTop: 4,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        padding: 20,
        maxHeight: '90%',
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: 'bold',
    },
    modalBody: {
        marginBottom: 20,
    },
    modalLabel: {
        fontSize: 14,
        fontWeight: '600',
    },
    labelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
        marginTop: 12,
    },
    charCount: {
        fontSize: 11,
        color: '#9CA3AF',
    },
    errorText: {
        color: '#EF4444',
        fontSize: 12,
        marginTop: 4,
    },
    modalInput: {
        borderRadius: 12,
        padding: 12,
        fontSize: 16,
        borderWidth: 1,
    },
    confirmBtn: {
        backgroundColor: PRIMARY_BLUE,
        borderRadius: 16,
        paddingVertical: 16,
        alignItems: 'center',
        marginTop: 10,
    },
    confirmBtnText: {
        color: 'white',
        fontSize: 16,
        fontWeight: 'bold',
    },
    detailRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(0,0,0,0.05)',
    },
    detailLabel: {
        fontSize: 15,
        fontWeight: '500',
    },
    detailValue: {
        fontSize: 15,
        fontWeight: 'bold',
    },
    confettiPiece: {
        position: 'absolute',
        width: 10,
        height: 10,
        borderRadius: 2,
    },
    partyOverlay: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0,0,0,0.1)',
    },
    partyText: {
        fontSize: 40,
        fontWeight: '900',
        color: PRIMARY_BLUE,
        textShadowColor: 'white',
        textShadowOffset: { width: 2, height: 2 },
        textShadowRadius: 10,
    },
});
