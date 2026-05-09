import { supabase } from '../config/supabase';

export interface PayoutSettings {
    user_id: string;
    account_holder: string;
    bank_name: string;
    account_number: string;
    ifsc_code: string;
    upi_id: string;
    auto_payout: boolean;
    verification_status: 'pending' | 'verified' | 'rejected';
    verified_at?: string;
}

export interface FinancialTransaction {
    id: string;
    user_id: string;
    related_person_id?: string;
    property_id?: string;
    type: 'sale' | 'rent' | 'request' | 'payout';
    amount: number;
    status: 'completed' | 'pending' | 'overdue' | 'failed' | 'cancelled' | 'paid';
    transaction_date: string;
    description: string;
    created_at: string;
    property?: {
        title: string;
    };
    related_person?: {
        name?: string;
        full_name?: string;
        profile_image?: string;
    };
}

export const FinancialService = {
    async getPayoutSettings(userId: string): Promise<PayoutSettings | null> {
        const { data, error } = await supabase
            .from('payout_settings')
            .select('*')
            .eq('user_id', userId)
            .single();

        if (error && error.code !== 'PGRST116') {
            console.error('[FinancialService] Error fetching payout settings:', error);
            throw error;
        }

        return data as PayoutSettings;
    },

    async savePayoutSettings(settings: Partial<PayoutSettings>): Promise<void> {
        const { error } = await supabase
            .from('payout_settings')
            .upsert({
                ...settings,
                updated_at: new Date().toISOString(),
            });

        if (error) {
            console.error('[FinancialService] Error saving payout settings:', error);
            throw error;
        }
    },

    async getTransactions(userId: string, type?: FinancialTransaction['type'] | FinancialTransaction['type'][]): Promise<FinancialTransaction[]> {
        let query = supabase
            .from('financial_transactions')
            .select(`
                *,
                property:properties(title)
            `)
            .eq('user_id', userId)
            .order('transaction_date', { ascending: false });

        if (type) {
            if (Array.isArray(type)) {
                query = query.in('type', type);
            } else {
                query = query.eq('type', type);
            }
        }

        const { data, error } = await query;

        if (error) {
            console.error('[FinancialService] Error fetching transactions:', error);
            throw error;
        }

        const transactions = data as FinancialTransaction[];

        // Fetch related person data in bulk if needed
        const personIds = Array.from(new Set(transactions.map(t => t.related_person_id).filter(Boolean)));
        
        if (personIds.length > 0) {
            // Check both users and clients tables
            const [usersRes, clientsRes] = await Promise.all([
                supabase.from('users').select('id, name, profile_image').in('id', personIds),
                supabase.from('clients').select('id, full_name, profile_image').in('id', personIds)
            ]);

            const profileMap: Record<string, any> = {};
            usersRes.data?.forEach(u => profileMap[u.id] = u);
            clientsRes.data?.forEach(c => profileMap[c.id] = { ...c, name: c.full_name });

            transactions.forEach(t => {
                if (t.related_person_id) {
                    t.related_person = profileMap[t.related_person_id];
                }
            });
        }

        return transactions;
    },

    async createTransaction(transaction: Partial<FinancialTransaction>): Promise<FinancialTransaction> {
        const { data, error } = await supabase
            .from('financial_transactions')
            .insert(transaction)
            .select()
            .single();

        if (error) {
            console.error('[FinancialService] Error creating transaction:', error);
            throw error;
        }

        return data as FinancialTransaction;
    }
};
