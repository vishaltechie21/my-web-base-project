import { supabase } from '../config/supabase';

export interface Chat {
    id: string;
    property_id: string;
    buyer_id: string;
    seller_id: string;
    created_at: string;
    updated_at: string;
    property?: any;
    buyer?: any;
    seller?: any;
    last_message?: Message;
    unread_count?: number;
}

export interface Message {
    id: string;
    chat_id: string;
    sender_id: string;
    content: string;
    is_read: boolean;
    created_at: string;
}

export const ChatService = {
    async getChats(userId: string): Promise<Chat[]> {
        console.log('[ChatService] Fetching chats (optimized) for user:', userId);
        
        // Fetch chats with property info, last message, and unread counts in ONE bulk query
        const { data, error } = await supabase
            .from('chats')
            .select(`
                *,
                property:properties(id, title),
                last_message:last_messages(*),
                unread_counts:unread_message_counts(sender_id, unread_count)
            `)
            .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
            .order('updated_at', { ascending: false });

        if (error) {
            console.error('[ChatService] Error fetching chats:', error);
            throw error;
        }

        const rawChats = data as any[];
        if (!rawChats || rawChats.length === 0) return [];

        // Identify all unique participants to fetch their profiles in bulk
        const participantIds = new Set<string>();
        rawChats.forEach(chat => {
            if (chat.buyer_id) participantIds.add(chat.buyer_id);
            if (chat.seller_id) participantIds.add(chat.seller_id);
        });

        const distinctIds = Array.from(participantIds);

        // Fetch profiles from relevant tables in bulk
        const [usersRes, clientsRes] = await Promise.all([
            supabase.from('users').select('id, name, email, profile_image').in('id', distinctIds),
            supabase.from('clients').select('id, full_name, email, profile_image').in('id', distinctIds)
        ]);

        const profilesMap: Record<string, any> = {};
        usersRes.data?.forEach(u => {
            profilesMap[u.id] = { ...u, type: 'user' };
        });
        clientsRes.data?.forEach(c => {
            profilesMap[c.id] = { ...c, name: c.full_name, type: 'client' };
        });

        // Enrich and transform chats
        const chats: Chat[] = rawChats.map(chat => {
            // Transform last_message (Supabase returns array for joins)
            const lastMessage = Array.isArray(chat.last_message) ? chat.last_message[0] : chat.last_message;
            
            // Calculate unread count (sum messages from others)
            const unreadCounts = (chat.unread_counts as any[]) || [];
            const unreadCount = unreadCounts.reduce((sum, item) => {
                return item.sender_id !== userId ? sum + (item.unread_count || 0) : sum;
            }, 0);

            return {
                ...chat,
                buyer: profilesMap[chat.buyer_id],
                seller: profilesMap[chat.seller_id],
                last_message: lastMessage as Message,
                unread_count: unreadCount
            };
        });

        return chats;
    },

    async getMessages(chatId: string): Promise<Message[]> {
        const { data, error } = await supabase
            .from('messages')
            .select('*')
            .eq('chat_id', chatId)
            .order('created_at', { ascending: true });

        if (error) {
            console.error('Error fetching messages:', error);
            throw error;
        }

        return data as Message[];
    },

    async sendMessage(chatId: string, senderId: string, content: string): Promise<Message> {
        const { data, error } = await supabase
            .from('messages')
            .insert([{ chat_id: chatId, sender_id: senderId, content }])
            .select()
            .single();

        if (error) {
            console.error('Error sending message:', error);
            throw error;
        }

        // Update chat's updated_at
        await supabase
            .from('chats')
            .update({ updated_at: new Date().toISOString() })
            .eq('id', chatId);

        return data as Message;
    },

    async markMessagesAsRead(chatId: string, userId: string) {
        const { error } = await supabase
            .from('messages')
            .update({ is_read: true })
            .eq('chat_id', chatId)
            .neq('sender_id', userId)
            .eq('is_read', false);

        if (error) {
            console.error('Error marking messages as read:', error);
        }
    },

    async createOrGetChat(propertyId: string, buyerId: string, sellerId: string): Promise<Chat> {
        // Check if chat exists
        let { data: existingChats, error: fetchError } = await supabase
            .from('chats')
            .select('*')
            .eq('property_id', propertyId)
            .eq('buyer_id', buyerId)
            .eq('seller_id', sellerId);

        if (fetchError) {
            console.error('Error checking for existing chat:', fetchError);
            throw fetchError;
        }

        if (existingChats && existingChats.length > 0) {
            return existingChats[0] as Chat;
        }

        // Create new chat
        const { data: newChat, error: createError } = await supabase
            .from('chats')
            .insert({ property_id: propertyId, buyer_id: buyerId, seller_id: sellerId })
            .select()
            .single();

        if (createError) {
            console.error('Error creating chat:', createError);
            throw createError;
        }

        return newChat as Chat;
    },

    async getChatDetails(chatId: string) {
        const { data: chat, error } = await supabase
            .from('chats')
            .select(`
                *,
                property:properties(*)
            `)
            .eq('id', chatId)
            .single();

        if (error) throw error;

        // Fetch profiles
        const distinctIds = [chat.buyer_id, chat.seller_id];
        const [usersRes, clientsRes] = await Promise.all([
            supabase.from('users').select('id, name, email, profile_image').in('id', distinctIds),
            supabase.from('clients').select('id, full_name, email, profile_image').in('id', distinctIds)
        ]);

        const profilesMap: Record<string, any> = {};
        usersRes.data?.forEach(u => profilesMap[u.id] = { ...u, type: 'user' });
        clientsRes.data?.forEach(c => profilesMap[c.id] = { ...c, name: c.full_name, type: 'client' });

        return {
            ...chat,
            buyer: profilesMap[chat.buyer_id],
            seller: profilesMap[chat.seller_id]
        };
    },

    subscribeToMessages(chatId: string, callback: (payload: any) => void) {
        const channel = supabase
            .channel(`chat:${chatId}`)
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'messages',
                    filter: `chat_id=eq.${chatId}`
                },
                callback
            )
            .subscribe();

        return () => supabase.removeChannel(channel);
    },

    subscribeToMessagesForUser(userId: string, callback: () => void) {
        // We listen for updates on the chats table because updated_at changes when a message is sent
        const channel = supabase
            .channel(`user_messages:${userId}`)
            .on(
                'postgres_changes',
                {
                    event: 'UPDATE',
                    schema: 'public',
                    table: 'chats',
                    filter: `buyer_id=eq.${userId}`
                },
                callback
            )
            .on(
                'postgres_changes',
                {
                    event: 'UPDATE',
                    schema: 'public',
                    table: 'chats',
                    filter: `seller_id=eq.${userId}`
                },
                callback
            )
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'chats',
                    filter: `buyer_id=eq.${userId}`
                },
                callback
            )
            .on(
                'postgres_changes',
                {
                    event: 'INSERT',
                    schema: 'public',
                    table: 'chats',
                    filter: `seller_id=eq.${userId}`
                },
                callback
            )
            .subscribe();

        return () => supabase.removeChannel(channel);
    },

    async getTotalUnreadCount(userId: string): Promise<number> {
        const { data: chats } = await supabase
            .from('chats')
            .select('id')
            .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`);
        
        if (!chats || chats.length === 0) return 0;
        
        const chatIds = chats.map(c => c.id);
        
        const { count } = await supabase
            .from('messages')
            .select('*', { count: 'exact', head: true })
            .in('chat_id', chatIds)
            .neq('sender_id', userId)
            .eq('is_read', false);
            
        return count || 0;
    }
};
