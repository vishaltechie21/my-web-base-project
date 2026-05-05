-- Enable pgcrypto extension for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Create the chats table
CREATE TABLE IF NOT EXISTS public.chats (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    property_id UUID REFERENCES public.properties(id) ON DELETE CASCADE,
    buyer_id UUID,
    seller_id UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create the messages table
CREATE TABLE IF NOT EXISTS public.messages (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    chat_id UUID REFERENCES public.chats(id) ON DELETE CASCADE,
    sender_id UUID,
    content TEXT NOT NULL,
    is_read BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Add some indexes for performance
CREATE INDEX IF NOT EXISTS idx_chats_buyer_id ON public.chats(buyer_id);
CREATE INDEX IF NOT EXISTS idx_chats_seller_id ON public.chats(seller_id);
CREATE INDEX IF NOT EXISTS idx_messages_chat_id ON public.messages(chat_id);


-- Enable realtime for messages
ALTER PUBLICATION supabase_realtime ADD TABLE messages;
ALTER PUBLICATION supabase_realtime ADD TABLE chats;


-- Ensure safe chat table structure that supports split identity (users or clients)
-- Drops the strict constraints that were causing crashes

-- 1. Drop the constraints if they exist (clean up from previous attempts)
DO $$ 
BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_chats_buyer_id') THEN
        ALTER TABLE public.chats DROP CONSTRAINT fk_chats_buyer_id;
    END IF;

    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_chats_seller_id') THEN
        ALTER TABLE public.chats DROP CONSTRAINT fk_chats_seller_id;
    END IF;
END $$;

-- 2. Make sure the property_id foreign key is correct (pointing to properties table)
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chats_property_id_fkey') AND 
       NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_chats_property_id') THEN
        ALTER TABLE public.chats 
        ADD CONSTRAINT fk_chats_property_id 
        FOREIGN KEY (property_id) REFERENCES public.properties(id) ON DELETE CASCADE;
    END IF;
END $$;

-- 3. Ensure realtime is enabled correctly for both tables
DO $$ 
BEGIN
    -- Check if chats is in the publication
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'chats'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.chats;
    END IF;

    -- Check if messages is in the publication
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'messages'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;
    END IF;
END $$;



-- Migration to add possession_status to properties table
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS possession_status VARCHAR(100);


-- View to get the last message of each chat using DISTINCT ON for efficiency
CREATE OR REPLACE VIEW public.last_messages AS
SELECT DISTINCT ON (chat_id) 
    id, 
    chat_id, 
    sender_id, 
    content, 
    is_read, 
    created_at
FROM public.messages
ORDER BY chat_id, created_at DESC;

-- View to get unread counts grouped by chat and sender
CREATE OR REPLACE VIEW public.unread_message_counts AS
SELECT 
    chat_id, 
    sender_id, 
    COUNT(*) as unread_count
FROM public.messages
WHERE is_read = false
GROUP BY chat_id, sender_id;

