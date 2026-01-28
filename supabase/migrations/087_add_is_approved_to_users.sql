-- Migration 087: Add is_approved column to users table
-- Description: Adds a boolean column 'is_approved' to the users table with a default value of false.

-- Add is_approved column if it doesn't exist
DO $$ 
BEGIN 
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'is_approved') THEN
        ALTER TABLE users ADD COLUMN is_approved BOOLEAN DEFAULT FALSE;
    END IF;
END $$;
