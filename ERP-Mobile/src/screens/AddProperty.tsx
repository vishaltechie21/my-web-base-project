import React, { useState } from 'react';
import {
    StyleSheet,
    View,
    Text,
    TouchableOpacity,
    SafeAreaView,
    ScrollView,
    TextInput,
    Alert,
    KeyboardAvoidingView,
    Platform,
    Image,
    ActivityIndicator,
    StatusBar as RNStatusBar,
    Switch,
    Modal,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { vibrate } from '../utils/haptics';
import { PropertyService } from '../services/propertyService';
import { UploadService } from '../services/uploadService';
import { useAuth } from '../hooks/useAuth';


type Category = 'Residential' | 'Commercial' | 'Land';
type ListingType = 'Sell' | 'Rent' | 'Lease';

const THEME_BLUE = '#20B1A9';
const DARK_BLUE = '#198F88';

const AVAILABLE_AMENITIES = [
    'Swimming Pool', 'Gym', 'Car Parking', '24/7 Security', 
    'Power Backup', 'Lift', 'Club House', 'Park',
    'CCTV', 'Water Supply', 'Gas Pipeline', 'Fire Safety'
];

export default function AddPropertyScreen({ navigation, route }: any) {
    const [currentStep, setCurrentStep] = useState(1);
    const [loading, setLoading] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [uploadingImages, setUploadingImages] = useState<Record<string, boolean>>({});
    const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
    const [myActiveProperties, setMyActiveProperties] = useState<any[]>([]);
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});

    const { user } = useAuth();

    // Initial form state
    const [formData, setFormData] = useState({
        // Step 1
        listing_type: 'Sell' as ListingType,
        property_category: 'Residential' as Category,
        property_type: '',
        contact_number: user?.phone || '', // Pre-filled from user info

        // Step 2: Residential
        bhk: '',
        bathrooms: '',
        furnishing_status: '',
        super_builtup_area: '',
        floor_number: '',
        total_floors: '',
        parking: '0',
        facing: '',

        // Step 2: Commercial
        carpet_area: '',
        washrooms: '',
        suitable_for: '',

        // Step 2: Land
        plot_area: '',
        width: '',
        length: '',
        zoning_type: '',

        // Step 3
        expected_price: '',
        address_line1: '',
        city: '',
        state: '',
        pincode: '',
        landmark: '',
        negotiable: 'No',
        maintenance: '',
        
        // Step 3 - Rent Specific
        security_deposit: '',
        maintenance_charges: '',
        maintenance_period: 'Monthly',
        agreement_duration: '11 Months',
        notice_period: '1 Month',
        rent_is_negotiable: false,
        preferred_tenants: [] as string[],

        // Step 3 - Lease Specific
        lease_amount: '',
        lease_payment_period: 'Monthly',
        lease_duration_years: '',
        lock_in_period_months: '',
        incremental_terms_percent: '',
        possession_date: '',
        maintenance_responsibility: 'Owner',

        // Extra info
        possession_status: 'Ready to Move',
        amenities: [] as string[],

        // Images
        images: [] as string[],
    });

    const updateField = React.useCallback((field: string, value: any) => {
        setFormData((prev) => ({ ...prev, [field]: value }));
        // Clear error for this field
        setFormErrors(prev => {
            if (prev[field]) {
                const next = { ...prev };
                delete next[field];
                return next;
            }
            return prev;
        });
    }, []);

    React.useEffect(() => {
        if (route.params?.editProperty) {
            const p = route.params.editProperty;
            
            // Map location back to fields
            let addr = '', cty = '', pin = '';
            if (p.location) {
                const parts = p.location.split(',');
                addr = parts[0]?.trim() || '';
                cty = parts[1]?.trim() || '';
                pin = parts[2]?.trim() || '';
            }

            setFormData(prev => ({
                ...prev,
                listing_type: (p.listing_type) || 'Sell',
                property_category: (p.property_category) || 'Residential',
                property_type: p.property_type || p.title?.split(' in ')[0]?.replace(/^\d+ BHK /, '') || '',
                bhk: p.bedrooms?.toString() || '',
                bathrooms: p.bathrooms?.toString() || '',
                furnishing_status: p.furnishing_status || '',
                super_builtup_area: p.size_sqft?.toString() || '',
                carpet_area: p.size_sqft?.toString() || '',
                plot_area: p.size_sqft?.toString() || '',
                floor_number: p.floor_number || '',
                total_floors: p.total_floors || '',
                parking: p.parking || '0',
                facing: p.facing || '',
                suitable_for: p.suitable_for || '',
                zoning_type: p.zoning_type || '',
                width: p.land_width || '',
                length: p.land_length || '',
                expected_price: p.price?.toString() || '',
                address_line1: addr,
                city: cty,
                state: p.state || '',
                pincode: p.pincode || pin,
                landmark: p.landmark || '',
                negotiable: p.is_negotiable ? 'Yes' : 'No',
                security_deposit: p.security_deposit?.toString() || '',
                maintenance_charges: p.maintenance_charges?.toString() || '',
                maintenance_period: p.maintenance_period || 'Monthly',
                agreement_duration: p.agreement_duration || '11 Months',
                notice_period: p.notice_period || '1 Month',
                rent_is_negotiable: p.is_negotiable || false,
                preferred_tenants: p.preferred_tenants || [],
                lease_amount: p.lease_amount?.toString() || '',
                lease_payment_period: p.lease_payment_period || 'Monthly',
                lease_duration_years: p.lease_duration_years?.toString() || '',
                lock_in_period_months: p.lock_in_period_months?.toString() || '',
                incremental_terms_percent: p.incremental_terms_percent?.toString() || '',
                possession_date: p.possession_date || '',
                maintenance_responsibility: p.maintenance_responsibility || 'Owner',
                possession_status: p.possession_status || 'Ready to Move',
                amenities: p.amenities || [],
                images: p.images || [],
            }));
        }
    }, [route.params?.editProperty]);

    // Update contact number if user loads asynchronously
    React.useEffect(() => {
        if (user?.phone && !formData.contact_number) {
            updateField('contact_number', user.phone);
        }
    }, [user?.phone, formData.contact_number, updateField]);

    const validateStep = (step: number) => {
        const errors: Record<string, string> = {};
        if (step === 1) {
            if (!formData.property_type) errors.property_type = 'Property type is required';
        }
        if (step === 2) {
            if (formData.property_category === 'Residential' && !formData.super_builtup_area) {
                errors.super_builtup_area = 'Area is required';
            }
            if (formData.property_category === 'Commercial' && !formData.carpet_area) {
                errors.carpet_area = 'Area is required';
            }
            if (formData.property_category === 'Land' && !formData.plot_area) {
                errors.plot_area = 'Area is required';
            }
        }
        if (step === 3) {
            if (!formData.expected_price) errors.expected_price = 'Price is required';
            if (!formData.address_line1) errors.address_line1 = 'Address is required';
            if (!formData.city) errors.city = 'City is required';
            if (!formData.pincode) errors.pincode = 'Pincode is required';
            else if (formData.pincode.length !== 6) errors.pincode = 'Invalid pincode';
        }

        setFormErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleNext = () => {
        vibrate();
        if (!validateStep(currentStep)) {
            vibrate();
            return;
        }
        setCurrentStep(currentStep + 1);
    };

    const handleSubmit = async () => {
        vibrate();
        if (!validateStep(3)) {
            vibrate();
            return;
        }

        setLoading(true);
        setSubmitError(null);
        try {
            // Upload images to Cloudinary
            const uploadedImageUrls = await Promise.all(
                formData.images.map(uri => 
                    uri.startsWith('http') ? uri : UploadService.uploadFile(uri, 'properties')
                )
            );

            const propertyObj = {
                title: `${formData.bhk ? formData.bhk + ' BHK ' : ''}${formData.property_type} in ${formData.city}`,
                description: `${formData.furnishing_status ? formData.furnishing_status + ' ' : ''}${formData.property_type}`,
                property_category: formData.property_category,
                listing_type: formData.listing_type,
                price: Number(formData.expected_price.replace(/[^0-9.]/g, '') || 0),
                size_sqft: Number((formData.super_builtup_area || formData.carpet_area || formData.plot_area || '').replace(/[^0-9.]/g, '') || 0),
                bedrooms: Number(formData.bhk || 0),
                bathrooms: Number(formData.bathrooms || 0),
                location: `${formData.address_line1}, ${formData.city}, ${formData.pincode}`,
                amenities: formData.amenities,
                possession_status: formData.possession_status,
                images: uploadedImageUrls,
                status: route.params?.editProperty?.status || 'active',
                contact_number: formData.contact_number,

                // New fields
                property_type: formData.property_type,
                furnishing_status: formData.furnishing_status,
                floor_number: formData.floor_number,
                total_floors: formData.total_floors,
                parking: formData.parking,
                facing: formData.facing,
                suitable_for: formData.suitable_for,
                zoning_type: formData.zoning_type,
                land_width: formData.width,
                land_length: formData.length,
                landmark: formData.landmark,
                state: formData.state,
                pincode: formData.pincode,
                
                // Rent fields
                security_deposit: Number(formData.security_deposit.replace(/[^0-9.]/g, '') || 0),
                maintenance_charges: Number(formData.maintenance_charges.replace(/[^0-9.]/g, '') || 0),
                maintenance_period: formData.maintenance_period,
                agreement_duration: formData.agreement_duration,
                notice_period: formData.notice_period,
                is_negotiable: formData.rent_is_negotiable,
                preferred_tenants: formData.preferred_tenants,

                // Lease fields
                lease_amount: formData.listing_type === 'Lease' ? Number(formData.expected_price.replace(/[^0-9.]/g, '') || 0) : 0,
                lease_payment_period: formData.lease_payment_period,
                lease_duration_years: Number(formData.lease_duration_years || 0),
                lock_in_period_months: Number(formData.lock_in_period_months || 0),
                incremental_terms_percent: Number(formData.incremental_terms_percent || 0),
                possession_date: formData.possession_date || undefined,
                maintenance_responsibility: formData.maintenance_responsibility,
            };

            if (route.params?.editProperty) {
                await PropertyService.updateProperty(route.params.editProperty.id, propertyObj);
            } else {
                await PropertyService.createProperty(propertyObj);
            }

            if (Platform.OS === 'web') {
                alert('Property listed successfully!');
                navigation.replace('myListings');
            } else {
                Alert.alert('Success', 'Property listed successfully!', [
                    { text: 'OK', onPress: () => navigation.replace('myListings') }
                ]);
            }
        } catch (error: any) {
            console.error('Submit Error:', error);
            
            // Check for specific subscription error codes
            if (error.message.includes('Limit reached') || error.message.includes('limit') || error.message.includes('subscription')) {
                // Try to get detailed info if possible
                const userId = await PropertyService.getUserId();
                const check = await PropertyService.checkListingLimit(userId);
                if (!check.allowed) {
                    // Fetch plans and active properties for the modal
                    const [, props] = await Promise.all([
                        PropertyService.getSubscriptionPlans(),
                        PropertyService.getMyProperties()
                    ]);
                    setMyActiveProperties(props.filter(p => p.status === 'available' || p.status === 'active'));
                    setShowSubscriptionModal(true);
                    return;
                }
            }

            setSubmitError(error.message || 'Failed to list property');
            if (Platform.OS === 'web') {
                alert(error.message || 'Failed to list property');
            } else {
                Alert.alert('Error', error.message || 'Failed to list property', [{ text: 'OK' }]);
            }
        } finally {
            setLoading(false);
        }
    };

    const pickImages = async () => {
        const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permissionResult.granted) {
            Alert.alert('Permission required', 'Please allow access to your photo library.');
            return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsMultipleSelection: true,
            quality: 0.7,
            base64: false
        });

        if (!result.canceled && result.assets) {
            const newImageUris = result.assets.map((asset: any) => asset.uri);
            
            // Add them to local state first for immediate preview
            setFormData(prev => ({ ...prev, images: [...prev.images, ...newImageUris] }));

            // Start uploading them immediately
            for (const uri of newImageUris) {
                setUploadingImages(prev => ({ ...prev, [uri]: true }));
                try {
                    console.log('☁️ Uploading selected image to Cloudinary:', uri);
                    const cloudUrl = await UploadService.uploadFile(uri, 'properties');
                    
                    // Replace the local URI with the Cloudinary URL in formData and remove from uploading status
                    setFormData(prev => ({
                        ...prev,
                        images: prev.images.map(img => img === uri ? cloudUrl : img)
                    }));
                    setUploadingImages(prev => {
                        const next = { ...prev };
                        delete next[uri];
                        return next;
                    });
                } catch (error: any) {
                    console.error('❌ Cloudinary upload failed during pick:', error.message);
                    setUploadingImages(prev => {
                        const next = { ...prev };
                        delete next[uri];
                        return next;
                    });
                    
                    // Remove the failed image from state
                    setFormData(prev => ({
                        ...prev,
                        images: prev.images.filter(img => img !== uri)
                    }));
                    
                    if (Platform.OS === 'web') alert(`Failed to upload image: ${error.message}`);
                    else Alert.alert('Upload Error', `Failed to upload image: ${error.message}`);
                }
            }
        }
    };

    const removeImage = (index: number) => {
        setFormData(prev => ({
            ...prev,
            images: prev.images.filter((_, i) => i !== index)
        }));
    };

    const showOptionPicker = (title: string, options: string[], field: string) => {
        if (Platform.OS === 'web') {
            const val = prompt(`${title} (${options.join(', ')})`, (formData as any)[field]);
            if (val) updateField(field, val);
            return;
        }

        Alert.alert(
            title,
            'Select an option',
            options.map(opt => ({
                text: opt,
                onPress: () => updateField(field, opt)
            })).concat([{ text: 'Cancel', style: 'cancel' } as any])
        );
    };

    const propertyTypes: Record<Category, string[]> = {
        'Residential': ['Flat/Apartment', 'House/Villa', 'Penthouse', 'Studio'],
        'Commercial': ['Office Space', 'Shop/Showroom', 'Warehouse', 'Hotel/Guest House'],
        'Land': ['Residential Plot', 'Commercial Plot', 'Agricultural Land', 'Industrial Land']
    };

    const renderStep1 = () => (
        <View style={styles.stepContainer}>
            <Text style={styles.sectionTitle}>Basic Property Details</Text>

            <Text style={styles.label}>Listing Type</Text>
            <View style={styles.tabRow}>
                {['Sell', 'Rent', 'Lease'].map((type) => (
                    <TouchableOpacity
                        key={type}
                        style={[styles.tabBtn, formData.listing_type === type && styles.tabBtnActive]}
                        onPress={async () => {
                            if (type === 'Sell') {
                                try {
                                    const userId = await PropertyService.getUserId();
                                    const check = await PropertyService.checkListingLimit(userId);
                                    if (!check.allowed) {
                                        const props = await PropertyService.getMyProperties();
                                        setMyActiveProperties(props.filter(p => p.status === 'available' || p.status === 'active'));
                                        setShowSubscriptionModal(true);
                                        return;
                                    }
                                } catch {
                                    console.log('Proactive limit check failed');
                                }
                            }
                            updateField('listing_type', type);
                        }}
                    >
                        <Text style={[styles.tabText, formData.listing_type === type && styles.tabTextActive]}>{type}</Text>
                    </TouchableOpacity>
                ))}
            </View>

            <Text style={styles.label}>Property Category</Text>
            <View style={styles.categoryRow}>
                {(['Residential', 'Commercial', 'Land'] as Category[]).map((cat) => (
                    <TouchableOpacity
                        key={cat}
                        style={[styles.catCard, formData.property_category === cat && styles.catCardActive]}
                        onPress={() => {
                            updateField('property_category', cat);
                            updateField('property_type', '');
                        }}
                    >
                        <MaterialCommunityIcons
                            name={cat === 'Residential' ? 'home-variant' : cat === 'Commercial' ? 'office-building' : 'map-marker-radius'}
                            size={28}
                            color={formData.property_category === cat ? THEME_BLUE : '#888'}
                        />
                        <Text style={[styles.catText, formData.property_category === cat && styles.catTextActive]}>{cat}</Text>
                    </TouchableOpacity>
                ))}
            </View>

            <Text style={styles.label}>Specific Property Type</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
                {propertyTypes[formData.property_category].map((type) => (
                    <TouchableOpacity
                        key={type}
                        style={[styles.chip, formData.property_type === type && styles.chipActive]}
                        onPress={() => updateField('property_type', type)}
                    >
                        <Text style={[styles.chipText, formData.property_type === type && styles.chipTextActive]}>{type}</Text>
                    </TouchableOpacity>
                ))}
            </ScrollView>

            <InputField
                label="Contact Number (Auto-filled)"
                icon="call-outline"
                value={formData.contact_number}
                editable={false}
                onChange={() => { }}
            />
        </View>
    );

    const renderStep2 = () => (
        <View style={styles.stepContainer}>
            <Text style={styles.sectionTitle}>{formData.property_category} Specifications</Text>

            {formData.property_category === 'Residential' && (
                <>
                    <View style={styles.row}>
                        <View style={{ flex: 1, marginRight: 10 }}>
                            <InputField label="BHK" icon="bed-outline" value={formData.bhk} onChange={(v: string) => updateField('bhk', v)} keyboardType="numeric" placeholder="e.g. 3" maxLength={2} error={formErrors.bhk} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <InputField label="Bathrooms" icon="water-outline" value={formData.bathrooms} onChange={(v: string) => updateField('bathrooms', v)} keyboardType="numeric" placeholder="e.g. 2" maxLength={2} error={formErrors.bathrooms} />
                        </View>
                    </View>
                    <InputField label="Super Builtup Area (sq.ft) *" icon="resize-outline" value={formData.super_builtup_area} onChange={(v: string) => updateField('super_builtup_area', v)} keyboardType="numeric" placeholder="e.g. 1500" maxLength={10} error={formErrors.super_builtup_area} />

                    <View style={styles.row}>
                        <View style={{ flex: 1, marginRight: 10 }}>
                            <InputField label="Floor No." icon="layers-outline" value={formData.floor_number} onChange={(v: string) => updateField('floor_number', v)} keyboardType="numeric" placeholder="e.g. 5" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <InputField label="Total Floors" icon="business-outline" value={formData.total_floors} onChange={(v: string) => updateField('total_floors', v)} keyboardType="numeric" placeholder="e.g. 12" />
                        </View>
                    </View>

                    <Text style={styles.label}>Furnishing Status</Text>
                    <View style={styles.tabRow}>
                        {['Unfurnished', 'Semi', 'Fully'].map((status) => (
                            <TouchableOpacity key={status} style={[styles.tabBtn, formData.furnishing_status === status && styles.tabBtnActive]} onPress={() => updateField('furnishing_status', status)}>
                                <Text style={[styles.tabText, formData.furnishing_status === status && styles.tabTextActive]}>{status}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </>
            )}

            {formData.property_category === 'Commercial' && (
                <>
                    <InputField label="Carpet Area (sq.ft) *" icon="resize-outline" value={formData.carpet_area} onChange={(v: string) => updateField('carpet_area', v)} keyboardType="numeric" placeholder="e.g. 800" maxLength={10} error={formErrors.carpet_area} />
                    <InputField label="Washrooms" icon="water-outline" value={formData.washrooms} onChange={(v: string) => updateField('washrooms', v)} keyboardType="numeric" placeholder="e.g. 1" maxLength={2} error={formErrors.washrooms} />
                    <InputField label="Suitable For" icon="briefcase-outline" value={formData.suitable_for} onChange={(v: string) => updateField('suitable_for', v)} placeholder="e.g. IT, Bank, Clinic" />
                    <Text style={styles.label}>Furnishing Status</Text>
                    <View style={styles.tabRow}>
                        {['Bare Shell', 'Warm Shell', 'Furnished'].map((status) => (
                            <TouchableOpacity key={status} style={[styles.tabBtn, formData.furnishing_status === status && styles.tabBtnActive]} onPress={() => updateField('furnishing_status', status)}>
                                <Text style={[styles.tabText, formData.furnishing_status === status && styles.tabTextActive]}>{status}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </>
            )}

            {formData.property_category === 'Land' && (
                <>
                    <InputField label="Plot Area (sq.ft) *" icon="map-outline" value={formData.plot_area} onChange={(v: string) => updateField('plot_area', v)} keyboardType="numeric" placeholder="e.g. 2400" maxLength={10} error={formErrors.plot_area} />
                    <View style={styles.row}>
                        <View style={{ flex: 1, marginRight: 10 }}>
                            <InputField label="Width (ft)" icon="swap-horizontal-outline" value={formData.width} onChange={(v: string) => updateField('width', v)} keyboardType="numeric" placeholder="Length" />
                        </View>
                        <View style={{ flex: 1 }}>
                            <InputField label="Length (ft)" icon="swap-vertical-outline" value={formData.length} onChange={(v: string) => updateField('length', v)} keyboardType="numeric" placeholder="Width" />
                        </View>
                    </View>
                    <InputField label="Zoning Type" icon="trail-sign-outline" value={formData.zoning_type} onChange={(v: string) => updateField('zoning_type', v)} placeholder="e.g. Residential, Industrial" />
                </>
            )}

            {formData.property_category !== 'Land' && (
                <View style={[styles.inputContainer, { marginTop: 10 }]}>
                    <Text style={styles.label}>Possession Status</Text>
                    <View style={styles.tabRow}>
                        {['Ready to Move', 'Under Construction'].map((status) => (
                            <TouchableOpacity key={status} style={[styles.tabBtn, formData.possession_status === status && styles.tabBtnActive]} onPress={() => updateField('possession_status', status)}>
                                <Text style={[styles.tabText, formData.possession_status === status && styles.tabTextActive]}>{status}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>
            )}

            {formData.property_category !== 'Land' && (
                <>
                    <Text style={styles.label}>Amenities</Text>
                    <View style={styles.amenitiesContainer}>
                        {AVAILABLE_AMENITIES.map(amenity => {
                            const isSelected = formData.amenities.includes(amenity);
                            return (
                                <TouchableOpacity 
                                    key={amenity}
                                    style={[styles.amenityBadge, isSelected && styles.amenityBadgeActive]}
                                    onPress={() => {
                                        setFormData(prev => ({
                                            ...prev,
                                            amenities: isSelected 
                                                ? prev.amenities.filter(a => a !== amenity)
                                                : [...prev.amenities, amenity]
                                        }));
                                    }}
                                >
                                    <Text style={[styles.amenityBadgeText, isSelected && styles.amenityBadgeTextActive]}>{amenity}</Text>
                                </TouchableOpacity>
                            )
                        })}
                    </View>
                </>
            )}
        </View>
    );

    const handleDeactivateProperty = async (id: string) => {
        try {
            await PropertyService.updateProperty(id, { status: 'inactive' });
            Alert.alert('Deactivated', 'Property deactivated. You can now try listing again.');
            setShowSubscriptionModal(false);
            // Refresh listings for the modal if needed
            const props = await PropertyService.getMyProperties();
            setMyActiveProperties(props.filter(p => p.status === 'available' || p.status === 'active'));
        } catch {
            Alert.alert('Error', 'Failed to deactivate property');
        }
    };

    const renderSubscriptionModal = () => (
        <Modal
            visible={showSubscriptionModal}
            transparent
            animationType="slide"
            onRequestClose={() => setShowSubscriptionModal(false)}
        >
            <View style={styles.modalOverlay}>
                <View style={styles.subModalContainer}>
                    <View style={styles.modalHandle} />
                    <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
                        <View style={styles.modalHeader}>
                            <View style={styles.iconCircle}>
                                <Ionicons name="alert" size={32} color="white" />
                            </View>
                            <Text style={styles.modalTitle}>Listing Limit Reached</Text>
                            <Text style={styles.modalSub}>
                                Your current free plan allows for only <Text style={{ fontWeight: 'bold', color: '#333' }}>1 active property listing</Text>. 
                                Upgrade to our Premium tier to unlock unlimited listings and advanced analytics.
                            </Text>
                        </View>

                        {myActiveProperties.length > 0 && (
                            <View style={styles.currentListingCard}>
                                <Image 
                                    source={myActiveProperties[0].images?.[0] ? { uri: myActiveProperties[0].images[0] } : require('@/assets/images/banner.png')} 
                                    style={styles.currentListingImg}
                                />
                                <View style={styles.currentListingInfo}>
                                    <Text style={styles.currentListingLabel}>Current Listing</Text>
                                    <Text style={styles.currentListingTitle} numberOfLines={1}>{myActiveProperties[0].title}</Text>
                                    <View style={styles.statusBadge}>
                                        <Ionicons name="checkmark-circle" size={12} color="#10B981" />
                                        <Text style={styles.statusBadgeText}>ACTIVE STATUS</Text>
                                    </View>
                                </View>
                                <TouchableOpacity style={styles.listingCloseBtn} onPress={() => handleDeactivateProperty(myActiveProperties[0].id)}>
                                    <Ionicons name="close-circle" size={24} color="#D1D5DB" />
                                </TouchableOpacity>
                            </View>
                        )}

                        <TouchableOpacity 
                            style={styles.upgradeBtn} 
                            onPress={() => {
                                setShowSubscriptionModal(false);
                                navigation.navigate('subscriptionPlans');
                            }}
                        >
                            <Ionicons name="sparkles" size={20} color="white" style={{ marginRight: 8 }} />
                            <Text style={styles.upgradeBtnText}>Upgrade to Premium</Text>
                            <Ionicons name="arrow-forward" size={20} color="white" style={{ marginLeft: 'auto' }} />
                        </TouchableOpacity>

                        <TouchableOpacity 
                            style={styles.deactivateSecondaryBtn} 
                            onPress={() => {
                                // If they have multiple, maybe show a list, otherwise just deactivate the only one
                                if (myActiveProperties.length === 1) {
                                    handleDeactivateProperty(myActiveProperties[0].id);
                                } else {
                                    Alert.alert('Select Property', 'Multiple properties found. Please go to My Listings to manage your active properties.');
                                    setShowSubscriptionModal(false);
                                }
                            }}
                        >
                            <MaterialCommunityIcons name="archive-outline" size={20} color="#374151" style={{ marginRight: 8 }} />
                            <Text style={styles.deactivateSecondaryBtnText}>Deactivate Existing Property</Text>
                        </TouchableOpacity>

                        <TouchableOpacity 
                            style={{ alignSelf: 'center', marginTop: 24 }} 
                            onPress={() => setShowSubscriptionModal(false)}
                        >
                            <Text style={{ color: '#9CA3AF', fontSize: 16, fontWeight: '500' }}>Maybe Later</Text>
                        </TouchableOpacity>

                        <View style={styles.modalFooter}>
                            <Text style={styles.footerText}>
                                Need more help? <Text style={{ color: THEME_BLUE, fontWeight: 'bold' }}>Contact Maxpine Support</Text>. Plans start as low as ₹99/mo.
                            </Text>
                        </View>
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );

    const renderRentFields = () => (
        <>
            <InputField
                label="Monthly Rent *"
                icon="cash-outline"
                value={formData.expected_price}
                onChange={(v: string) => updateField('expected_price', v)}
                keyboardType="numeric"
                placeholder="Enter amount (e.g. 25000)"
                maxLength={12}
                error={formErrors.expected_price}
            />

            <InputField
                label="Security Deposit"
                icon="shield-checkmark-outline"
                value={formData.security_deposit}
                onChange={(v: string) => updateField('security_deposit', v)}
                keyboardType="numeric"
                placeholder="Enter security deposit amount"
            />

            <View style={styles.inputContainer}>
                <Text style={styles.label}>Maintenance Charges</Text>
                <View style={styles.tabRow}>
                    {['Monthly', 'Quarterly'].map((period) => (
                        <TouchableOpacity 
                            key={period} 
                            style={[styles.tabBtn, formData.maintenance_period === period && styles.tabBtnActive]} 
                            onPress={() => updateField('maintenance_period', period)}
                        >
                            <Text style={[styles.tabText, formData.maintenance_period === period && styles.tabTextActive]}>{period}</Text>
                        </TouchableOpacity>
                    ))}
                </View>
                <InputField
                    icon="receipt-outline"
                    value={formData.maintenance_charges}
                    onChange={(v: string) => updateField('maintenance_charges', v)}
                    keyboardType="numeric"
                    placeholder="Maintenance amount per period"
                />
            </View>

            <View style={styles.row}>
                <View style={{ flex: 1, marginRight: 10 }}>
                    <Text style={styles.label}>Agreement Duration</Text>
                    <TouchableOpacity 
                        style={styles.dropdownWrapper}
                        onPress={() => showOptionPicker('Agreement Duration', ['11 Months', '1 Year', '2 Years', '3 Years', '5 Years'], 'agreement_duration')}
                    >
                        <Text style={styles.dropdownText}>{formData.agreement_duration}</Text>
                        <Ionicons name="chevron-down" size={20} color="#888" />
                    </TouchableOpacity>
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={styles.label}>Notice Period</Text>
                    <TouchableOpacity 
                        style={styles.dropdownWrapper}
                        onPress={() => showOptionPicker('Notice Period', ['1 Month', '2 Months', '3 Months', '6 Months'], 'notice_period')}
                    >
                        <Text style={styles.dropdownText}>{formData.notice_period}</Text>
                        <Ionicons name="chevron-down" size={20} color="#888" />
                    </TouchableOpacity>
                </View>
            </View>

            <View style={[styles.inputContainer, styles.rowAlignCenter, { justifyContent: 'space-between', marginTop: 10 }]}>
                <View>
                    <Text style={[styles.label, { marginBottom: 2 }]}>Rent is Negotiable</Text>
                    <Text style={{ fontSize: 12, color: '#999' }}>Willing to discuss the price</Text>
                </View>
                <Switch
                    value={formData.rent_is_negotiable}
                    onValueChange={(v) => updateField('rent_is_negotiable', v)}
                    trackColor={{ false: '#767577', true: THEME_BLUE }}
                    thumbColor={formData.rent_is_negotiable ? '#fff' : '#f4f3f4'}
                />
            </View>

            <Text style={styles.label}>Preferred Tenants</Text>
            <View style={styles.amenitiesContainer}>
                {['Family', 'Bachelors', 'Company', 'Any'].map(tenant => {
                    const isSelected = formData.preferred_tenants.includes(tenant);
                    return (
                        <TouchableOpacity 
                            key={tenant}
                            style={[styles.amenityBadge, isSelected && styles.amenityBadgeActive]}
                            onPress={() => {
                                setFormData(prev => ({
                                    ...prev,
                                    preferred_tenants: isSelected 
                                        ? prev.preferred_tenants.filter(t => t !== tenant)
                                        : [...prev.preferred_tenants, tenant]
                                }));
                            }}
                        >
                            <Text style={[styles.amenityBadgeText, isSelected && styles.amenityBadgeTextActive]}>{tenant}</Text>
                        </TouchableOpacity>
                    )
                })}
            </View>
        </>
    );

    const renderLeaseFields = () => (
        <>
            <InputField
                label="Lease Amount"
                icon="cash-outline"
                value={formData.expected_price}
                onChange={(v: string) => updateField('expected_price', v)}
                keyboardType="numeric"
                placeholder="₹ 0.00"
            />

            <View style={styles.inputContainer}>
                <Text style={styles.label}>Payment Period</Text>
                <TouchableOpacity 
                    style={styles.dropdownWrapper}
                    onPress={() => showOptionPicker('Payment Period', ['Monthly', 'Quarterly', 'Half-Yearly', 'Yearly'], 'lease_payment_period')}
                >
                    <Text style={styles.dropdownText}>{formData.lease_payment_period}</Text>
                    <Ionicons name="chevron-down" size={20} color="#888" />
                </TouchableOpacity>
            </View>

            <View style={styles.row}>
                <View style={{ flex: 1, marginRight: 10 }}>
                    <InputField
                        label="Lease Duration (Years)"
                        icon="calendar-outline"
                        value={formData.lease_duration_years}
                        onChange={(v: string) => updateField('lease_duration_years', v)}
                        keyboardType="numeric"
                        placeholder="e.g. 5"
                    />
                </View>
                <View style={{ flex: 1 }}>
                    <InputField
                        label="Lock-in Period (Months)"
                        icon="lock-closed-outline"
                        value={formData.lock_in_period_months}
                        onChange={(v: string) => updateField('lock_in_period_months', v)}
                        keyboardType="numeric"
                        placeholder="e.g. 12"
                    />
                </View>
            </View>

            <InputField
                label="Incremental Terms (% per year)"
                icon="trending-up-outline"
                value={formData.incremental_terms_percent}
                onChange={(v: string) => updateField('incremental_terms_percent', v)}
                keyboardType="numeric"
                placeholder="e.g. 5"
            />

            <InputField
                label="Possession Date"
                icon="calendar-clear-outline"
                value={formData.possession_date}
                onChange={(v: string) => updateField('possession_date', v)}
                placeholder="mm/dd/yyyy"
            />

            <View style={styles.inputContainer}>
                <Text style={styles.label}>Maintenance Responsibility</Text>
                <View style={styles.row}>
                    {['Owner', 'Tenant'].map((resp) => (
                        <TouchableOpacity 
                            key={resp} 
                            style={[styles.radioItem, { marginRight: 20 }]}
                            onPress={() => updateField('maintenance_responsibility', resp)}
                        >
                            <Ionicons 
                                name={formData.maintenance_responsibility === resp ? "radio-button-on" : "radio-button-off"} 
                                size={22} 
                                color={formData.maintenance_responsibility === resp ? THEME_BLUE : '#888'} 
                            />
                            <Text style={styles.radioLabel}>{resp}</Text>
                        </TouchableOpacity>
                    ))}
                </View>
            </View>
        </>
    );

    const renderStep3 = () => (
        <View style={styles.stepContainer}>
            <Text style={styles.sectionTitle}>Pricing & Terms</Text>

            {formData.listing_type === 'Rent' && renderRentFields()}
            {formData.listing_type === 'Lease' && renderLeaseFields()}
            
            {formData.listing_type === 'Sell' && (
                <>
                    <InputField
                        label="Expected Price *"
                        icon="cash-outline"
                        value={formData.expected_price}
                        onChange={(v: string) => updateField('expected_price', v)}
                        keyboardType="numeric"
                        placeholder="e.g. 5500000"
                        maxLength={15}
                        error={formErrors.expected_price}
                    />

                    <View style={styles.inputContainer}>
                        <Text style={styles.label}>Negotiable?</Text>
                        <View style={[styles.tabRow, { width: 120 }]}>
                            {['Yes', 'No'].map((opt) => (
                                <TouchableOpacity key={opt} style={[styles.tabBtn, formData.negotiable === opt && styles.tabBtnActive]} onPress={() => updateField('negotiable', opt)}>
                                    <Text style={[styles.tabText, formData.negotiable === opt && styles.tabTextActive]}>{opt}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>
                </>
            )}

            <Text style={[styles.sectionTitle, { marginTop: 20, fontSize: 18 }]}>Location & Media</Text>
            
            <InputField label="Address Line 1 *" icon="location-outline" value={formData.address_line1} onChange={(v: string) => updateField('address_line1', v)} placeholder="House/Flat No, Building Name" maxLength={100} error={formErrors.address_line1} />
            <InputField label="Landmark (Optional)" icon="flag-outline" value={formData.landmark} onChange={(v: string) => updateField('landmark', v)} placeholder="e.g. Near City Center Mall" maxLength={50} />

            <View style={styles.row}>
                <View style={{ flex: 1, marginRight: 10 }}>
                    <InputField label="City *" icon="business-outline" value={formData.city} onChange={(v: string) => updateField('city', v)} placeholder="City" maxLength={50} error={formErrors.city} />
                </View>
                <View style={{ flex: 1 }}>
                    <InputField label="Pincode *" icon="mail-outline" value={formData.pincode} onChange={(v: string) => updateField('pincode', v)} keyboardType="numeric" placeholder="6 digits" maxLength={6} error={formErrors.pincode} />
                </View>
            </View>

            <TouchableOpacity style={styles.imageUploadPlaceholder} onPress={pickImages}>
                <Ionicons name="images-outline" size={40} color="#AAA" />
                <Text style={styles.uploadText}>Upload Property Images</Text>
                <Text style={styles.uploadSubText}>Add multiple photos for better visibility</Text>
            </TouchableOpacity>

            {formData.images.length > 0 && (
                <View style={{ marginTop: 15, marginBottom: 10 }}>
                    <Text style={styles.imageCountText}>{formData.images.length} Image(s) selected</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.imageScroll}>
                        {formData.images.map((uri, index) => {
                            const isUploading = uploadingImages[uri];
                            const isCloudinary = uri.includes('cloudinary');
                            
                            return (
                                <View key={index} style={styles.imagePreviewContainer}>
                                    <Image source={{ uri }} style={styles.imagePreview} />
                                    {isUploading && (
                                        <View style={styles.uploadingOverlay}>
                                            <ActivityIndicator color="white" />
                                        </View>
                                    )}
                                    {isCloudinary && !isUploading && (
                                        <View style={styles.successBadge}>
                                            <Ionicons name="checkmark-circle" size={18} color={THEME_BLUE} />
                                        </View>
                                    )}
                                    <TouchableOpacity style={styles.removeImageBtn} onPress={() => removeImage(index)}>
                                        <Ionicons name="close" size={16} color="white" />
                                    </TouchableOpacity>
                                </View>
                            );
                        })}
                    </ScrollView>
                </View>
            )}
        </View>
    );

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar style="dark" />
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={{ flex: 1 }}
            >
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => currentStep > 1 ? setCurrentStep(currentStep - 1) : navigation.goBack()} style={styles.backBtn}>
                        <Ionicons name="chevron-back" size={28} color={DARK_BLUE} />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>{route.params?.editProperty ? 'Edit Property' : 'Add Property'}</Text>
                    <View style={{ width: 44 }} />
                </View>

                {/* Progress Bar */}
                <View style={styles.progressBar}>
                    {[1, 2, 3].map(step => (
                        <View key={step} style={[styles.progressItem, currentStep >= step ? styles.progressItemActive : styles.progressItemInactive]} />
                    ))}
                </View>

                <ScrollView 
                    showsVerticalScrollIndicator={false} 
                    contentContainerStyle={styles.scroll}
                    keyboardShouldPersistTaps="handled"
                >
                    {currentStep === 1 && renderStep1()}
                    {currentStep === 2 && renderStep2()}
                    {currentStep === 3 && renderStep3()}
                </ScrollView>

                <View style={styles.footer}>
                    {submitError ? (
                        <Text style={styles.errorTextItem}>{submitError}</Text>
                    ) : null}
                    <TouchableOpacity
                        style={[styles.nextBtn, loading && { opacity: 0.7 }]}
                        onPress={currentStep === 3 ? handleSubmit : handleNext}
                        disabled={loading}
                    >
                        {loading ? <ActivityIndicator color="white" /> : (
                            <>
                                <Text style={styles.nextBtnText}>{currentStep === 3 ? 'Post Listing' : 'Continue'}</Text>
                                <Ionicons name="arrow-forward" size={20} color="white" style={{ marginLeft: 8 }} />
                            </>
                        )}
                    </TouchableOpacity>
                </View>
                {renderSubscriptionModal()}
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const InputField = ({ label, icon, value, onChange, placeholder, editable = true, keyboardType, error, maxLength }: any) => (
    <View style={styles.inputContainer}>
        <View style={styles.labelRow}>
            <Text style={styles.label}>{label}</Text>
            {maxLength && (
                <Text style={styles.charCount}>
                    {value?.toString().length || 0}/{maxLength}
                </Text>
            )}
        </View>
        <View style={[styles.inputWrapper, !editable && { backgroundColor: '#F5F5F5' }, error && { borderColor: '#EF4444', borderWidth: 1 }]}>
            <Ionicons name={icon} size={20} color={error ? '#EF4444' : THEME_BLUE} style={styles.inputIcon} />
            <TextInput
                style={styles.input}
                value={value}
                onChangeText={(val) => {
                    onChange(val);
                    // Clear error when typing
                    // Note: This logic depends on the specific error key, 
                    // but for simplicity in this helper, we'll let the parent handle it or clear all
                }}
                placeholder={placeholder}
                placeholderTextColor="#999"
                editable={editable}
                keyboardType={keyboardType}
                maxLength={maxLength}
            />
        </View>
        {error && <Text style={styles.errorText}>{error}</Text>}
    </View>
);

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: 'white',
        paddingTop: Platform.OS === 'android' ? RNStatusBar.currentHeight : 0,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 15,
        height: 60,
    },
    backBtn: {
        width: 44,
        height: 44,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        color: DARK_BLUE,
    },
    progressBar: {
        flexDirection: 'row',
        height: 4,
        paddingHorizontal: 20,
        gap: 8,
        marginBottom: 10,
    },
    progressItem: {
        flex: 1,
        borderRadius: 2,
    },
    progressItemActive: {
        backgroundColor: THEME_BLUE,
    },
    progressItemInactive: {
        backgroundColor: '#EFEFEF',
    },
    scroll: {
        padding: 20,
    },
    stepContainer: {
        flex: 1,
    },
    sectionTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        color: DARK_BLUE,
        marginBottom: 20,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        color: '#333',
    },
    labelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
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
    tabRow: {
        flexDirection: 'row',
        backgroundColor: '#F5F5F5',
        borderRadius: 12,
        padding: 4,
        marginBottom: 25,
    },
    tabBtn: {
        flex: 1,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 10,
    },
    tabBtnActive: {
        backgroundColor: 'white',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 2,
    },
    tabText: {
        fontSize: 14,
        color: '#888',
        fontWeight: '500',
    },
    tabTextActive: {
        color: THEME_BLUE,
        fontWeight: 'bold',
    },
    categoryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 25,
        gap: 12,
    },
    catCard: {
        flex: 1,
        aspectRatio: 1,
        backgroundColor: '#FAFAFA',
        borderRadius: 15,
        borderWidth: 1.5,
        borderColor: '#EFEFEF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    catCardActive: {
        borderColor: THEME_BLUE,
        backgroundColor: '#F0F7FF',
    },
    catText: {
        fontSize: 12,
        color: '#888',
        marginTop: 8,
        fontWeight: '600',
    },
    catTextActive: {
        color: THEME_BLUE,
    },
    chipScroll: {
        marginBottom: 25,
    },
    chip: {
        paddingHorizontal: 15,
        paddingVertical: 10,
        backgroundColor: '#F5F5F5',
        borderRadius: 20,
        marginRight: 10,
        borderWidth: 1,
        borderColor: '#EFEFEF',
    },
    chipActive: {
        backgroundColor: THEME_BLUE,
        borderColor: THEME_BLUE,
    },
    chipText: {
        fontSize: 14,
        color: '#666',
    },
    chipTextActive: {
        color: 'white',
        fontWeight: 'bold',
    },
    inputContainer: {
        marginBottom: 20,
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: '#EFEFEF',
        borderRadius: 12,
        paddingHorizontal: 12,
        height: 52,
        backgroundColor: '#FAFAFA',
    },
    inputIcon: {
        marginRight: 10,
    },
    input: {
        flex: 1,
        fontSize: 15,
        color: '#333',
    },
    row: {
        flexDirection: 'row',
        width: '100%',
    },
    imageUploadPlaceholder: {
        width: '100%',
        height: 150,
        backgroundColor: '#FAFAFA',
        borderRadius: 15,
        borderWidth: 2,
        borderColor: '#EFEFEF',
        borderStyle: 'dashed',
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 10,
    },
    uploadText: {
        fontSize: 16,
        fontWeight: 'bold',
        color: '#666',
        marginTop: 10,
    },
    uploadSubText: {
        fontSize: 12,
        color: '#999',
        marginTop: 4,
    },
    imageScroll: {
        marginTop: 15,
        marginBottom: 10,
    },
    imagePreviewContainer: {
        width: 100,
        height: 100,
        marginRight: 10,
        borderRadius: 10,
        overflow: 'hidden',
        position: 'relative',
        borderWidth: 1,
        borderColor: '#EFEFEF',
    },
    imagePreview: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
    },
    removeImageBtn: {
        position: 'absolute',
        top: 5,
        right: 5,
        backgroundColor: 'rgba(0,0,0,0.6)',
        width: 24,
        height: 24,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    footer: {
        padding: 20,
        borderTopWidth: 1,
        borderTopColor: '#F0F0F0',
    },
    nextBtn: {
        backgroundColor: THEME_BLUE,
        height: 55,
        borderRadius: 12,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
    },
    nextBtnText: {
        color: 'white',
        fontSize: 17,
        fontWeight: 'bold',
    },
    errorTextItem: {
        color: '#DC2626',
        textAlign: 'center',
        marginBottom: 10,
        fontWeight: '500',
        paddingHorizontal: 10,
    },
    amenitiesContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        marginBottom: 20,
        gap: 10,
    },
    amenityBadge: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: '#F5F5F5',
        borderWidth: 1,
        borderColor: '#EFEFEF',
    },
    amenityBadgeActive: {
        backgroundColor: THEME_BLUE,
        borderColor: THEME_BLUE,
    },
    amenityBadgeText: {
        fontSize: 13,
        color: '#666',
    },
    amenityBadgeTextActive: {
        color: 'white',
        fontWeight: 'bold',
    },
    uploadingOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.4)',
        justifyContent: 'center',
        alignItems: 'center',
        borderRadius: 10,
    },
    successBadge: {
        position: 'absolute',
        bottom: 5,
        left: 5,
        backgroundColor: 'white',
        borderRadius: 10,
        width: 20,
        height: 20,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.2,
        shadowRadius: 1,
        elevation: 1,
    },
    imageCountText: {
        fontSize: 12,
        color: '#666',
        marginBottom: 5,
        fontStyle: 'italic',
    },
    dropdownWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderWidth: 1.5,
        borderColor: '#EFEFEF',
        borderRadius: 12,
        paddingHorizontal: 12,
        height: 52,
        backgroundColor: '#FAFAFA',
        marginBottom: 10,
    },
    dropdownText: {
        fontSize: 15,
        color: '#333',
    },
    rowAlignCenter: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    radioItem: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    radioLabel: {
        fontSize: 15,
        color: '#333',
        marginLeft: 8,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.4)',
        justifyContent: 'flex-end',
    },
    subModalContainer: {
        backgroundColor: 'white',
        borderTopLeftRadius: 32,
        borderTopRightRadius: 32,
        maxHeight: '92%',
        paddingTop: 12,
    },
    modalHandle: {
        width: 48,
        height: 5,
        backgroundColor: '#E5E7EB',
        borderRadius: 3,
        alignSelf: 'center',
        marginBottom: 10,
    },
    modalHeader: {
        alignItems: 'center',
        marginBottom: 24,
    },
    iconCircle: {
        width: 64,
        height: 64,
        borderRadius: 32,
        backgroundColor: THEME_BLUE,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
        shadowColor: THEME_BLUE,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 5,
    },
    modalTitle: {
        fontSize: 26,
        fontWeight: '800',
        color: '#111827',
        textAlign: 'center',
        letterSpacing: -0.5,
    },
    modalSub: {
        fontSize: 15,
        color: '#6B7280',
        textAlign: 'center',
        marginTop: 12,
        lineHeight: 22,
        paddingHorizontal: 10,
    },
    currentListingCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'white',
        borderRadius: 16,
        padding: 12,
        marginBottom: 24,
        borderWidth: 1,
        borderColor: '#F3F4F6',
        marginHorizontal: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 2,
    },
    currentListingImg: {
        width: 60,
        height: 60,
        borderRadius: 10,
    },
    currentListingInfo: {
        flex: 1,
        marginLeft: 12,
    },
    currentListingLabel: {
        fontSize: 14,
        fontWeight: '700',
        color: '#111827',
    },
    currentListingTitle: {
        fontSize: 13,
        color: '#6B7280',
        marginTop: 2,
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 4,
    },
    statusBadgeText: {
        fontSize: 10,
        fontWeight: '800',
        color: '#10B981',
        marginLeft: 4,
    },
    listingCloseBtn: {
        padding: 4,
    },
    upgradeBtn: {
        backgroundColor: THEME_BLUE,
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 18,
        paddingHorizontal: 24,
        borderRadius: 16,
        marginBottom: 12,
        shadowColor: THEME_BLUE,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.25,
        shadowRadius: 12,
        elevation: 6,
    },
    upgradeBtnText: {
        color: 'white',
        fontSize: 17,
        fontWeight: '700',
    },
    deactivateSecondaryBtn: {
        backgroundColor: '#F3F4F6',
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 18,
        paddingHorizontal: 24,
        borderRadius: 16,
    },
    deactivateSecondaryBtnText: {
        color: '#374151',
        fontSize: 17,
        fontWeight: '700',
    },
    modalFooter: {
        marginTop: 40,
        paddingTop: 20,
        borderTopWidth: 1,
        borderTopColor: '#F3F4F6',
    },
    footerText: {
        fontSize: 12,
        color: '#9CA3AF',
        textAlign: 'center',
        lineHeight: 18,
    },
});
