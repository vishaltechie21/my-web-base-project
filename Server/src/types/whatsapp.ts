export interface WhatsAppMessage {
  to: string;
  type: 'text';
  text: {
    body: string;
  };
}

export interface WhatsAppTemplateMessage {
  to: string;
  type: 'template';
  template: {
    name: string;
    language: {
      code: string;
    };
    components?: Array<{
      type: 'body';
      parameters: Array<{
        type: 'text';
        text: string;
      }>;
    }>;
  };
}

export interface WhatsAppResponse {
  messaging_product: string;
  contacts: Array<{
    input: string;
    wa_id: string;
  }>;
  messages: Array<{
    id: string;
  }>;
}

export interface WhatsAppError {
  error: {
    message: string;
    type: string;
    code: number;
    error_subcode?: number;
    fbtrace_id: string;
  };
}

export interface SendMessageRequest {
  phoneNumber: string;
  message: string;
  templateName?: string;
  templateParams?: string[];
}

export interface SendTemplateMessageRequest {
  phoneNumber: string;
  templateName: string;
  templateParams?: string[];
}

export interface WhatsAppData {
  id?: string;
  organization_id?: string;
  phone_number: string;
  is_chat_added: boolean;
  approved_template_name?: string;
  template_status?: string;
  last_message_sent_at?: string;
  metadata?: Record<string, unknown> | null;
  created_at?: string;
  updated_at?: string;
}

