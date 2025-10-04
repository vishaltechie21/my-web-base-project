-- Add FCM token management to existing notification table
-- This migration adds FCM token support to the existing notification system

-- Add FCM token columns to the existing notification table
alter table public.notification 
add column if not exists fcm_token text,
add column if not exists device_type text default 'web',
add column if not exists user_agent text,
add column if not exists token_active boolean default true;

-- Add index for FCM token lookups
create index if not exists idx_notification_fcm_token on public.notification(fcm_token);
create index if not exists idx_notification_token_active on public.notification(token_active);

-- Function to get active FCM tokens for a user
create or replace function public.get_user_fcm_tokens(p_user_id uuid)
returns table(fcm_token text, device_type text) as $$
begin
    return query
    select distinct n.fcm_token, n.device_type
    from public.notification n
    where n.user_id = p_user_id
    and n.fcm_token is not null
    and n.token_active = true;
end;
$$ language plpgsql security definer;

-- Grant execute permission to authenticated users
grant execute on function public.get_user_fcm_tokens(uuid) to authenticated;

-- Add comments
comment on column public.notification.fcm_token is 'FCM token for push notifications';
comment on column public.notification.device_type is 'Device type (web, android, ios)';
comment on column public.notification.user_agent is 'User agent string';
comment on column public.notification.token_active is 'Whether the FCM token is active';
comment on function public.get_user_fcm_tokens(uuid) is 'Returns active FCM tokens for a user';
