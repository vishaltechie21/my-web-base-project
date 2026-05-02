import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, TextInput, FlatList, Image, ActivityIndicator, RefreshControl, Platform, StatusBar } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { vibrate } from '../utils/haptics';
import { useAuth } from '../hooks/useAuth';
import { ChatService, Chat } from '../services/chatService';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../context/ThemeContext';

// Use colors from theme instead of hardcoded constants

export default function InquiriesScreen({ navigation, route }: any) {
    const { propertyId } = route.params || {};
    const { user } = useAuth();
    const { colors, theme } = useTheme();
    const [activeTab, setActiveTab] = useState('All');
    const [chats, setChats] = useState<Chat[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [refreshing, setRefreshing] = useState(false);

    const loadChats = useCallback(async (showLoading = true) => {
        try {
            if (showLoading) setLoading(true);
            if (!user?.id) return;
            const data = await ChatService.getChats(user.id);
            setChats(data);
        } catch (error) {
            console.error('Error loading chats:', error);
        } finally {
            if (showLoading) setLoading(false);
        }
    }, [user?.id]);

    useFocusEffect(
        useCallback(() => {
            if (user?.id) {
                loadChats(true);
            }
        }, [user?.id, loadChats])
    );

    useEffect(() => {
        if (!user?.id) return;

        const unsubscribe = ChatService.subscribeToMessagesForUser(user.id, () => {
             // Reload chats when any message related to user comes in
             loadChats(false);
        });

        return () => {
            if (unsubscribe) unsubscribe();
        };
    }, [user?.id, loadChats]);

    const onRefresh = async () => {
        setRefreshing(true);
        await loadChats(false);
        setRefreshing(false);
    };

    const formatTime = (dateString?: string) => {
        if (!dateString) return '';
        const date = new Date(dateString);
        const now = new Date();
        const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
        
        if (diffDays === 0) {
            return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        } else if (diffDays === 1) {
            return 'Yesterday';
        } else if (diffDays < 7) {
            return date.toLocaleDateString([], { weekday: 'short' });
        } else {
            return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
        }
    };

    const getOtherParticipant = (chat: Chat) => {
        if (user?.id === chat.seller_id) {
            const buyer = chat.buyer;
            return {
                name: buyer?.name || buyer?.email || 'Buyer',
                avatar: buyer?.profile_image || 'https://i.pravatar.cc/150?u=' + chat.buyer_id
            };
        } else {
            const seller = chat.seller;
            return {
                name: seller?.name || seller?.email || 'Seller',
                avatar: seller?.profile_image || 'https://i.pravatar.cc/150?u=' + chat.seller_id
            };
        }
    };

    const filteredChats = chats.filter(chat => {
        if (propertyId && chat.property_id !== propertyId) return false;
        
        const other = getOtherParticipant(chat);
        const matchesSearch = 
            other.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
            (chat.property?.title && chat.property.title.toLowerCase().includes(searchQuery.toLowerCase()));
        
        if (!matchesSearch) return false;

        if (activeTab === 'Unread') {
            return chat.unread_count && chat.unread_count > 0;
        }

        return true;
    });

    const renderMessageItem = ({ item }: { item: Chat }) => {
        const otherParticipant = getOtherParticipant(item);
        const isUnread = (item.unread_count || 0) > 0;

        return (
            <TouchableOpacity 
                style={styles.messageItem}
                onPress={() => {
                    vibrate();
                    navigation.navigate('chatDetail', { 
                        chatId: item.id, 
                        name: otherParticipant.name, 
                        avatar: otherParticipant.avatar,
                        propertyId: item.property_id
                    });
                }}
            >
                <View style={[styles.avatarContainer, { backgroundColor: colors.border }]}>
                    <Image source={{ uri: otherParticipant.avatar }} style={styles.avatar} />
                    <View style={[styles.onlineDot, { backgroundColor: colors.success }]} />
                </View>
                <View style={styles.messageContent}>
                    <View style={styles.messageHeader}>
                        <Text style={[styles.nameText, { color: colors.text }]} numberOfLines={1}>{otherParticipant.name}</Text>
                        <Text style={[styles.timeText, isUnread && styles.timeTextUnread, isUnread && { color: colors.primary }]}>
                            {formatTime(item.last_message?.created_at || item.updated_at)}
                        </Text>
                    </View>
                    {item.property?.title && (
                        <Text style={[styles.propertyText, { color: colors.primary }]} numberOfLines={1}>{item.property.title}</Text>
                    )}
                    <View style={styles.messagePreviewRow}>
                        <Text style={[styles.messageText, isUnread && styles.messageTextUnread]} numberOfLines={1}>
                            {item.last_message?.content || 'Say hi!'}
                        </Text>
                        {isUnread && <View style={[styles.unreadBadge, { backgroundColor: colors.primary }]}>
                            <Text style={styles.unreadBadgeText}>{item.unread_count}</Text>
                        </View>}
                    </View>
                </View>
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} backgroundColor={colors.background} />
            {/* Header */}
            <View style={[styles.header, { backgroundColor: colors.background }]}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>{propertyId ? 'Property Inquiries' : 'Messages'}</Text>
                <TouchableOpacity style={styles.backBtn}>
                    <Ionicons name="ellipsis-vertical" size={24} color={colors.text} />
                </TouchableOpacity>
            </View>

            {/* Search Bar */}
            <View style={[styles.searchContainer, { backgroundColor: colors.cardBackground }]}>
                <Ionicons name="search-outline" size={20} color={colors.text + '90'} style={styles.searchIcon} />
                <TextInput
                    placeholder="Search conversations"
                    style={[styles.searchInput, { color: colors.text }]}
                    placeholderTextColor={colors.text + '90'}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                />
            </View>

            {/* Tabs */}
            <View style={[styles.tabsRow, { borderBottomColor: colors.border }]}>
                {['All', 'Unread'].map((tab) => (
                    <TouchableOpacity 
                        key={tab} 
                        style={[styles.tabBtn, activeTab === tab && styles.tabBtnActive, activeTab === tab && { borderBottomColor: colors.primary }]}
                        onPress={() => setActiveTab(tab)}
                    >
                        <Text style={[styles.tabText, { color: colors.text + '90' }, activeTab === tab && styles.tabTextActive, activeTab === tab && { color: colors.primary }]}>{tab}</Text>
                    </TouchableOpacity>
                ))}
            </View>

            {/* Main Content Area */}
            <View style={{ flex: 1 }}>
                {!user ? (
                    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 }}>
                        <Ionicons name="chatbubbles-outline" size={60} color={colors.border} style={{ marginBottom: 15 }} />
                        <Text style={{ color: colors.text, fontSize: 18, fontWeight: 'bold', marginBottom: 10 }}>Sign In Required</Text>
                        <Text style={{ color: colors.text + '90', fontSize: 15, textAlign: 'center', marginBottom: 20 }}>
                            Please sign in or create an account to view your messages and inquiries.
                        </Text>
                        <TouchableOpacity 
                            style={{ backgroundColor: colors.primary, paddingHorizontal: 24, paddingVertical: 12, borderRadius: 8 }}
                            onPress={() => navigation.navigate('roleSelection')}
                        >
                            <Text style={{ color: 'white', fontWeight: 'bold', fontSize: 16 }}>Sign Up</Text>
                        </TouchableOpacity>
                    </View>
                ) : loading ? (
                    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                        <ActivityIndicator size="large" color={colors.primary} />
                    </View>
                ) : filteredChats.length === 0 ? (
                    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                        <Ionicons name="chatbubbles-outline" size={60} color={colors.border} style={{ marginBottom: 15 }} />
                        <Text style={{ color: colors.text + '90', fontSize: 16 }}>No conversations found.</Text>
                    </View>
                ) : (
                    <FlatList
                        data={filteredChats}
                        keyExtractor={(item) => item.id}
                        renderItem={renderMessageItem}
                        contentContainerStyle={styles.listContent}
                        showsVerticalScrollIndicator={false}
                        ItemSeparatorComponent={() => <View style={[styles.separator, { backgroundColor: colors.border }]} />}
                        refreshControl={
                            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />
                        }
                    />
                )}
            </View>

            {/* Bottom Tab Bar matching Home.tsx structure */}
            <View style={[styles.bottomTab, { backgroundColor: colors.cardBackground, borderTopColor: colors.border }]}>
                <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); navigation.navigate('home'); }}>
                    <Ionicons name="home-outline" size={24} color={colors.text + '90'} />
                    <Text style={[styles.tabLabel, { color: colors.text + '90' }]}>Home</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); navigation.navigate('searchProperties'); }}>
                    <Ionicons name="search" size={24} color={colors.text + '90'} />
                    <Text style={[styles.tabLabel, { color: colors.text + '90' }]}>Search</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); navigation.navigate('savedProperties'); }}>
                    <Ionicons name="heart-outline" size={24} color={colors.text + '90'} />
                    <Text style={[styles.tabLabel, { color: colors.text + '90' }]}>Saved</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); }}>
                    <Ionicons name="chatbubbles" size={24} color={colors.primary} />
                    <Text style={[styles.tabLabel, { color: colors.primary }]}>Inquiries</Text>
                </TouchableOpacity>

                <TouchableOpacity style={styles.tabItem} onPress={() => { 
                    vibrate();
                    if (!user) {
                        navigation.navigate('roleSelection');
                        return;
                    }
                    navigation.navigate('profile'); 
                }}>
                    <Ionicons name="person-outline" size={24} color={colors.text + '90'} />
                    <Text style={[styles.tabLabel, { color: colors.text + '90' }]}>Profile</Text>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#FFF',
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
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
        fontWeight: '700',
        color: '#111',
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F5F6F8',
        marginHorizontal: 20,
        marginVertical: 10,
        paddingHorizontal: 15,
        height: 48,
        borderRadius: 12,
    },
    searchIcon: {
        marginRight: 10,
    },
    searchInput: {
        flex: 1,
        fontSize: 15,
        color: '#333',
    },
    tabsRow: {
        flexDirection: 'row',
        paddingHorizontal: 20,
        borderBottomWidth: 1,
        borderBottomColor: '#F0F0F0',
        marginBottom: 10,
    },
    tabBtn: {
        marginRight: 25,
        paddingVertical: 12,
        borderBottomWidth: 2,
        borderBottomColor: 'transparent',
    },
    tabBtnActive: {
    },
    tabText: {
        fontSize: 15,
        color: '#6B7280',
        fontWeight: '600',
    },
    tabTextActive: {
    },
    listContent: {
        paddingBottom: 100, // padding for bottom bar
    },
    messageItem: {
        flexDirection: 'row',
        paddingHorizontal: 20,
        paddingVertical: 15,
    },
    avatarContainer: {
        position: 'relative',
        marginRight: 15,
    },
    avatar: {
        width: 50,
        height: 50,
        borderRadius: 25,
    },
    onlineDot: {
        position: 'absolute',
        bottom: 0,
        right: 0,
        width: 14,
        height: 14,
        borderRadius: 7,
        borderWidth: 2,
        borderColor: '#FFF',
    },
    messageContent: {
        flex: 1,
        justifyContent: 'center',
    },
    messageHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 3,
    },
    nameText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#111',
        flex: 1,
        marginRight: 10,
    },
    timeText: {
        fontSize: 12,
        color: '#6B7280',
        fontWeight: '500',
    },
    timeTextUnread: {
        fontWeight: '600',
    },
    propertyText: {
        fontSize: 11,
        fontWeight: '700',
        letterSpacing: 0.5,
        marginBottom: 4,
    },
    messagePreviewRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    messageText: {
        fontSize: 14,
        color: '#6B7280',
        flex: 1,
        marginRight: 10,
    },
    messageTextUnread: {
        color: '#111827',
        fontWeight: '600',
    },
    unreadBadge: {
        minWidth: 20,
        height: 20,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 6,
    },
    unreadBadgeText: {
        color: '#FFF',
        fontSize: 10,
        fontWeight: 'bold',
    },
    separator: {
        height: 1,
        backgroundColor: '#F3F4F6',
        marginLeft: 85, // align with text
        marginRight: 20,
    },
    bottomTab: {
        flexDirection: 'row',
        height: 70,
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
