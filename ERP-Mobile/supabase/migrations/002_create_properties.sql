-- Enable pgcrypto extension for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Migration for Properties Table
CREATE TABLE IF NOT EXISTS public.properties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    property_category VARCHAR(50) NOT NULL, -- Residential, Commercial, Land
    listing_type VARCHAR(50) NOT NULL, -- Sell, Rent, Lease
    price NUMERIC(15, 2) NOT NULL,
    size_sqft NUMERIC(10, 2),
    bedrooms INTEGER,
    bathrooms NUMERIC(3, 1),
    location TEXT NOT NULL,
    latitude NUMERIC(10, 8),
    longitude NUMERIC(11, 8),
    amenities TEXT[],
    images TEXT[], -- Array of image URLs/Base64
    status VARCHAR(50) DEFAULT 'available',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now()),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc', now())
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_properties_user_id ON public.properties(user_id);
CREATE INDEX IF NOT EXISTS idx_properties_category ON public.properties(property_category);
CREATE INDEX IF NOT EXISTS idx_properties_type ON public.properties(listing_type);
CREATE INDEX IF NOT EXISTS idx_properties_price ON public.properties(price);

-- RLS should be disabled as per rules
ALTER TABLE public.properties DISABLE ROW LEVEL SECURITY;

-- Drop foreign key constraint on properties user_id to allow both agents (users table) and clients (clients table) to post properties.
ALTER TABLE public.properties DROP CONSTRAINT properties_user_id_fkey;



-- Add new columns to properties table
ALTER TABLE properties ADD COLUMN IF NOT EXISTS is_featured BOOLEAN DEFAULT false;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS featured_priority INT DEFAULT 0;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS featured_expiry TIMESTAMP WITH TIME ZONE NULL;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS admin_boost INT DEFAULT 0;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS popularity_score INT DEFAULT 0;

-- Activity metrics for popularity calculation
ALTER TABLE properties ADD COLUMN IF NOT EXISTS views INT DEFAULT 0;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS saves INT DEFAULT 0;
ALTER TABLE properties ADD COLUMN IF NOT EXISTS contact_requests INT DEFAULT 0;

-- No separate amenities table needed as it uses properties.amenities array
