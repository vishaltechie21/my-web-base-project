import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    SafeAreaView,
    ScrollView,
    TextInput,
    StatusBar,
    Alert,
    ActivityIndicator,
    Platform
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { vibrate } from '../utils/haptics';
import { useAuth } from '../hooks/useAuth';
import { FeedbackService } from '../services/feedbackService';

const FEEDBACK_CATEGORIES = [
    { id: 'issue', icon: 'bug-outline' },
    { id: 'suggestion', icon: 'bulb-outline' },
    { id: 'appreciation', icon: 'thumbs-up-outline' },
];

export default function FeedbackScreen({ navigation }: any) {
    const { colors, theme } = useTheme();
    const { t, language, setLanguage } = useLanguage();
    const { user } = useAuth();
    
    const [rating, setRating] = useState(0);
    const [category, setCategory] = useState('suggestion');
    const [comments, setComments] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [stats, setStats] = useState<any>(null);

    useEffect(() => {
        loadStats();
    }, []);

    const loadStats = async () => {
        const data = await FeedbackService.getFeedbackStats();
        setStats(data);
    };

    const toggleLanguage = () => {
        vibrate();
        setLanguage(language === 'en' ? 'hi' : 'en');
    };

    const handleSubmit = async () => {
        if (rating === 0) {
            Alert.alert(t('appFeedback'), 'Please select a rating');
            return;
        }
        if (!comments.trim()) {
            Alert.alert(t('appFeedback'), 'Please provide your comments');
            return;
        }

        if (!user) {
            Alert.alert(t('loginRequired'), t('pleaseLoginToFeedback'));
            return;
        }

        vibrate();
        setSubmitting(true);
        try {
            await FeedbackService.submitFeedback({
                sender_id: user.id,
                sender_type: user.role === 'owner' || user.role === 'buyer' ? 'client' : 'user',
                organization_id: user.organization_id || undefined,
                title: `ERP Feedback: ${category.charAt(0).toUpperCase() + category.slice(1)}`,
                description: comments,
                type: category as any,
                rating: rating,
                priority: 'medium',
                metadata: {
                    browser: 'Mobile App',
                    language: language,
                    source: 'ERP',
                    app_version: '2.4.12'
                }
            });
            Alert.alert(t('successMessage'));
            setRating(0);
            setComments('');
            loadStats();
        } catch (error) {
            console.error('Submission error:', error);
            Alert.alert(t('errorMessage'));
        } finally {
            setSubmitting(false);
        }
    };

    const renderStars = () => {
        return (
            <View style={styles.starContainer}>
                {[1, 2, 3, 4, 5].map((star) => (
                    <TouchableOpacity key={star} onPress={() => { vibrate(); setRating(star); }}>
                        <Ionicons 
                            name={star <= rating ? "star" : "star-outline"} 
                            size={40} 
                            color={star <= rating ? "#F6AD55" : colors.subText} 
                        />
                    </TouchableOpacity>
                ))}
            </View>
        );
    };

    return (
        <View style={[styles.container, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />
            <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
                {/* Header */}
                <View style={[styles.header, { borderBottomColor: colors.border, marginTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 }]}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="close" size={28} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>{t('appFeedback')}</Text>
                <TouchableOpacity onPress={toggleLanguage} style={[styles.langBtn, { backgroundColor: colors.primary + '15' }]}>
                    <Text style={[styles.langText, { color: colors.primary }]}>{language === 'en' ? 'हिंदी' : 'EN'}</Text>
                </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                {/* Experience Card */}
                <View style={[styles.experienceCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                    <Text style={[styles.experienceTitle, { color: colors.text }]}>{t('howWasExperience')}</Text>
                    
                    {renderStars()}
                    
                    {stats && (
                        <View style={styles.statsContainer}>
                            <Text style={[styles.statsRating, { color: colors.text }]}>{stats.average} / 5.0 Rating</Text>
                            <View style={styles.divider} />
                            {[5, 4, 3].map((num) => (
                                <View key={num} style={styles.statRow}>
                                    <Text style={[styles.statNum, { color: colors.text }]}>{num}</Text>
                                    <View style={[styles.progressBarContainer, { backgroundColor: colors.background }]}>
                                        <View 
                                            style={[
                                                styles.progressBar, 
                                                { 
                                                    backgroundColor: colors.primary, 
                                                    width: `${(stats.counts[num] / (stats.total || 1)) * 100}%` 
                                                }
                                            ]} 
                                        />
                                    </View>
                                    <Text style={[styles.statPerc, { color: colors.subText }]}>
                                        {Math.round((stats.counts[num] / (stats.total || 1)) * 100)}%
                                    </Text>
                                </View>
                            ))}
                        </View>
                    )}
                </View>

                {/* Category Selection */}
                <View style={styles.section}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('feedbackCategory')}</Text>
                    <View style={styles.categoryRow}>
                        {FEEDBACK_CATEGORIES.map((cat) => {
                            const isSelected = category === cat.id;
                            return (
                                <TouchableOpacity 
                                    key={cat.id} 
                                    style={[
                                        styles.categoryChip, 
                                        { backgroundColor: isSelected ? colors.primary : colors.cardBackground, borderColor: isSelected ? colors.primary : colors.border }
                                    ]}
                                    onPress={() => { vibrate(); setCategory(cat.id); }}
                                >
                                    <Ionicons name={cat.icon as any} size={18} color={isSelected ? '#FFF' : colors.text} />
                                    <Text style={[styles.categoryText, { color: isSelected ? '#FFF' : colors.text }]}>{t(cat.id)}</Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>

                {/* Comments Section */}
                <View style={styles.section}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                        <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>{t('additionalComments')}</Text>
                        <Text style={{ fontSize: 12, color: colors.subText }}>{comments.length}/1000</Text>
                    </View>
                    <View style={[styles.textAreaContainer, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                        <TextInput
                            multiline
                            numberOfLines={6}
                            placeholder={t('commentPlaceholder')}
                            placeholderTextColor={colors.subText}
                            style={[styles.textArea, { color: colors.text }]}
                            textAlignVertical="top"
                            value={comments}
                            onChangeText={setComments}
                            maxLength={1000}
                        />
                    </View>
                </View>

                {/* Screenshots Section */}
                <View style={styles.section}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('screenshots')}</Text>
                    <View style={styles.uploadRow}>
                        <TouchableOpacity style={[styles.uploadBox, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                            <Ionicons name="camera-outline" size={24} color={colors.subText} />
                            <Text style={[styles.uploadText, { color: colors.subText }]}>{t('upload')}</Text>
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Submit Button */}
                <TouchableOpacity 
                    style={[styles.submitBtn, { backgroundColor: colors.primary }]} 
                    onPress={handleSubmit}
                    disabled={submitting}
                >
                    {submitting ? (
                        <ActivityIndicator color="#FFF" />
                    ) : (
                        <Text style={styles.submitBtnText}>{t('submitFeedback')}</Text>
                    )}
                </TouchableOpacity>
            </ScrollView>

            {/* Bottom Menu Bar - Keep consistent */}
            <View style={[styles.bottomTab, { backgroundColor: colors.cardBackground, borderTopColor: colors.border }]}>
                <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('home')}>
                    <Ionicons name="home-outline" size={24} color={colors.subText} />
                    <Text style={[styles.tabLabel, { color: colors.subText }]}>Home</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('searchProperties')}>
                    <Ionicons name="search-outline" size={24} color={colors.subText} />
                    <Text style={[styles.tabLabel, { color: colors.subText }]}>Search</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('savedProperties')}>
                    <Ionicons name="heart-outline" size={24} color={colors.subText} />
                    <Text style={[styles.tabLabel, { color: colors.subText }]}>Saved</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.tabItem}>
                    <Ionicons name="chatbubble" size={26} color={colors.primary} />
                    <Text style={[styles.tabLabel, { color: colors.primary }]}>Feedback</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('profile')}>
                    <Ionicons name="person-outline" size={24} color={colors.subText} />
                    <Text style={[styles.tabLabel, { color: colors.subText }]}>Profile</Text>
                </TouchableOpacity>
            </View>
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
        padding: 20,
        paddingBottom: 100,
    },
    experienceCard: {
        padding: 24,
        borderRadius: 24,
        borderWidth: 1,
        alignItems: 'center',
        marginBottom: 24,
    },
    experienceTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        marginBottom: 20,
    },
    starContainer: {
        flexDirection: 'row',
        justifyContent: 'center',
        width: '100%',
        marginBottom: 20,
    },
    statsContainer: {
        width: '100%',
        marginTop: 10,
    },
    statsRating: {
        fontSize: 15,
        fontWeight: '600',
        textAlign: 'center',
        marginBottom: 16,
    },
    divider: {
        height: 1,
        backgroundColor: '#E2E8F0',
        width: '100%',
        marginBottom: 16,
    },
    statRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 10,
    },
    statNum: {
        width: 15,
        fontSize: 14,
        fontWeight: 'bold',
    },
    progressBarContainer: {
        flex: 1,
        height: 8,
        borderRadius: 4,
        marginHorizontal: 15,
        overflow: 'hidden',
    },
    progressBar: {
        height: '100%',
        borderRadius: 4,
    },
    statPerc: {
        width: 35,
        fontSize: 12,
        fontWeight: '600',
        textAlign: 'right',
    },
    section: {
        marginBottom: 24,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        marginBottom: 16,
    },
    categoryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    categoryChip: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 12,
        borderWidth: 1,
        width: '31%',
        justifyContent: 'center',
    },
    categoryText: {
        fontSize: 13,
        fontWeight: 'bold',
        marginLeft: 6,
    },
    textAreaContainer: {
        borderRadius: 16,
        borderWidth: 1,
        padding: 16,
    },
    textArea: {
        fontSize: 15,
        minHeight: 120,
    },
    uploadRow: {
        flexDirection: 'row',
    },
    uploadBox: {
        width: 80,
        height: 80,
        borderRadius: 16,
        borderWidth: 2,
        borderStyle: 'dashed',
        justifyContent: 'center',
        alignItems: 'center',
    },
    uploadText: {
        fontSize: 11,
        marginTop: 4,
        fontWeight: 'bold',
    },
    submitBtn: {
        height: 56,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 8,
        shadowColor: '#3182CE',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 10,
        elevation: 5,
    },
    submitBtnText: {
        color: '#FFF',
        fontSize: 18,
        fontWeight: 'bold',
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
});
