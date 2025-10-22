-- Add FCM token management to users table
-- This migration adds FCM token support to the existing users table

-- Add FCM token columns to the existing users table
alter table public.users 
add column if not exists fcm_token text,
add column if not exists device_type text default 'web',
add column if not exists user_agent text,
add column if not exists token_active boolean default true,
add column if not exists last_token_refresh timestamptz default now();

-- Add indexes for performance
create index if not exists idx_users_fcm_token on public.users(fcm_token);
create index if not exists idx_users_token_active on public.users(token_active);

-- Function to get active FCM tokens for a user
create or replace function public.get_user_fcm_tokens(p_user_id uuid)
returns table(fcm_token text, device_type text) as $$
begin
    return query
    select u.fcm_token, u.device_type
    from public.users u
    where u.id = p_user_id
    and u.fcm_token is not null
    and u.token_active = true;
end;
$$ language plpgsql security definer;

-- Grant execute permission to authenticated users
grant execute on function public.get_user_fcm_tokens(uuid) to authenticated;

-- Add comments
comment on column public.users.fcm_token is 'FCM token for push notifications';
comment on column public.users.device_type is 'Device type (web, android, ios)';
comment on column public.users.user_agent is 'User agent string';
comment on column public.users.token_active is 'Whether the FCM token is active';
comment on column public.users.last_token_refresh is 'Last time FCM token was refreshed';
comment on function public.get_user_fcm_tokens(uuid) is 'Returns active FCM tokens for a user';
