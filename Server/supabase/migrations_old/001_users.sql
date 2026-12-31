create table public.users (
  id uuid not null default gen_random_uuid (),
  name text not null,
  email text not null,
  role public.crm_role not null default 'other'::crm_role,
  permissions text[] null default array[]::text[],
  parent_id uuid null,
  status public.crm_user_status not null default 'active'::crm_user_status,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  fcm_token text null,
  device_type text null default 'web'::text,
  user_agent text null,
  token_active boolean null default true,
  last_token_refresh timestamp with time zone null default now(),
  phone text null,
  organization_token text null,
  is_available_for_calls boolean null default false,
  last_seen timestamp with time zone null default now(),
  current_call_id text null,
  preferences jsonb null default '{"theme": {"dark_mode": false}, "notifications": {"email": true, "push_desktop": true, "push_website": true}}'::jsonb,
  organization_id uuid null,
  password_hash text null,
  features text[] null default array[]::text[],
  lead_statuses text[] null default array[]::text[],
  profile_image text null,
  employee_id text null,
  date_of_joining date null,
  date_of_birth date null,
  department text null,
  designation text null,
  employment_type public.employment_type null,
  employment_status public.employment_status null default 'active'::employment_status,
  salary numeric(12, 2) null,
  bank_account_number text null,
  bank_ifsc text null,
  pan_number text null,
  aadhaar_number text null,
  emergency_contact_name text null,
  emergency_contact_phone text null,
  emergency_contact_relation text null,
  address text null,
  city text null,
  state text null,
  pincode text null,
  reporting_manager_id uuid null,
  hr_manager_id uuid null,
  biometric_id text null,
  last_attendance_sync timestamp with time zone null,
  resume_path text null,
  onboarding_status public.onboarding_status null,
  source text null,
  profile_type text null,
  is_approved boolean null default false,
  callerdesk_member_id integer null,
  callerdesk_token text null,
  callerdesk_extension text null,
  tata_extension text null,
  agent_type text null default 'human'::text,
  google_id character varying(255) null,
  auth_provider character varying(50) null default 'email'::character varying,
  email_verified boolean null default false,
  last_login timestamp without time zone null,
  last_logout timestamp without time zone null,
  picture character varying(500) null,
  form_type character varying(50) null,
  expo_push_token text null,
  expo_token_active boolean null default true,
  expo_token_updated_at timestamp with time zone null default now(),
  shift_id uuid null,
  working_day_plan_id uuid null,
  per_day_salary numeric(12, 2) null default 0,
  per_hour_salary numeric(12, 2) null default 0,
  overtime_rate numeric(12, 2) null default 0,
  deduction_per_late numeric(12, 2) null default 0,
  salary_allowances jsonb null default '[]'::jsonb,
  salary_deductions jsonb null default '[]'::jsonb,
  pf_enabled boolean null default false,
  pf_amount numeric(12, 2) null default 0,
  esi_enabled boolean null default false,
  esi_amount numeric(12, 2) null default 0,
  temp_password text null,
  constraint users_pkey primary key (id),
  constraint users_employee_id_key unique (employee_id),
  constraint users_google_id_key unique (google_id),
  constraint users_organization_token_key unique (organization_token),
  constraint users_email_key unique (email),
  constraint users_shift_id_fkey foreign KEY (shift_id) references working_shifts (id),
  constraint users_hr_manager_id_fkey foreign KEY (hr_manager_id) references users (id) on delete set null,
  constraint users_organization_id_fkey foreign KEY (organization_id) references users (id) on delete set null,
  constraint users_parent_id_fkey foreign KEY (parent_id) references users (id) on delete set null,
  constraint users_reporting_manager_id_fkey foreign KEY (reporting_manager_id) references users (id) on delete set null,
  constraint users_source_check check (
    (
      (
        source = any (
          array['walk-in'::text, 'referral'::text, 'portal'::text]
        )
      )
      or (source is null)
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_users_expo_push_token on public.users using btree (expo_push_token) TABLESPACE pg_default
where
  (expo_push_token is not null);

create index IF not exists idx_users_expo_token_active on public.users using btree (expo_token_active) TABLESPACE pg_default
where
  (expo_token_active = true);

create index IF not exists idx_users_working_day_plan on public.users using btree (working_day_plan_id) TABLESPACE pg_default;

create index IF not exists idx_users_form_type on public.users using btree (form_type) TABLESPACE pg_default;

create index IF not exists idx_users_role on public.users using btree (role) TABLESPACE pg_default;

create index IF not exists idx_users_parent_id on public.users using btree (parent_id) TABLESPACE pg_default;

create index IF not exists idx_users_status on public.users using btree (status) TABLESPACE pg_default;

create index IF not exists idx_users_permissions on public.users using gin (permissions) TABLESPACE pg_default;

create index IF not exists idx_users_fcm_token on public.users using btree (fcm_token) TABLESPACE pg_default;

create index IF not exists idx_users_token_active on public.users using btree (token_active) TABLESPACE pg_default;

create index IF not exists idx_users_phone on public.users using btree (phone) TABLESPACE pg_default;

create index IF not exists idx_users_organization_token on public.users using btree (organization_token) TABLESPACE pg_default;

create index IF not exists idx_users_is_available_for_calls on public.users using btree (is_available_for_calls) TABLESPACE pg_default;

create index IF not exists idx_users_current_call_id on public.users using btree (current_call_id) TABLESPACE pg_default;

create index IF not exists idx_users_last_seen on public.users using btree (last_seen) TABLESPACE pg_default;

create index IF not exists idx_users_organization_id on public.users using btree (organization_id) TABLESPACE pg_default;

create index IF not exists idx_users_features on public.users using gin (features) TABLESPACE pg_default;

create index IF not exists idx_users_lead_statuses on public.users using gin (lead_statuses) TABLESPACE pg_default;

create index IF not exists idx_users_callerdesk_extension on public.users using btree (callerdesk_extension) TABLESPACE pg_default;

create index IF not exists idx_users_employee_id on public.users using btree (employee_id) TABLESPACE pg_default
where
  (employee_id is not null);

create index IF not exists idx_users_department on public.users using btree (department) TABLESPACE pg_default
where
  (department is not null);

create index IF not exists idx_users_designation on public.users using btree (designation) TABLESPACE pg_default
where
  (designation is not null);

create index IF not exists idx_users_employment_type on public.users using btree (employment_type) TABLESPACE pg_default
where
  (employment_type is not null);

create index IF not exists idx_users_employment_status on public.users using btree (employment_status) TABLESPACE pg_default
where
  (employment_status is not null);

create index IF not exists idx_users_reporting_manager_id on public.users using btree (reporting_manager_id) TABLESPACE pg_default
where
  (reporting_manager_id is not null);

create index IF not exists idx_users_hr_manager_id on public.users using btree (hr_manager_id) TABLESPACE pg_default
where
  (hr_manager_id is not null);

create index IF not exists idx_users_biometric_id on public.users using btree (biometric_id) TABLESPACE pg_default
where
  (biometric_id is not null);

create index IF not exists idx_users_onboarding_status on public.users using btree (onboarding_status) TABLESPACE pg_default
where
  (onboarding_status is not null);

create index IF not exists idx_users_source on public.users using btree (source) TABLESPACE pg_default
where
  (source is not null);

create index IF not exists idx_users_resume_path on public.users using btree (resume_path) TABLESPACE pg_default
where
  (resume_path is not null);

create index IF not exists idx_users_tata_extension on public.users using btree (tata_extension) TABLESPACE pg_default;

create index IF not exists idx_users_profile_type on public.users using btree (profile_type) TABLESPACE pg_default;

create index IF not exists idx_users_google_id on public.users using btree (google_id) TABLESPACE pg_default;

create index IF not exists idx_users_email on public.users using btree (email) TABLESPACE pg_default;

create index IF not exists idx_users_auth_provider on public.users using btree (auth_provider) TABLESPACE pg_default;

create trigger trg_users_touch_updated_at BEFORE
update on users for EACH row
execute FUNCTION fn_touch_updated_at ();

create trigger trg_users_validate_hierarchy BEFORE INSERT
or
update on users for EACH row
execute FUNCTION fn_validate_user_hierarchy ();

-- Add foreign key constraints to working_shifts now that users table is created
ALTER TABLE public.working_shifts
  ADD CONSTRAINT working_shifts_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE CASCADE,
  ADD CONSTRAINT working_shifts_organization_id_fkey FOREIGN KEY (organization_id) REFERENCES public.users(id) ON DELETE CASCADE;