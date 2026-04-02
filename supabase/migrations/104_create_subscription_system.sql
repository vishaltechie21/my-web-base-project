-- Subscription System for CRM & ERP
-- This migration adds support for managed subscription plans and user subscriptions

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Create Subscription Plans Table (Managed by Organization Admin)
CREATE TABLE IF NOT EXISTS subscription_plans (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    plan_name TEXT NOT NULL,
    price NUMERIC DEFAULT 0,
    max_active_listings INTEGER NOT NULL,
    duration_days INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    features JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Create User Subscriptions Table (Links Clients to Plans)
CREATE TABLE IF NOT EXISTS user_subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL, -- Refers to clients.id in ERP or users.id if seller is a CRM user
    plan_id UUID REFERENCES subscription_plans(id),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'cancelled', 'pending')),
    start_date TIMESTAMPTZ DEFAULT NOW(),
    end_date TIMESTAMPTZ,
    auto_renew BOOLEAN DEFAULT FALSE,
    payment_status TEXT DEFAULT 'completed',
    payment_reference TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Add subscription tracking to clients table if needed
-- (Actually best to look up user_subscriptions table directly)

-- 4. Add "is_active" and sold tracking to properties
-- Check if properties table exists and has status. 
-- In ERP it seems to have 'active', 'pending', 'sold' based on the UI.

-- 5. Seed initial Free plan (implicit or explicit)
-- Let's add a "Free Starter" plan that admin can modify but is there by default
INSERT INTO subscription_plans (plan_name, price, max_active_listings, duration_days, status)
VALUES ('Free Starter', 0, 1, 3650, 'active');

-- Indexes
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_user_id ON user_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_user_subscriptions_status ON user_subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_subscription_plans_status ON subscription_plans(status);
