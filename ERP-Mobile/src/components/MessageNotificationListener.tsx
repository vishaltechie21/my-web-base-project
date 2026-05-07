import React, { useEffect, useState, useRef } from 'react';
import { View, Text, StyleSheet, Animated, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../hooks/useAuth';
import { supabase } from '../config/supabase';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../context/ThemeContext';

export default function MessageNotificationListener() {
    const { user } = useAuth();
    const navigation = useNavigation<any>();
    const { colors } = useTheme();
    const [notification, setNotification] = useState<{title: string, body: string, chatId?: string} | null>(null);
    const translateY = useRef(new Animated.Value(-100)).current;
    
    const hideNotification = React.useCallback(() => {
        Animated.timing(translateY, {
            toValue: -150,
            duration: 300,
            useNativeDriver: true
        }).start(() => {
            setNotification(null);
        });
    }, [translateY]);

    const showNotification = React.useCallback((title: string, body: string, chatId?: string) => {
        setNotification({ title, body, chatId });
        Animated.spring(translateY, {
            toValue: 50,
            useNativeDriver: true,
            bounciness: 10
        }).start(() => {
            setTimeout(() => {
                hideNotification();
            }, 4000);
        });
    }, [translateY, hideNotification]);
    
    useEffect(() => {
        if (!user?.id) return;
        
        // Listen to NEW messages directly
        const channel = supabase
            .channel(`user_messages_direct:${user.id}`)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'messages' },
                async (payload) => {
                    const message = payload.new as any;
                    // Dont notify if we sent it
                    if (message.sender_id === user.id) return;
                    
                    // Verify if chat belongs to user
                    const { data: chat } = await supabase.from('chats').select('id, buyer_id, seller_id').eq('id', message.chat_id).single();
                    if (chat && (chat.buyer_id === user.id || chat.seller_id === user.id)) {
                        
                        // Fetch sender name
                        let senderName = 'New Message';
                        const { data: userData } = await supabase.from('users').select('name').eq('id', message.sender_id).single();
                        if (userData) {
                            senderName = userData.name;
                        } else {
                            const { data: clientData } = await supabase.from('clients').select('full_name').eq('id', message.sender_id).single();
                            if (clientData) senderName = clientData.full_name;
                        }

                        showNotification(senderName, message.content, chat.id);
                    }
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [user?.id, showNotification]);
    
    // Always render Animated.View, just hidden, so we don't need to re-mount it for animation
    
    return (
        <Animated.View style={[styles.container, { transform: [{ translateY }] }]}>
            {notification && (
                <TouchableOpacity 
                    style={[styles.toast, { backgroundColor: colors.cardBackground, borderColor: colors.primary }]}
                    activeOpacity={0.9}
                    onPress={() => {
                        hideNotification();
                        if (notification.chatId) {
                            navigation.navigate('inquiries');
                        }
                    }}
                >
                    <View style={[styles.iconBox, { backgroundColor: colors.primary }]}>
                        <Ionicons name="chatbubble" size={20} color={colors.white} />
                    </View>
                    <View style={styles.textContainer}>
                        <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>{notification.title}</Text>
                        <Text style={[styles.body, { color: colors.text + '90' }]} numberOfLines={2}>{notification.body}</Text>
                    </View>
                </TouchableOpacity>
            )}
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 9999,
        alignItems: 'center',
        paddingHorizontal: 20,
    },
    toast: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        width: '100%',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 10,
        elevation: 8,
    },
    iconBox: {
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    textContainer: {
        flex: 1,
    },
    title: {
        fontSize: 15,
        fontWeight: 'bold',
        marginBottom: 2,
    },
    body: {
        fontSize: 13,
    }
});
