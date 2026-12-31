create table if not exists public.assignment_rule_agents (
  id uuid not null default gen_random_uuid (),
  rule_id uuid not null,
  agent_id uuid not null,
  is_active boolean null default true,
  assignment_order integer null default 0,
  created_at timestamp with time zone not null default now(),
  constraint assignment_rule_agents_pkey primary key (id),
  constraint assignment_rule_agents_rule_id_agent_id_key unique (rule_id, agent_id),
  constraint assignment_rule_agents_agent_id_fkey foreign KEY (agent_id) references users (id) on delete CASCADE,
  constraint assignment_rule_agents_rule_id_fkey foreign KEY (rule_id) references assignment_rules (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_assignment_rule_agents_rule_id on public.assignment_rule_agents using btree (rule_id) TABLESPACE pg_default;

create index IF not exists idx_assignment_rule_agents_agent_id on public.assignment_rule_agents using btree (agent_id) TABLESPACE pg_default;

create index IF not exists idx_assignment_rule_agents_is_active on public.assignment_rule_agents using btree (is_active) TABLESPACE pg_default;