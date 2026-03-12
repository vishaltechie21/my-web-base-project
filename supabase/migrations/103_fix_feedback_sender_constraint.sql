-- Remove strict foreign key constraints from feedback table to allow polymorphic senders (both users and clients)
-- This fixes the issue where ERP clients (stored in clients table) cannot submit feedback
-- due to sender_id being restricted to the users table.

ALTER TABLE feedback DROP CONSTRAINT IF EXISTS feedback_sender_id_fkey;
ALTER TABLE feedback DROP CONSTRAINT IF EXISTS feedback_recipient_id_fkey;

-- Add comments to explain why these are removed
COMMENT ON COLUMN feedback.sender_id IS 'UUID of the sender. Can refer to users or clients table depending on sender_type.';
COMMENT ON COLUMN feedback.recipient_id IS 'UUID of the recipient. Can refer to users or clients table.';
