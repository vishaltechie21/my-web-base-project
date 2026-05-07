import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    SafeAreaView,
    ScrollView,
    TextInput,
    StatusBar,
    Platform,
    Alert, 
    Modal, 
    ActivityIndicator
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { vibrate } from '../utils/haptics';
import { useAuth } from '../hooks/useAuth';
import { FeedbackService } from '../services/feedbackService';

const CATEGORIES = [
    { id: 'account', icon: 'account-circle-outline', color: '#EBF4FF', iconColor: '#3182CE' },
    { id: 'payments', icon: 'cash-multiple', color: '#F0FFF4', iconColor: '#38A169' },
    { id: 'listings', icon: 'home-city-outline', color: '#FFF5F5', iconColor: '#E53E3E' },
    { id: 'technical', icon: 'hammer-wrench', color: '#FAF5FF', iconColor: '#805AD5' },
];

export default function SupportHelpScreen({ navigation }: any) {
    const { colors, theme } = useTheme();
    const { t, language, setLanguage } = useLanguage();
    const { user } = useAuth();
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState<any>(null);
    const [isTicketModalVisible, setTicketModalVisible] = useState(false);
    const [ticketDescription, setTicketDescription] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const toggleLanguage = () => {
        vibrate();
        setLanguage(language === 'en' ? 'hi' : 'en');
    };

    const handleCategoryPress = (cat: any) => {
        vibrate();
        setSelectedCategory(cat);
        setTicketModalVisible(true);
        // Automated prompt
        setTicketDescription(`I am facing an issue with my ${cat.id}. \n\nDetails: `);
    };

    const handleRaiseTicket = async () => {
        if (!user) {
            Alert.alert(t('loginRequired'), t('pleaseLoginToFeedback'));
            return;
        }

        if (!ticketDescription.trim() || ticketDescription.length < 20) {
            Alert.alert('Details Required', 'Please provide more details about your issue.');
            return;
        }

        setIsSubmitting(true);
        try {
            await FeedbackService.submitFeedback({
                sender_id: user.id,
                sender_type: user.role === 'owner' || user.role === 'buyer' ? 'client' : 'user',
                organization_id: user.organization_id || undefined,
                title: `${selectedCategory?.id.toUpperCase()} Support Ticket`,
                description: ticketDescription,
                type: 'issue',
                priority: 'medium',
                metadata: {
                    source: 'SUPPORT_SCREEN',
                    category: selectedCategory?.id,
                    app_version: '2.4.12'
                }
            });
            Alert.alert('Ticket Created', 'Your support ticket has been created. Our team will contact you soon.');
            setTicketModalVisible(false);
            setTicketDescription('');
        } catch (error) {
            console.error('Ticket creation error:', error);
            Alert.alert('Error', 'Failed to create ticket. Please try again.');
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
            <SafeAreaView style={styles.safeArea}>
            
            {/* Header */}
            <View style={[styles.header, { borderBottomColor: colors.border, marginTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 }]}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>{t('supportHelp')}</Text>
                <TouchableOpacity onPress={toggleLanguage} style={[styles.langBtn, { backgroundColor: colors.primary + '15' }]}>
                    <Text style={[styles.langText, { color: colors.primary }]}>{language === 'en' ? 'हिंदी' : 'EN'}</Text>
                </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                {/* Hero Section */}
                <View style={styles.heroSection}>
                    <Text style={[styles.heroTitle, { color: colors.text }]}>{t('howCanWeHelp')}</Text>
                    <Text style={[styles.heroSubtitle, { color: colors.subText }]}>
                        Search our knowledge base or browse categories below.
                    </Text>

                    {/* Search Bar */}
                    <View style={[styles.searchContainer, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                        <Ionicons name="search-outline" size={20} color={colors.subText} />
                        <TextInput
                            placeholder={t('searchFaqs')}
                            placeholderTextColor={colors.subText}
                            style={[styles.searchInput, { color: colors.text }]}
                            value={searchQuery}
                            onChangeText={setSearchQuery}
                        />
                    </View>
                </View>

                {/* Categories */}
                <View style={styles.sectionHeader}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('categories')}</Text>
                    <TouchableOpacity>
                        <Text style={[styles.viewAll, { color: colors.primary }]}>{t('viewAll')}</Text>
                    </TouchableOpacity>
                </View>

                <View style={styles.categoriesGrid}>
                    {CATEGORIES.map((cat) => (
                        <TouchableOpacity 
                            key={cat.id} 
                            style={[styles.categoryCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                            onPress={() => handleCategoryPress(cat)}
                        >
                            <View style={[styles.iconContainer, { backgroundColor: cat.color }]}>
                                <MaterialCommunityIcons name={cat.icon as any} size={28} color={cat.iconColor} />
                            </View>
                            <Text style={[styles.catName, { color: colors.text }]}>{t(cat.id)}</Text>
                            <Text style={[styles.catDesc, { color: colors.subText }]} numberOfLines={2}>
                                {t(`${cat.id}Desc`)}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </View>

                {/* Still Need Help */}
                <View style={styles.helpSection}>
                    <Text style={[styles.helpTitle, { color: colors.text }]}>{t('stillNeedHelp')}</Text>
                    
                    <TouchableOpacity 
                        style={[styles.helpBtn, { backgroundColor: colors.primary }]}
                        onPress={() => { vibrate(); navigation.navigate('inquiries'); }}
                    >
                        <Ionicons name="chatbubble-ellipses" size={22} color="#FFF" />
                        <Text style={styles.helpBtnText}>{t('liveChatSupport')}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity 
                        style={[styles.helpBtnOutline, { borderColor: colors.primary }]}
                        onPress={() => vibrate()}
                    >
                        <Ionicons name="mail-outline" size={22} color={colors.primary} />
                        <Text style={[styles.helpBtnTextOutline, { color: colors.primary }]}>{t('emailSupport')}</Text>
                    </TouchableOpacity>

                    <Text style={[styles.responseTime, { color: colors.subText }]}>{t('avgResponseTime')}</Text>
                </View>
            </ScrollView>

            {/* Ticket Modal */}
            <Modal
                visible={isTicketModalVisible}
                transparent
                animationType="slide"
                onRequestClose={() => setTicketModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
                        <View style={styles.modalHeader}>
                            <View style={styles.assistantTitleContainer}>
                                <View style={[styles.aiBadge, { backgroundColor: colors.primary }]}>
                                    <Ionicons name="sparkles" size={12} color="#FFF" />
                                </View>
                                <View>
                                    <Text style={[styles.modalTitle, { color: colors.text }]}>Support Assistant</Text>
                                    <Text style={[styles.modalStatus, { color: colors.success }]}>Online | Automated</Text>
                                </View>
                            </View>
                            <TouchableOpacity onPress={() => setTicketModalVisible(false)} style={styles.closeBtn}>
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>
                        
                        <View style={[styles.aiBubble, { backgroundColor: colors.background + '80' }]}>
                            <Text style={[styles.aiText, { color: colors.text }]}>
                                {language === 'en' 
                                    ? `Hi! I noticed you have a question about ${t(selectedCategory?.id)}. How can I help?`
                                    : `नमस्ते! मैंने देखा कि आपके पास ${t(selectedCategory?.id)} के बारे में एक प्रश्न है। मैं आपकी क्या सहायता कर सकता हूँ?`}
                            </Text>
                        </View>
                        
                        <View style={[styles.ticketInputContainer, { borderColor: colors.border }]}>
                            <TextInput
                                multiline
                                numberOfLines={6}
                                style={[styles.ticketInput, { color: colors.text }]}
                                value={ticketDescription}
                                onChangeText={setTicketDescription}
                                placeholder="Describe your issue here..."
                                placeholderTextColor={colors.subText}
                                textAlignVertical="top"
                            />
                        </View>

                        <TouchableOpacity 
                            style={[styles.raiseBtn, { backgroundColor: colors.primary }]}
                            onPress={handleRaiseTicket}
                            disabled={isSubmitting}
                        >
                            {isSubmitting ? (
                                <ActivityIndicator color="#FFF" />
                            ) : (
                                <Text style={styles.raiseBtnText}>Raise Ticket</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
            </SafeAreaView>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    safeArea: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
    },
    backBtn: {
        padding: 4,
    },
    headerTitle: {
        flex: 1,
        fontSize: 18,
        fontWeight: 'bold',
        textAlign: 'center',
        marginRight: 40,
    },
    langBtn: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 15,
        position: 'absolute',
        right: 16,
    },
    langText: {
        fontSize: 12,
        fontWeight: 'bold',
    },
    scrollContent: {
        paddingBottom: 100,
    },
    heroSection: {
        padding: 24,
        paddingTop: 32,
    },
    heroTitle: {
        fontSize: 28,
        fontWeight: '800',
        marginBottom: 12,
    },
    heroSubtitle: {
        fontSize: 16,
        lineHeight: 24,
        marginBottom: 24,
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        height: 56,
        borderRadius: 16,
        borderWidth: 1,
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.05,
                shadowRadius: 10,
            },
            android: {
                elevation: 2,
            },
        }),
    },
    searchInput: {
        flex: 1,
        marginLeft: 12,
        fontSize: 16,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 24,
        marginBottom: 16,
    },
    sectionTitle: {
        fontSize: 20,
        fontWeight: 'bold',
    },
    viewAll: {
        fontSize: 14,
        fontWeight: '600',
    },
    categoriesGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        paddingHorizontal: 16,
        justifyContent: 'space-between',
    },
    categoryCard: {
        width: '48%',
        padding: 20,
        borderRadius: 20,
        marginBottom: 16,
        borderWidth: 1,
    },
    iconContainer: {
        width: 50,
        height: 50,
        borderRadius: 15,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    catName: {
        fontSize: 16,
        fontWeight: 'bold',
        marginBottom: 6,
    },
    catDesc: {
        fontSize: 13,
        lineHeight: 18,
    },
    helpSection: {
        padding: 24,
        alignItems: 'center',
        marginTop: 16,
    },
    helpTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        marginBottom: 24,
    },
    helpBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: 56,
        borderRadius: 16,
        marginBottom: 16,
        shadowColor: '#3182CE',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 12,
        elevation: 6,
    },
    helpBtnText: {
        color: '#FFF',
        fontSize: 16,
        fontWeight: 'bold',
        marginLeft: 12,
    },
    helpBtnOutline: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: 56,
        borderRadius: 16,
        borderWidth: 2,
        marginBottom: 16,
    },
    helpBtnTextOutline: {
        fontSize: 16,
        fontWeight: 'bold',
        marginLeft: 12,
    },
    responseTime: {
        fontSize: 14,
        marginTop: 8,
    },
    bottomTab: {
        flexDirection: 'row',
        height: 70,
        borderTopWidth: 1,
        paddingHorizontal: 10,
        alignItems: 'center',
        justifyContent: 'space-around',
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
    },
    tabItem: {
        alignItems: 'center',
        justifyContent: 'center',
        flex: 1,
    },
    tabLabel: {
        fontSize: 10,
        marginTop: 4,
        fontWeight: '600',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        borderTopLeftRadius: 30,
        borderTopRightRadius: 30,
        padding: 24,
        paddingBottom: 40,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    modalStatus: {
        fontSize: 11,
        fontWeight: '500',
    },
    assistantTitleContainer: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    aiBadge: {
        width: 24,
        height: 24,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 10,
    },
    aiBubble: {
        padding: 16,
        borderRadius: 20,
        borderBottomLeftRadius: 4,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: 'rgba(0,0,0,0.05)',
    },
    aiText: {
        fontSize: 14,
        lineHeight: 20,
    },
    modalLabel: {
        fontSize: 14,
        marginBottom: 16,
    },
    closeBtn: {
        padding: 5,
    },
    ticketInputContainer: {
        borderWidth: 1,
        borderRadius: 16,
        padding: 12,
        marginBottom: 24,
    },
    ticketInput: {
        height: 120,
        fontSize: 15,
    },
    raiseBtn: {
        height: 56,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
    },
    raiseBtnText: {
        color: '#FFF',
        fontSize: 18,
        fontWeight: 'bold',
    }
});
