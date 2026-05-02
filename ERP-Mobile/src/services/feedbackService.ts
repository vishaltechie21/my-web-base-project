import { supabase } from '../config/supabase';

export interface FeedbackData {
    sender_id: string;
    sender_type: 'user' | 'client';
    organization_id?: string;
    title?: string;
    description: string;
    type: 'complaint' | 'suggestion' | 'appreciation' | 'issue';
    priority?: 'low' | 'medium' | 'high';
    rating?: number;
    attachments?: any[];
    metadata?: any;
}

export const FEEDBACK_CATEGORIES = [
    { id: 'issue', icon: 'bug-outline' },
    { id: 'suggestion', icon: 'bulb-outline' },
    { id: 'appreciation', icon: 'thumbs-up-outline' },
];

export const FeedbackService = {
    async submitFeedback(data: FeedbackData) {
        try {
            // Ensure organization_id is provided if missing (mandatory in CRM DB)
            if (!data.organization_id) {
                let foundOrgId: string | undefined;

                // Try to find the first available organization in the system
                const { data: orgs } = await supabase
                    .from('users')
                    .select('id')
                    .eq('role', 'organization')
                    .limit(1);
                
                if (orgs && orgs.length > 0) {
                    foundOrgId = orgs[0].id;
                } else {
                    // Fallback to searching any administrator if no organization role found
                    const { data: admins } = await supabase
                        .from('users')
                        .select('id')
                        .eq('role', 'administrator')
                        .limit(1);
                    if (admins && admins.length > 0) {
                        foundOrgId = admins[0].id;
                    } else {
                        // Broad fallback: find any user to assign as organization_id
                        const { data: anyUser } = await supabase
                            .from('users')
                            .select('id')
                            .limit(1);
                        if (anyUser && anyUser.length > 0) {
                            foundOrgId = anyUser[0].id;
                        }
                    }
                }
                data.organization_id = foundOrgId;
            }

            // Fallback for fields mandatory in CRM
            const feedbackPayload = {
                recipient_type: 'organization',
                status: 'new',
                priority: 'medium',
                ...data
            };

            const { data: result, error } = await supabase
                .from('feedback')
                .insert([feedbackPayload])
                .select()
                .single();

            if (error) {
                console.error('Database submission error:', error);
                throw error;
            }
            return result;
        } catch (error) {
            console.error('Error submitting feedback:', error);
            throw error;
        }
    },

    async getFeedbackStats() {
        try {
            const { data, error } = await supabase
                .from('feedback')
                .select('rating');

            if (error) throw error;

            const total = data.length;
            if (total === 0) return { average: 0, counts: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } };

            const counts: { [key: number]: number } = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
            let sum = 0;

            data.forEach(f => {
                if (f.rating) {
                    counts[f.rating]++;
                    sum += f.rating;
                }
            });

            return {
                average: (sum / total).toFixed(1),
                counts,
                total
            };
        } catch (error) {
            console.error('Error fetching feedback stats:', error);
            return { average: 0, counts: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 } };
        }
    }
};
