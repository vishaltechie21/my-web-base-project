import React, { useState } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, TextInput, ScrollView, Platform, Image, KeyboardAvoidingView, ActivityIndicator, StatusBar } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useAuth } from '../hooks/useAuth';
import { vibrate } from '../utils/haptics';
import { UserService } from '../services/userService';
import { UploadService } from '../services/uploadService';


export default function EditProfileScreen({ navigation }: any) {
    const { user, refreshUser } = useAuth();
    const [name, setName] = useState(user?.name || (user as any)?.full_name || '');
    const [email, setEmail] = useState(user?.email || '');
    const [phone, setPhone] = useState(user?.phone || '');
    const [city, setCity] = useState(user?.city || (user as any)?.preferred_city || '');
    const [budget, setBudget] = useState(user?.budget || (user as any)?.budget_range || '');
    const [profileImage, setProfileImage] = useState(user?.profile_image || null);
    const [saving, setSaving] = useState(false);
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});

    // Sync state with user data when it becomes available
    React.useEffect(() => {
        if (user) {
            setName(user.name || (user as any).full_name || '');
            setEmail(user.email || '');
            setPhone(user.phone || '');
            setCity(user.city || (user as any).preferred_city || '');
            setBudget(user.budget || (user as any).budget_range || '');
            if (user.profile_image) setProfileImage(user.profile_image);
        }
    }, [user]);

    const pickImage = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.7,
            base64: false
        });

        if (!result.canceled && result.assets[0]?.uri) {
            setProfileImage(result.assets[0].uri);
        }
    };

    const handleSave = async () => {
        if (!user) return;
        
        const errors: Record<string, string> = {};
        if (!name.trim()) errors.name = 'Name is required';
        if (!email.trim() || !email.includes('@')) errors.email = 'Valid email is required';
        if (!phone.trim() || phone.length < 10) errors.phone = 'Valid 10-digit phone is required';
        
        setFormErrors(errors);
        if (Object.keys(errors).length > 0) {
            vibrate();
            return;
        }

        try {
            setSaving(true);
            vibrate();
            
            let finalImageUrl = profileImage;
            
            // If image is a local URI, upload to Cloudinary first
            if (profileImage && !profileImage.startsWith('http')) {
                finalImageUrl = await UploadService.uploadFile(profileImage, 'profile_images');
            }
            
            await UserService.updateProfile(user.id, user.role, {
                name,
                email,
                phone,
                city,
                budget,
                profile_image: finalImageUrl
            });
            
            // Refresh local auth context
            if (refreshUser) await refreshUser();

            alert('Profile updated successfully!');
            navigation.goBack();
        } catch (error: any) {
            console.error('Error updating profile:', error);
            alert('Failed to update profile: ' + error.message);
        } finally {
            setSaving(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                        <Ionicons name="chevron-back" size={28} color="#333" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Edit Profile</Text>
                    <View style={{ width: 44 }} />
                </View>

                <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                    <View style={styles.imageContainer}>
                        {profileImage ? (
                            <Image source={{ uri: profileImage }} style={styles.profileImage} />
                        ) : (
                            <View style={styles.imagePlaceholder}>
                                <Text style={styles.placeholderText}>{name?.charAt(0)?.toUpperCase() || 'U'}</Text>
                            </View>
                        )}
                        <TouchableOpacity style={styles.cameraBtn} onPress={pickImage}>
                            <Ionicons name="camera" size={18} color="white" />
                        </TouchableOpacity>
                    </View>

                    <Text style={styles.sectionTitle}>Basic Information</Text>
                    
                    <View style={styles.labelRow}>
                        <Text style={styles.label}>Full Name</Text>
                        <Text style={styles.charCount}>{name.length}/50</Text>
                    </View>
                    <TextInput 
                        style={[styles.input, formErrors.name && { borderColor: '#EF4444' }]} 
                        value={name} 
                        onChangeText={(v) => {
                            setName(v);
                            if (formErrors.name) setFormErrors(prev => ({ ...prev, name: '' }));
                        }} 
                        placeholder="Enter your full name" 
                        maxLength={50}
                    />
                    {!!formErrors.name && <Text style={styles.errorText}>{formErrors.name}</Text>}

                    <View style={styles.labelRow}>
                        <Text style={styles.label}>Email Address</Text>
                        <Text style={styles.charCount}>{email.length}/100</Text>
                    </View>
                    <TextInput 
                        style={[styles.input, formErrors.email && { borderColor: '#EF4444' }]} 
                        value={email} 
                        onChangeText={(v) => {
                            setEmail(v);
                            if (formErrors.email) setFormErrors(prev => ({ ...prev, email: '' }));
                        }} 
                        keyboardType="email-address" 
                        placeholder="Enter your email" 
                        maxLength={100}
                    />
                    {!!formErrors.email && <Text style={styles.errorText}>{formErrors.email}</Text>}

                    <View style={styles.labelRow}>
                        <Text style={styles.label}>Phone Number</Text>
                        <Text style={styles.charCount}>{phone.length}/10</Text>
                    </View>
                    <TextInput 
                        style={[styles.input, formErrors.phone && { borderColor: '#EF4444' }]} 
                        value={phone} 
                        onChangeText={(v) => {
                            setPhone(v.replace(/[^0-9]/g, ''));
                            if (formErrors.phone) setFormErrors(prev => ({ ...prev, phone: '' }));
                        }} 
                        keyboardType="phone-pad" 
                        placeholder="Enter your phone number" 
                        maxLength={10}
                    />
                    {!!formErrors.phone && <Text style={styles.errorText}>{formErrors.phone}</Text>}

                    <Text style={styles.sectionTitle}>Buying Preferences</Text>

                    <View style={styles.labelRow}>
                        <Text style={styles.label}>City</Text>
                        <Text style={styles.charCount}>{city.length}/50</Text>
                    </View>
                    <TextInput style={styles.input} value={city} onChangeText={setCity} placeholder="e.g. San Francisco, CA" maxLength={50} />

                    <View style={styles.labelRow}>
                        <Text style={styles.label}>Budget</Text>
                        <Text style={styles.charCount}>{budget.length}/20</Text>
                    </View>
                    <TextInput style={styles.input} value={budget} onChangeText={setBudget} placeholder="e.g. ₹10L - ₹50L" maxLength={20} />

                    <TouchableOpacity 
                        style={[styles.saveBtn, saving && { opacity: 0.7 }]} 
                        onPress={handleSave}
                        disabled={saving}
                    >
                        {saving ? (
                            <ActivityIndicator color="white" />
                        ) : (
                            <Text style={styles.saveText}>Save Changes</Text>
                        )}
                    </TouchableOpacity>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: 'white', paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 15, height: 60, borderBottomWidth: 1, borderBottomColor: '#EEE' },
    backBtn: { width: 44, height: 44, justifyContent: 'center' },
    headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#111' },
    content: { padding: 20 },
    imageContainer: { alignSelf: 'center', marginVertical: 20, position: 'relative' },
    profileImage: { width: 110, height: 110, borderRadius: 55 },
    imagePlaceholder: { width: 110, height: 110, borderRadius: 55, backgroundColor: '#BDC3C7', justifyContent: 'center', alignItems: 'center' },
    placeholderText: { fontSize: 40, color: 'white', fontWeight: 'bold' },
    cameraBtn: { position: 'absolute', bottom: 0, right: 0, backgroundColor: '#20B1A9', width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center', borderWidth: 3, borderColor: 'white' },
    sectionTitle: { fontSize: 14, fontWeight: '700', color: '#999', marginTop: 15, marginBottom: 15, letterSpacing: 1, textTransform: 'uppercase' },
    label: { fontSize: 14, color: '#444', fontWeight: '600' },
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
        marginTop: -15,
        marginBottom: 15,
    },
    input: { height: 50, backgroundColor: '#F8F9FA', borderRadius: 10, paddingHorizontal: 15, fontSize: 16, marginBottom: 20, borderWidth: 1, borderColor: '#EEE', color: '#333' },
    saveBtn: { backgroundColor: '#20B1A9', height: 55, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginTop: 20, marginBottom: 40 },
    saveText: { color: 'white', fontSize: 16, fontWeight: 'bold' },
});
