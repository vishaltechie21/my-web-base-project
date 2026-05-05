import React, { useState, useEffect, useRef } from 'react';
import { 
    View, 
    Text, 
    StyleSheet, 
    SafeAreaView, 
    TouchableOpacity, 
    TextInput, 
    ScrollView, 
    Image, 
    KeyboardAvoidingView, 
    Platform, 
    Dimensions, 
    ActivityIndicator, 
    Keyboard, 
    StatusBar,
    Modal,
    TouchableWithoutFeedback,
    Alert
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { vibrate } from '../utils/haptics';
import { ChatService, Message } from '../services/chatService';
import { PropertyService, PropertyData } from '../services/propertyService';
import { FinancialService } from '../services/financialService';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../context/ThemeContext';

const { width } = Dimensions.get('window');

export default function ChatDetailScreen({ navigation, route }: any) {
    const { colors, theme } = useTheme();
    const { user } = useAuth();
    const [message, setMessage] = useState('');
    const [messages, setMessages] = useState<Message[]>([]);
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const [isKeyboardVisible, setKeyboardVisible] = useState(false);
    
    // Property related state
    const [property, setProperty] = useState<PropertyData | null>(null);
    const [chat, setChat] = useState<any>(null);
    const [showOfferModal, setShowOfferModal] = useState(false);
    const [showSoldModal, setShowSoldModal] = useState(false);
    
    // Offer Form
    const [offerPrice, setOfferPrice] = useState('');
    const [closingDate, setClosingDate] = useState(() => {
        const date = new Date();
        date.setDate(date.getDate() + 30);
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
    });
    const [offerMessage, setOfferMessage] = useState('');
    const [submittingOffer, setSubmittingOffer] = useState(false);

    // Sold Form
    const [soldPrice, setSoldPrice] = useState('');
    const [submittingSold, setSubmittingSold] = useState(false);
    
    // Parameters could be either an existing chatId, or (propertyId, otherParticipantId) to create/get one
    const { chatId, propertyId, sellerId, name, avatar } = route.params;
    
    const [activeChatId, setActiveChatId] = useState<string | null>(chatId || null);
    const scrollViewRef = useRef<ScrollView>(null);

    const chatName = name || chat?.buyer?.name || chat?.seller?.name || 'User';
    
    // Use a consistent seed for avatars based on the actual participant's ID
    const getAvatarUrl = (id: string, customAvatar?: string) => {
        if (customAvatar) return customAvatar;
        return `https://i.pravatar.cc/150?u=${id}`;
    };

    const otherParticipantId = user?.id === chat?.buyer_id ? chat?.seller_id : chat?.buyer_id;
    const participantAvatar = getAvatarUrl(String(otherParticipantId || 'other'), avatar || chat?.buyer?.profile_image || chat?.seller?.profile_image);
    const myAvatar = getAvatarUrl(user?.id || 'me', user?.profile_image ?? undefined);

    useEffect(() => {
        const keyboardDidShowListener = Keyboard.addListener(
            'keyboardDidShow',
            () => setKeyboardVisible(true)
        );
        const keyboardDidHideListener = Keyboard.addListener(
            'keyboardDidHide',
            () => setKeyboardVisible(false)
        );

        return () => {
            keyboardDidHideListener.remove();
            keyboardDidShowListener.remove();
        };
    }, []);

    useEffect(() => {
        let unsubscribe: (() => void) | undefined;
        
        const initChat = async () => {
            if (!user) return; 

            try {
                setLoading(true);
                let id = activeChatId;

                // Fetch property details if propertyId is provided
                if (propertyId) {
                    const allProps = await PropertyService.getProperties();
                    const currentProp = allProps.find(p => p.id === propertyId);
                    if (currentProp) {
                        setProperty(currentProp);
                        setOfferPrice(currentProp.price?.toString() || '');
                    }
                }

                if (!id && propertyId && sellerId) {
                    const newChat = await ChatService.createOrGetChat(propertyId, user.id, sellerId);
                    id = newChat.id;
                    setActiveChatId(id);
                }

                if (id) {
                    try {
                        const chatData = await ChatService.getChatDetails(id);
                        setChat(chatData);
                        if (chatData.property) setProperty(chatData.property);
                        
                        const msgs = await ChatService.getMessages(id);
                        setMessages(msgs);
                        await ChatService.markMessagesAsRead(id, user.id);
                        
                        unsubscribe = ChatService.subscribeToMessages(id, (payload) => {
                            const newMessage = payload.new as Message;
                            setMessages(prev => {
                                if (prev.find(m => m.id === newMessage.id)) return prev;
                                return [...prev, newMessage];
                            });
                            if (newMessage.sender_id !== user.id) {
                                ChatService.markMessagesAsRead(id, user.id);
                            }
                        });
                    } catch (chatError) {
                        console.error('Failed to setup chat:', chatError);
                    }
                }
            } catch (error) {
                console.error('Failed to setup chat:', error);
            } finally {
                setLoading(false);
            }
        };

        initChat();
        
        return () => {
            if (unsubscribe) unsubscribe();
        };
    }, [activeChatId, propertyId, sellerId, user]);

    const handleSend = async (contentOverride?: string) => {
        const contentToSend = contentOverride || message.trim();
        if (!contentToSend || !activeChatId || !user) return;

        if (!contentOverride) setMessage('');

        try {
            setSending(true);
            const sent = await ChatService.sendMessage(activeChatId, user.id, contentToSend);
            
            setMessages(prev => {
                if (!prev.find(m => m.id === sent.id)) {
                    return [...prev, sent];
                }
                return prev;
            });
            
            setTimeout(() => {
                scrollViewRef.current?.scrollToEnd({ animated: true });
            }, 100);

        } catch (error) {
            console.error('Send failed:', error);
            if (!contentOverride) setMessage(contentToSend);
        } finally {
            setSending(false);
        }
    };

    const handleMakeOffer = async () => {
        if (!property || !user || !activeChatId) return;
        
        try {
            vibrate();
            setSubmittingOffer(true);
            
            const price = parseFloat(offerPrice.replace(/,/g, ''));
            
            // 1. Create a "request" transaction in financial system
            await FinancialService.createTransaction({
                user_id: property.user_id, // Seller gets the offer
                related_person_id: user.id, // Buyer is the sender
                property_id: property.id,
                type: 'request',
                amount: price,
                status: 'pending',
                description: `Purchase Offer for ${property.title}. Message: ${offerMessage}`,
                transaction_date: new Date().toISOString()
            });

            // 2. Send automated message to chat
            const offerMsg = `💰 NEW OFFER MADE: ₹${price.toLocaleString()}\nClosing Date: ${closingDate}\n\n"${offerMessage || 'I am interested in buying this property.'}"`;
            await handleSend(offerMsg);
            
            setShowOfferModal(false);
            Alert.alert('Offer Sent', 'Your purchase offer has been sent to the agent/seller.');
        } catch (error) {
            console.error('Failed to make offer:', error);
            Alert.alert('Error', 'Failed to submit offer. Please try again.');
        } finally {
            setSubmittingOffer(false);
        }
    };

    const handleMarkAsSold = async () => {
        if (!property || !user || !activeChatId) return;

        try {
            vibrate();
            setSubmittingSold(true);
            
            const price = parseFloat(soldPrice.replace(/,/g, ''));

            // Identify buyer (the other person in the chat)
            const buyerId = chat?.buyer_id === user.id ? chat?.seller_id : chat?.buyer_id;

            // 1. Update property status
            await PropertyService.updateProperty(property.id!, { 
                status: 'sold',
                sold_price: price,
                sold_date: new Date().toISOString()
            });

            // 2. Create "sale" transaction
            await FinancialService.createTransaction({
                user_id: user.id, // Agent/Seller
                related_person_id: buyerId, // Buyer
                property_id: property.id,
                type: 'sale',
                amount: price,
                status: 'completed',
                description: `Sold ${property.title}`,
                transaction_date: new Date().toISOString()
            });

            // 3. Send automated message
            const soldMsg = `🎊 PROPERTY MARKED AS SOLD!\nFinal Price: ₹${price.toLocaleString()}\nThis negotiation is now closed.`;
            await handleSend(soldMsg);

            setShowSoldModal(false);
            setProperty(prev => prev ? { ...prev, status: 'sold' } : null);
            Alert.alert('Property Sold', 'Congratulations! The property has been marked as sold.');
        } catch (error) {
            console.error('Failed to mark as sold:', error);
            Alert.alert('Error', 'Failed to update property status.');
        } finally {
            setSubmittingSold(false);
        }
    };

    const formatTime = (dateString?: string) => {
        if (!dateString) return '';
        const date = new Date(dateString);
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    };

    const isOwner = user?.id === property?.user_id;

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} backgroundColor={colors.background} />
            <KeyboardAvoidingView 
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
                style={styles.keyboardAvoid}
            >
                {/* Header */}
                <View style={[styles.header, { backgroundColor: colors.cardBackground, borderBottomColor: colors.border }]}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                        <Ionicons name="arrow-back" size={24} color={colors.text} />
                    </TouchableOpacity>
 
                    <View style={styles.headerInfo}>
                        <View style={styles.avatarContainer}>
                            <Image source={{ uri: participantAvatar }} style={styles.avatar} />
                            <View style={[styles.onlineDot, { backgroundColor: colors.success, borderColor: colors.cardBackground }]} />
                        </View>
                        <View style={styles.headerTextContainer}>
                            <Text style={[styles.headerName, { color: colors.text }]}>{chatName}</Text>
                        </View>
                    </View>

                    <View style={styles.headerActions}>
                        <TouchableOpacity style={styles.headerActionBtn}>
                            <Ionicons name="call-outline" size={22} color={colors.text} />
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.headerActionBtn}>
                            <Ionicons name="videocam-outline" size={22} color={colors.text} />
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Chat Area */}
                {loading ? (
                    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
                        <ActivityIndicator size="large" color={colors.primary} />
                    </View>
                ) : (
                    <ScrollView 
                        ref={scrollViewRef}
                        style={[styles.chatArea, { backgroundColor: colors.background }]} 
                        contentContainerStyle={styles.chatContent}
                        showsVerticalScrollIndicator={false}
                        onContentSizeChange={() => scrollViewRef.current?.scrollToEnd({ animated: true })}
                    >
                        {/* Shared Property Card */}
                        {property && (
                            <View style={[styles.sharedPropCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                                <View style={styles.sharedPropLabel}>
                                    <Text style={styles.sharedPropLabelText}>SHARED PROPERTY</Text>
                                </View>
                                <Image 
                                    source={{ uri: property.images?.[0] || 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=800' }} 
                                    style={styles.sharedPropImage} 
                                />
                                <View style={styles.sharedPropDetails}>
                                    <Text style={[styles.sharedPropTitle, { color: colors.text }]}>{property.title}</Text>
                                    <Text style={[styles.sharedPropPrice, { color: colors.primary }]}>₹{property.price?.toLocaleString()}</Text>
                                    
                                    <View style={styles.sharedPropStats}>
                                        <View style={styles.miniStat}>
                                            <Ionicons name="bed-outline" size={14} color={colors.subText} />
                                            <Text style={[styles.miniStatText, { color: colors.subText }]}>{property.bedrooms} beds</Text>
                                        </View>
                                        <View style={styles.miniStat}>
                                            <Ionicons name="water-outline" size={14} color={colors.subText} />
                                            <Text style={[styles.miniStatText, { color: colors.subText }]}>{property.bathrooms} baths</Text>
                                        </View>
                                        <View style={styles.miniStat}>
                                            <Ionicons name="resize-outline" size={14} color={colors.subText} />
                                            <Text style={[styles.miniStatText, { color: colors.subText }]}>{property.size_sqft} sqft</Text>
                                        </View>
                                    </View>

                                    {property.status === 'sold' ? (
                                        <View style={[styles.soldBadgeChat, { backgroundColor: colors.error }]}>
                                            <Text style={styles.soldBadgeChatText}>SOLD</Text>
                                        </View>
                                    ) : (
                                        <TouchableOpacity 
                                            style={[styles.offerBtn, { backgroundColor: colors.primary }]}
                                            onPress={() => isOwner ? setShowSoldModal(true) : setShowOfferModal(true)}
                                        >
                                            <Text style={styles.offerBtnText}>{isOwner ? 'Mark as Sold' : 'Make an Offer'}</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            </View>
                        )}

                        {messages.length === 0 ? (
                            <View style={styles.emptyContainer}>
                                <Ionicons name="chatbubbles-outline" size={50} color={colors.subText + '40'} />
                                <Text style={[styles.emptyText, { color: colors.subText }]}>Send a message to start chatting</Text>
                            </View>
                        ) : (
                            messages.map(msg => {
                                const isMine = msg.sender_id === user?.id;
                                return (
                                    <View key={msg.id} style={[styles.messageRow, isMine ? styles.messageRowSent : styles.messageRowReceived]}>
                                        {!isMine && <Image source={{ uri: participantAvatar }} style={styles.messageAvatar} />}
                                        <View style={isMine ? styles.bubbleContainerSent : styles.bubbleContainer}>
                                            <View style={[
                                                styles.bubble, 
                                                isMine ? [styles.bubbleSent, { backgroundColor: colors.primary }] : [styles.bubbleReceived, { backgroundColor: colors.cardBackground, borderWidth: 1, borderColor: colors.border }]
                                            ]}>
                                                <Text style={[isMine ? styles.textSent : styles.textReceived, { color: isMine ? colors.white : colors.text }]}>
                                                    {msg.content}
                                                </Text>
                                            </View>
                                            <Text style={isMine ? styles.timeTagSent : styles.timeTag}>{formatTime(msg.created_at)}</Text>
                                        </View>
                                        {isMine && (
                                            <Image source={{ uri: myAvatar }} style={[styles.messageAvatar, { marginLeft: 10, marginRight: 0 }]} />
                                        )}
                                    </View>
                                );
                            })
                        )}
                    </ScrollView>
                )}

                {/* Input Area */}
                <View style={[styles.inputSection, { backgroundColor: colors.cardBackground, borderTopColor: colors.border }]}>
                    <View style={[styles.inputWrapper, { backgroundColor: colors.background }]}>
                        <TouchableOpacity style={[styles.addBtn, { backgroundColor: colors.subText }]}>
                            <Ionicons name="add" size={20} color={colors.white} />
                        </TouchableOpacity>
                        
                        <TextInput 
                            style={[styles.textInput, { color: colors.text }]}
                            placeholder="Type a message..."
                            placeholderTextColor={colors.subText}
                            value={message}
                            onChangeText={setMessage}
                            onSubmitEditing={() => handleSend()}
                            returnKeyType="send"
                        />
 
                        <TouchableOpacity style={[styles.sendBtn, { backgroundColor: colors.primary }]} onPress={() => handleSend()} disabled={sending || !message.trim()}>
                            {sending ? (
                                <ActivityIndicator size="small" color={colors.white} />
                            ) : (
                                <Ionicons name="send" size={18} color={colors.white} style={{ marginLeft: 2 }} />
                            )}
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Bottom Tab Bar matching Inquiries/Home - HIDE when keyboard is visible */}
                {!isKeyboardVisible && (
                    <View style={[styles.bottomTab, { backgroundColor: colors.cardBackground, borderTopColor: colors.border }]}>
                        <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); navigation.navigate('home'); }}>
                            <Ionicons name="home-outline" size={24} color={colors.subText} />
                            <Text style={[styles.tabLabel, { color: colors.subText }]}>Home</Text>
                        </TouchableOpacity>
 
                        <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); navigation.navigate('searchProperties'); }}>
                            <Ionicons name="search" size={24} color={colors.subText} />
                            <Text style={[styles.tabLabel, { color: colors.subText }]}>Search</Text>
                        </TouchableOpacity>
 
                        <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); navigation.navigate('savedProperties'); }}>
                            <Ionicons name="heart-outline" size={24} color={colors.subText} />
                            <Text style={[styles.tabLabel, { color: colors.subText }]}>Saved</Text>
                        </TouchableOpacity>
 
                        <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); navigation.navigate('inquiries'); }}>
                            <Ionicons name="chatbubbles" size={24} color={colors.primary} />
                            <Text style={[styles.tabLabel, { color: colors.primary }]}>Chats</Text>
                        </TouchableOpacity>
 
                        <TouchableOpacity style={styles.tabItem} onPress={() => { vibrate(); navigation.navigate('profile'); }}>
                            <Ionicons name="person-outline" size={24} color={colors.subText} />
                            <Text style={[styles.tabLabel, { color: colors.subText }]}>Profile</Text>
                        </TouchableOpacity>
                    </View>
                )}
            </KeyboardAvoidingView>

            {/* Make an Offer Modal */}
            <Modal
                visible={showOfferModal}
                transparent
                animationType="slide"
                onRequestClose={() => setShowOfferModal(false)}
            >
                <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                    <View style={styles.modalOverlay}>
                        <KeyboardAvoidingView 
                            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                            style={styles.modalContainer}
                        >
                            <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
                                <View style={styles.modalHeader}>
                                    <Text style={[styles.modalTitle, { color: colors.text }]}>Make an Offer</Text>
                                    <TouchableOpacity onPress={() => setShowOfferModal(false)}>
                                        <Ionicons name="close" size={24} color={colors.text} />
                                    </TouchableOpacity>
                                </View>

                                <ScrollView showsVerticalScrollIndicator={false}>
                                    <View style={styles.inputGroup}>
                                        <Text style={[styles.modalLabel, { color: colors.text }]}>Offer Price</Text>
                                        <View style={[styles.modalInputWrapper, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
                                            <MaterialCommunityIcons name="currency-inr" size={20} color={colors.subText} />
                                            <TextInput 
                                                style={[styles.modalInput, { color: colors.text }]}
                                                value={offerPrice}
                                                onChangeText={(val) => setOfferPrice(val.replace(/[^0-9]/g, ''))}
                                                keyboardType="numeric"
                                                placeholder="Enter amount"
                                                placeholderTextColor={colors.subText}
                                            />
                                        </View>
                                    </View>

                                    <View style={styles.inputGroup}>
                                        <Text style={[styles.modalLabel, { color: colors.text }]}>Proposed Closing Date</Text>
                                        <View style={[styles.modalInputWrapper, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
                                            <Ionicons name="calendar-outline" size={20} color={colors.subText} />
                                            <TextInput 
                                                style={[styles.modalInput, { color: colors.text }]}
                                                value={closingDate}
                                                onChangeText={setClosingDate}
                                                placeholder="e.g., Oct 24, 2023"
                                                placeholderTextColor={colors.subText}
                                            />
                                        </View>
                                    </View>

                                    <View style={styles.inputGroup}>
                                        <Text style={[styles.modalLabel, { color: colors.text }]}>Message to Seller</Text>
                                        <TextInput 
                                            style={[styles.modalTextArea, { backgroundColor: colors.inputBackground, borderColor: colors.border, color: colors.text }]}
                                            value={offerMessage}
                                            onChangeText={setOfferMessage}
                                            multiline
                                            numberOfLines={4}
                                            placeholder="Introduce yourself and your offer..."
                                            placeholderTextColor={colors.subText}
                                        />
                                    </View>

                                    <TouchableOpacity 
                                        style={[styles.modalSubmitBtn, { backgroundColor: colors.primary }]}
                                        onPress={handleMakeOffer}
                                        disabled={submittingOffer}
                                    >
                                        {submittingOffer ? (
                                            <ActivityIndicator color={colors.white} />
                                        ) : (
                                            <Text style={styles.modalSubmitBtnText}>Send Offer</Text>
                                        )}
                                    </TouchableOpacity>

                                    <Text style={styles.modalFooterText}>
                                        By clicking &apos;Send Offer&apos;, you agree to the platform&apos;s terms of sale and purchasing policies.
                                    </Text>
                                </ScrollView>
                            </View>
                        </KeyboardAvoidingView>
                    </View>
                </TouchableWithoutFeedback>
            </Modal>

            {/* Mark as Sold Modal */}
            <Modal
                visible={showSoldModal}
                transparent
                animationType="slide"
                onRequestClose={() => setShowSoldModal(false)}
            >
                <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
                    <View style={styles.modalOverlay}>
                        <KeyboardAvoidingView 
                            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                            style={styles.modalContainer}
                        >
                            <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
                                <View style={styles.modalHeader}>
                                    <Text style={[styles.modalTitle, { color: colors.text }]}>Mark as Sold</Text>
                                    <TouchableOpacity onPress={() => setShowSoldModal(false)}>
                                        <Ionicons name="close" size={24} color={colors.text} />
                                    </TouchableOpacity>
                                </View>

                                <ScrollView showsVerticalScrollIndicator={false}>
                                    <View style={styles.soldIconContainer}>
                                        <Ionicons name="checkmark-circle" size={80} color={colors.primary} />
                                        <Text style={[styles.soldConfirmationDesc, { color: colors.subText }]}>
                                            Record this property as sold to finalize the transaction.
                                        </Text>
                                    </View>

                                    <View style={styles.inputGroup}>
                                        <Text style={[styles.modalLabel, { color: colors.text }]}>Final Sold Price</Text>
                                        <View style={[styles.modalInputWrapper, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
                                            <MaterialCommunityIcons name="currency-inr" size={20} color={colors.subText} />
                                            <TextInput 
                                                style={[styles.modalInput, { color: colors.text }]}
                                                value={soldPrice}
                                                onChangeText={(val) => setSoldPrice(val.replace(/[^0-9]/g, ''))}
                                                keyboardType="numeric"
                                                placeholder="Enter final price"
                                                placeholderTextColor={colors.subText}
                                            />
                                        </View>
                                    </View>

                                    <TouchableOpacity 
                                        style={[styles.modalSubmitBtn, { backgroundColor: colors.primary }]}
                                        onPress={handleMarkAsSold}
                                        disabled={submittingSold}
                                    >
                                        {submittingSold ? (
                                            <ActivityIndicator color={colors.white} />
                                        ) : (
                                            <Text style={styles.modalSubmitBtnText}>Confirm Sale</Text>
                                        )}
                                    </TouchableOpacity>
                                </ScrollView>
                            </View>
                        </KeyboardAvoidingView>
                    </View>
                </TouchableWithoutFeedback>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    },
    keyboardAvoid: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 15,
        paddingVertical: 10,
        borderBottomWidth: 1,
    },
    backBtn: {
        padding: 5,
        marginRight: 5,
    },
    headerInfo: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatarContainer: {
        position: 'relative',
        marginRight: 10,
    },
    avatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
    },
    onlineDot: {
        position: 'absolute',
        bottom: 0,
        right: 0,
        width: 12,
        height: 12,
        borderRadius: 6,
        borderWidth: 2,
    },
    headerTextContainer: {
        justifyContent: 'center',
    },
    headerName: {
        fontSize: 16,
        fontWeight: '700',
    },
    headerActions: {
        flexDirection: 'row',
        gap: 15,
    },
    headerActionBtn: {
        padding: 5,
    },
    chatArea: {
        flex: 1,
    },
    chatContent: {
        padding: 15,
        paddingBottom: 20,
    },
    sharedPropCard: {
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        marginBottom: 25,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 5,
    },
    sharedPropLabel: {
        position: 'absolute',
        top: 12,
        left: 12,
        backgroundColor: '#2D5BD0',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 4,
        zIndex: 1,
    },
    sharedPropLabelText: {
        color: 'white',
        fontSize: 10,
        fontWeight: 'bold',
    },
    sharedPropImage: {
        width: '100%',
        height: 180,
    },
    sharedPropDetails: {
        padding: 15,
    },
    sharedPropTitle: {
        fontSize: 18,
        fontWeight: 'bold',
        marginBottom: 5,
    },
    sharedPropPrice: {
        fontSize: 20,
        fontWeight: 'bold',
        marginBottom: 10,
    },
    sharedPropStats: {
        flexDirection: 'row',
        gap: 15,
        marginBottom: 15,
    },
    miniStat: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    miniStatText: {
        fontSize: 12,
    },
    offerBtn: {
        height: 48,
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
    },
    offerBtnText: {
        color: 'white',
        fontSize: 16,
        fontWeight: 'bold',
    },
    soldBadgeChat: {
        height: 48,
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
    },
    soldBadgeChatText: {
        color: 'white',
        fontSize: 16,
        fontWeight: 'bold',
        letterSpacing: 1,
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 100,
    },
    emptyText: {
        marginTop: 10,
        color: '#6B7280',
        fontSize: 15,
    },
    messageRow: {
        flexDirection: 'row',
        marginBottom: 20,
        alignItems: 'flex-end',
    },
    messageRowReceived: {
        justifyContent: 'flex-start',
    },
    messageRowSent: {
        justifyContent: 'flex-end',
    },
    messageAvatar: {
        width: 32,
        height: 32,
        borderRadius: 16,
        marginRight: 10,
    },
    sentAvatarPlaceholder: {
        width: 32,
        height: 32,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 10,
    },
    bubbleContainer: {
        maxWidth: width * 0.7,
    },
    bubbleContainerSent: {
        maxWidth: width * 0.7,
        alignItems: 'flex-end',
    },
    bubble: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderRadius: 12,
    },
    bubbleReceived: {
        borderBottomLeftRadius: 4,
    },
    bubbleSent: {
        borderBottomRightRadius: 4,
    },
    textReceived: {
        fontSize: 15,
        color: '#1F2937',
        lineHeight: 22,
    },
    textSent: {
        fontSize: 15,
        lineHeight: 22,
    },
    timeTag: {
        fontSize: 11,
        color: '#9CA3AF',
        marginTop: 4,
        alignSelf: 'flex-end',
    },
    timeTagSent: {
        fontSize: 11,
        color: '#9CA3AF',
        marginTop: 4,
        alignSelf: 'flex-start',
    },
    inputSection: {
        paddingHorizontal: 15,
        paddingVertical: 10,
        borderTopWidth: 1,
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 24,
        paddingHorizontal: 5,
        height: 48,
    },
    addBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 5,
    },
    textInput: {
        flex: 1,
        height: 40,
        paddingHorizontal: 12,
        fontSize: 15,
    },
    sendBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 5,
    },
    bottomTab: {
        flexDirection: 'row',
        height: 65,
        borderTopWidth: 1,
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
        marginTop: 4,
        fontWeight: '500',
    },

    // Modal Styles
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    modalContainer: {
        width: '100%',
    },
    modalContent: {
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        padding: 24,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 24,
    },
    modalTitle: {
        fontSize: 22,
        fontWeight: 'bold',
    },
    inputGroup: {
        marginBottom: 20,
    },
    modalLabel: {
        fontSize: 14,
        fontWeight: 'bold',
        marginBottom: 8,
    },
    modalInputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        height: 56,
        borderRadius: 12,
        paddingHorizontal: 16,
        borderWidth: 1,
    },
    modalInput: {
        flex: 1,
        marginLeft: 10,
        fontSize: 16,
    },
    modalTextArea: {
        height: 100,
        borderRadius: 12,
        padding: 16,
        fontSize: 16,
        borderWidth: 1,
        textAlignVertical: 'top',
    },
    modalSubmitBtn: {
        height: 56,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginTop: 20,
        marginBottom: 15,
    },
    modalSubmitBtnText: {
        color: 'white',
        fontSize: 16,
        fontWeight: 'bold',
    },
    modalFooterText: {
        fontSize: 12,
        color: '#6B7280',
        textAlign: 'center',
        lineHeight: 18,
    },
    soldIconContainer: {
        alignItems: 'center',
        marginBottom: 20,
    },
    soldConfirmationDesc: {
        fontSize: 14,
        textAlign: 'center',
        marginTop: 10,
    },
});
