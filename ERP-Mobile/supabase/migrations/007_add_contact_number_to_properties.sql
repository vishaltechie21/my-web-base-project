-- Migration: Add contact_number to properties table
ALTER TABLE properties ADD COLUMN IF NOT EXISTS contact_number TEXT;
