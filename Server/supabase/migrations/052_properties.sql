create table IF not exists public.properties (
  id uuid not null default gen_random_uuid (),
  user_id uuid null,
  title character varying(255) not null,
  description text null,
  property_category character varying(50) not null,
  listing_type character varying(50) not null,
  price numeric(15, 2) not null,
  size_sqft numeric(10, 2) null,
  bedrooms integer null,
  bathrooms numeric(3, 1) null,
  location text not null,
  latitude numeric(10, 8) null,
  longitude numeric(11, 8) null,
  amenities text[] null,
  images text[] null,
  status character varying(50) null default 'available'::character varying,
  created_at timestamp with time zone null default timezone ('utc'::text, now()),
  updated_at timestamp with time zone null default timezone ('utc'::text, now()),
  is_featured boolean null default false,
  featured_priority integer null default 0,
  featured_expiry timestamp with time zone null,
  admin_boost integer null default 0,
  popularity_score integer null default 0,
  views integer null default 0,
  saves integer null default 0,
  contact_requests integer null default 0,
  possession_status text null,
  security_deposit numeric(15, 2) null,
  maintenance_charges numeric(15, 2) null,
  maintenance_period character varying(20) null,
  agreement_duration character varying(50) null,
  notice_period character varying(50) null,
  is_negotiable boolean null default false,
  preferred_tenants text[] null,
  lease_amount numeric(15, 2) null,
  lease_payment_period character varying(50) null,
  lease_duration_years numeric(5, 2) null,
  lock_in_period_months integer null,
  incremental_terms_percent numeric(5, 2) null,
  possession_date date null,
  maintenance_responsibility character varying(50) null,
  property_type character varying(100) null,
  furnishing_status character varying(50) null,
  floor_number character varying(20) null,
  total_floors character varying(20) null,
  parking character varying(20) null,
  facing character varying(50) null,
  suitable_for character varying(255) null,
  zoning_type character varying(100) null,
  land_width character varying(50) null,
  land_length character varying(50) null,
  landmark text null,
  state character varying(100) null,
  pincode character varying(20) null,
  sold_price numeric(15, 2) null,
  sold_date timestamp with time zone null,
  sold_to_name character varying(255) null,
  sold_to_phone character varying(20) null,
  sale_notes text null,
  contact_number text null,
  constraint properties_pkey primary key (id)
) TABLESPACE pg_default;

create index IF not exists idx_properties_user_id on public.properties using btree (user_id) TABLESPACE pg_default;

create index IF not exists idx_properties_category on public.properties using btree (property_category) TABLESPACE pg_default;

create index IF not exists idx_properties_type on public.properties using btree (listing_type) TABLESPACE pg_default;

create index IF not exists idx_properties_price on public.properties using btree (price) TABLESPACE pg_default;

-- Add foreign key constraint to chats table now that properties table exists
ALTER TABLE public.chats
  ADD CONSTRAINT chats_property_id_fkey FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE CASCADE;