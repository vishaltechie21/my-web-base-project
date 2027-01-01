-- 032_properties.sql
-- CRM: table properties

BEGIN;

CREATE TABLE IF NOT EXISTS public.properties (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid,
  title varchar(255) NOT NULL,
  description text,
  property_category varchar(50) NOT NULL,
  listing_type varchar(50) NOT NULL,
  price numeric(15,2) NOT NULL,
  size_sqft numeric(10,2),
  bedrooms integer,
  bathrooms numeric(3,1),
  location text NOT NULL,
  latitude numeric(10,8),
  longitude numeric(11,8),
  amenities text[],
  images text[],
  status varchar(50) DEFAULT 'available',
  created_at timestamptz DEFAULT timezone('utc', now()),
  updated_at timestamptz DEFAULT timezone('utc', now()),
  is_featured boolean DEFAULT false,
  featured_priority integer DEFAULT 0,
  featured_expiry timestamptz,
  admin_boost integer DEFAULT 0,
  popularity_score integer DEFAULT 0,
  views integer DEFAULT 0,
  saves integer DEFAULT 0,
  contact_requests integer DEFAULT 0,
  possession_status text,
  security_deposit numeric(15,2),
  maintenance_charges numeric(15,2),
  maintenance_period varchar(20),
  agreement_duration varchar(50),
  notice_period varchar(50),
  is_negotiable boolean DEFAULT false,
  preferred_tenants text[],
  lease_amount numeric(15,2),
  lease_payment_period varchar(50),
  lease_duration_years numeric(5,2),
  lock_in_period_months integer,
  incremental_terms_percent numeric(5,2),
  possession_date date,
  maintenance_responsibility varchar(50),
  property_type varchar(100),
  furnishing_status varchar(50),
  floor_number varchar(20),
  total_floors varchar(20),
  parking varchar(20),
  facing varchar(50),
  suitable_for varchar(255),
  zoning_type varchar(100),
  land_width varchar(50),
  land_length varchar(50),
  landmark text,
  state varchar(100),
  pincode varchar(20),
  sold_price numeric(15,2),
  sold_date timestamptz,
  sold_to_name varchar(255),
  sold_to_phone varchar(20),
  sale_notes text,
  contact_number text,
  CONSTRAINT properties_pkey PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS idx_properties_user_id ON public.properties (user_id);
CREATE INDEX IF NOT EXISTS idx_properties_category ON public.properties (property_category);
CREATE INDEX IF NOT EXISTS idx_properties_type ON public.properties (listing_type);
CREATE INDEX IF NOT EXISTS idx_properties_price ON public.properties (price);

COMMIT;
