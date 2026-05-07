import * as Crypto from 'expo-crypto';
import { supabase } from '../config/supabase';
import { hashPassword } from '../utils/hash';

export type AgentListItem = {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    status: string;
    profile_image?: string | null;
    callerdesk_member_id?: string | null;
    is_available_for_calls?: boolean | null;
    created_at: string;
};

export interface CreateAgentRequest {
    name: string;
    email: string;
    password?: string;
    phone: string;
    managerId: string;
    organizationId: string;
    profileImage?: string;
    callerdesk_member_id?: string;
    can_call?: boolean;
    creatorRole: string;
}

export class UserService {
    static async createAgent(data: CreateAgentRequest) {
        if (data.creatorRole !== 'channel_partner') {
            throw new Error('Only channel partners can create agents');
        }

        const email = data.email.trim().toLowerCase();
        const { data: existing, error: existingError } = await supabase
            .from('users')
            .select('id')
            .eq('email', email)
            .limit(1);

        if (existingError) {
            throw new Error(existingError.message);
        }

        if (existing && existing.length > 0) {
            throw new Error('Email already exists');
        }

        const passwordHash = data.password ? await hashPassword(data.password) : null;
        const now = new Date().toISOString();
        const agentId = Crypto.randomUUID();

        const { error: insertError } = await supabase
            .from('users')
            .insert([
                {
                    id: agentId,
                    name: data.name.trim(),
                    email,
                    phone: data.phone,
                    password_hash: passwordHash,
                    role: 'agent',
                    parent_id: data.managerId,
                    organization_id: data.organizationId,
                    status: 'active',
                    is_approved: true,
                    profile_image: data.profileImage ?? null,
                    callerdesk_member_id: data.callerdesk_member_id ?? null,
                    is_available_for_calls: data.can_call ?? false,
                    created_at: now,
                    updated_at: now,
                },
            ]);

        if (insertError) {
            throw new Error(insertError.message);
        }

        return { agentId };
    }

    static async listAgents(userId: string, _userRole: string): Promise<{ agents: AgentListItem[] }> {
        const { data, error } = await supabase
            .from('users')
            .select('id, name, email, phone, status, profile_image, callerdesk_member_id, is_available_for_calls, created_at')
            .eq('parent_id', userId)
            .in('role', ['agent', 'independent_agent'])
            .order('created_at', { ascending: false });

        if (error) {
            throw new Error(error.message);
        }

        return { agents: (data || []) as AgentListItem[] };
    }

    static async updateProfile(userId: string, role: string, data: any) {
        const isClient = role === 'buyer' || role === 'owner';
        const tableName = isClient ? 'clients' : 'users';
        
        const updateData: any = {
            email: data.email,
            phone: data.phone,
            profile_image: data.profile_image,
            updated_at: new Date().toISOString()
        };

        if (isClient) {
            updateData.full_name = data.name;
            updateData.preferred_city = data.city;
            updateData.budget_range = data.budget;
        } else {
            updateData.name = data.name;
            updateData.city = data.city;
            // Note: users table does not have a budget column
        }

        const { error } = await supabase
            .from(tableName)
            .update(updateData)
            .eq('id', userId);

        if (error) {
            throw new Error(error.message);
        }

        return true;
    }
}
