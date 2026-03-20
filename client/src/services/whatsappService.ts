import axios from 'axios';
import { API_BASE_URL } from '../api';
import { supabase } from '../lib/supabase';
import type { Database } from '../../../supabase/types/database.types';

export interface WhatsAppTemplate {
    id: string;
    name: string;
    category: string;
    status: string;
    language: string;
    components: WhatsAppTemplateComponent[];
}

export interface WhatsAppBusinessAccount {
    id: string;
    name: string;
    status: string;
}

export type WhatsAppWorkflow = Database['public']['Tables']['whatsapp_workflows']['Row'];
export type WhatsAppWorkflowInsert = Database['public']['Tables']['whatsapp_workflows']['Insert'];
export type WhatsAppWorkflowUpdate = Database['public']['Tables']['whatsapp_workflows']['Update'];

export type WhatsAppWorkflowStep = Database['public']['Tables']['whatsapp_workflow_steps']['Row'];
export type WhatsAppWorkflowStepInsert = Database['public']['Tables']['whatsapp_workflow_steps']['Insert'];
export type WhatsAppWorkflowStepUpdate = Database['public']['Tables']['whatsapp_workflow_steps']['Update'];

export type WhatsAppButton =
    | { type: 'QUICK_REPLY'; text: string }
    | { type: 'URL'; text: string; url: string }
    | { type: 'PHONE_NUMBER'; text: string; phone_number: string };

export type WhatsAppTemplateComponent =
    | { type: 'BODY'; text: string }
    | { type: 'FOOTER'; text: string }
    | { type: 'HEADER'; format?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT'; text?: string }
    | { type: 'BUTTONS'; buttons: WhatsAppButton[] };

const WHATSAPP_API_URL = `${API_BASE_URL}/api/whatsapp`;

const getOrganizationId = () => {
    try {
        const sessionStr = localStorage.getItem('user_session');
        if (!sessionStr) return null;
        const session = JSON.parse(sessionStr);
        if (session.organization?.id) return session.organization.id;
        if (session.organization_id) return session.organization_id;
        if (session.role === 'organization') return session.id || session.user_id;
        return null;
    } catch {
        return null;
    }
};

export const whatsappService = {
    async getStatus() {
        const response = await axios.get(`${WHATSAPP_API_URL}/status`);
        return response.data;
    },

    async getTemplates() {
        const response = await axios.get(`${WHATSAPP_API_URL}/templates`);
        return response.data;
    },

    async getBusinessAccount() {
        const response = await axios.get(`${WHATSAPP_API_URL}/business-account`);
        return response.data;
    },

    async getPhoneNumbers() {
        const response = await axios.get(`${WHATSAPP_API_URL}/phone-numbers`);
        return response.data;
    },

    async sendMessage(phoneNumber: string, message: string) {
        const response = await axios.post(`${WHATSAPP_API_URL}/send`, {
            phoneNumber,
            message
        });
        return response.data;
    },

    async sendTemplateMessage(phoneNumber: string, templateName: string, templateParams: string[] = []) {
        const response = await axios.post(`${WHATSAPP_API_URL}/send-template`, {
            phoneNumber,
            templateName,
            templateParams
        });
        return response.data;
    },

    async getWhatsAppData() {
        const response = await axios.get(`${WHATSAPP_API_URL}/data`);
        return response.data;
    },

    // Workflows
    async getWorkflows() {
        const orgId = getOrganizationId();
        if (!orgId) {
            console.warn('No organization ID found for fetching workflows');
            return [];
        }

        const { data, error } = await supabase
            .from('whatsapp_workflows')
            .select('*')
            .eq('organization_id', orgId)
            .order('created_at', { ascending: false });

        if (error) throw error;
        return data;
    },

    async getWorkflowById(id: string) {
        const { data, error } = await supabase
            .from('whatsapp_workflows')
            .select('*')
            .eq('id', id)
            .single();

        if (error) throw error;
        return data;
    },

    async createWorkflow(workflow: Omit<WhatsAppWorkflowInsert, 'id' | 'created_at' | 'updated_at' | 'organization_id'>) {
        const orgId = getOrganizationId();
        if (!orgId) throw new Error('Organization ID not found');

        const { data, error } = await supabase
            .from('whatsapp_workflows')
            .insert({ ...workflow, organization_id: orgId })
            .select()
            .single();

        if (error) throw error;
        return data;
    },

    async updateWorkflow(id: string, updates: WhatsAppWorkflowUpdate) {
        const { data, error } = await supabase
            .from('whatsapp_workflows')
            .update(updates)
            .eq('id', id)
            .select()
            .single();

        if (error) throw error;
        return data;
    },

    async deleteWorkflow(id: string) {
        const { error } = await supabase
            .from('whatsapp_workflows')
            .delete()
            .eq('id', id);

        if (error) throw error;
    },

    // Steps
    async getWorkflowSteps(workflowId: string) {
        const { data, error } = await supabase
            .from('whatsapp_workflow_steps')
            .select('*')
            .eq('workflow_id', workflowId)
            .order('step_order', { ascending: true });

        if (error) throw error;
        return data;
    },

    async saveWorkflowSteps(workflowId: string, steps: Omit<WhatsAppWorkflowStepInsert, 'workflow_id' | 'id' | 'created_at' | 'updated_at'>[]) {
        // Delete existing steps
        const { error: deleteError } = await supabase
            .from('whatsapp_workflow_steps')
            .delete()
            .eq('workflow_id', workflowId);

        if (deleteError) throw deleteError;

        if (steps.length === 0) return [];

        const stepsToInsert = steps.map((s, index) => ({
            ...s,
            workflow_id: workflowId,
            step_order: index
        }));

        const { data, error } = await supabase
            .from('whatsapp_workflow_steps')
            .insert(stepsToInsert)
            .select();

        if (error) throw error;
        return data;
    }
};
