import axios from 'axios';
import { API_BASE_URL } from '../api';

export interface WhatsAppTemplate {
    id: string;
    name: string;
    category: string;
    status: string;
    language: string;
    components: any[];
}

export interface WhatsAppBusinessAccount {
    id: string;
    name: string;
    status: string;
}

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
    }
};

