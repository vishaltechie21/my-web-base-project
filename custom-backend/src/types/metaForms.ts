// types/metaForms.ts
export interface MetaForm {
  id: string;
  organization_id: string | null;
  meta_config_id: string;
  form_id: string;
  form_name: string;
  platform?: 'facebook' | 'instagram';
  status: 'active' | 'inactive' | 'paused';
  webhook_url: string | null;
  assignment_rule: string | null;
  settings: Record<string, unknown> | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface MetaFormInsert {
  organization_id?: string | null;
  meta_config_id: string;
  form_id: string;
  form_name: string;
  platform?: 'facebook' | 'instagram';
  status?: 'active' | 'inactive' | 'paused';
  webhook_url?: string | null;
  assignment_rule?: string | null;
  settings?: Record<string, unknown> | null;
}

export interface MetaFormUpdate {
  form_name?: string;
  platform?: 'facebook' | 'instagram';
  status?: 'active' | 'inactive' | 'paused';
  webhook_url?: string | null;
  assignment_rule?: string | null;
  settings?: Record<string, unknown> | null;
}

export interface MetaFormWithConfig extends MetaForm {
  meta_config: {
    id: string;
    app_id: string;
    page_id: string;
    page_token: string;
  };
}

export interface MetaFormSummary {
  id: string;
  form_name: string;
  platform: string;
  status: string;
  form_id: string;
  organization_id: string;
}
