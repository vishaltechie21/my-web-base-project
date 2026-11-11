import axios from 'axios';
import { API_BASE_URL, getAuthHeaders } from '@core/http/api';
import type { Database } from '@shared/types/db';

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

    async generateAiAssistantReply(message: string, history: Array<{ sender: string; message: string }> = []) {
        const response = await axios.post(`${WHATSAPP_API_URL}/ai-assistant`, {
            message,
            history
        });
        return response.data.data as { reply: string };
    },

    // Workflows
    async getWorkflows() {
        const response = await axios.get(`${WHATSAPP_API_URL}/workflows`, {
            headers: getAuthHeaders()
        });
        return response.data.data;
    },

    async getWorkflowById(id: string) {
        const response = await axios.get(`${WHATSAPP_API_URL}/workflows/${id}`, {
            headers: getAuthHeaders()
        });
        return response.data.data;
    },

    async createWorkflow(workflow: Omit<WhatsAppWorkflowInsert, 'id' | 'created_at' | 'updated_at' | 'organization_id'>) {
        const response = await axios.post(`${WHATSAPP_API_URL}/workflows`, workflow, {
            headers: getAuthHeaders()
        });
        return response.data.data;
    },

    async updateWorkflow(id: string, updates: WhatsAppWorkflowUpdate) {
        const response = await axios.put(`${WHATSAPP_API_URL}/workflows/${id}`, updates, {
            headers: getAuthHeaders()
        });
        return response.data.data;
    },

    async deleteWorkflow(id: string) {
        await axios.delete(`${WHATSAPP_API_URL}/workflows/${id}`, {
            headers: getAuthHeaders()
        });
    },

    // Steps
    async getWorkflowSteps(workflowId: string) {
        const response = await axios.get(`${WHATSAPP_API_URL}/workflows/${workflowId}/steps`, {
            headers: getAuthHeaders()
        });
        return response.data.data;
    },

    async saveWorkflowSteps(workflowId: string, steps: Omit<WhatsAppWorkflowStepInsert, 'workflow_id' | 'id' | 'created_at' | 'updated_at'>[]) {
        const response = await axios.post(`${WHATSAPP_API_URL}/workflows/${workflowId}/steps`, { steps }, {
            headers: getAuthHeaders()
        });
        return response.data.data;
    }
};
