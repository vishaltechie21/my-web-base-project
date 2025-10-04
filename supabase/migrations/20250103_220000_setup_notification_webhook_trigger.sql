-- Setup notification webhook trigger
-- This migration creates a webhook trigger that fires when notifications are inserted

-- Create a function to call the webhook
create or replace function public.notify_webhook()
returns trigger as $$
declare
  webhook_url text := 'http://localhost:3001/webhooks/notifications';  -- Change this to your actual URL
  payload jsonb;
begin
  -- Construct the payload
  payload := jsonb_build_object(
    'id', new.id,
    'user_id', new.user_id,
    'title', new.title,
    'body', new.body,
    'type', new.type,
    'priority', new.priority,
    'channels', new.channels,
    'lead_id', new.lead_id,
    'organization_id', new.organization_id,
    'metadata', coalesce(new.metadata, '{}'::jsonb)
  );

  -- Perform HTTP POST request to webhook URL
  -- Note: This requires pg_net extension which is available in Supabase
  -- You can also use pg_cron for scheduled sends in the future
  perform
    net.post(
      webhook_url,
      jsonb_build_object(
        'Content-Type', 'application/json'
      ),
      '',
      payload
    );

  return new;
end;
$$ language plpgsql;

-- Create trigger on notification table
drop trigger if exists notify_webhook_trigger on public.notification;
create trigger notify_webhook_trigger
  after insert on public.notification
  for each row
  execute procedure public.notify_webhook();

-- Grant necessary permissions
grant execute on function public.notify_webhook() to authenticated;
grant usage on schema public to authenticated;

-- Add comments for documentation
comment on function public.notify_webhook() is 'Triggers webhook when notification is inserted';
comment on trigger notify_webhook_trigger on public.notification is 'Automatically calls webhook when notification is created';
