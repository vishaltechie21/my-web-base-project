-- Initialize leave balances for all existing employees
-- This migration creates leave balance records for all active employees based on their organization's active leave types
-- Only creates balances that don't already exist to avoid duplicates

-- Get current year
DO $$
DECLARE
    current_year INTEGER := EXTRACT(YEAR FROM NOW());
    employee_record RECORD;
    leave_type_record RECORD;
    balance_count INTEGER := 0;
    total_created INTEGER := 0;
BEGIN
    -- Loop through all employees (agents and managers) who belong to an organization
    FOR employee_record IN 
        SELECT 
            u.id as user_id,
            u.organization_id,
            u.role
        FROM public.users u
        WHERE u.organization_id IS NOT NULL
        AND u.role IN ('agent', 'manager')
        AND u.status = 'active'
    LOOP
        -- For each employee, get all active leave types in their organization
        FOR leave_type_record IN
            SELECT 
                lt.id as leave_type_id,
                lt.max_days_per_year,
                lt.organization_id
            FROM public.leave_types lt
            WHERE lt.organization_id = employee_record.organization_id
            AND lt.is_active = true
        LOOP
            -- Check if balance already exists
            SELECT COUNT(*) INTO balance_count
            FROM public.leave_balances lb
            WHERE lb.user_id = employee_record.user_id
            AND lb.leave_type_id = leave_type_record.leave_type_id
            AND lb.year = current_year;
            
            -- If balance doesn't exist, create it
            IF balance_count = 0 THEN
                INSERT INTO public.leave_balances (
                    user_id,
                    leave_type_id,
                    year,
                    allocated_days,
                    used_days,
                    carried_forward_days,
                    updated_at
                )
                VALUES (
                    employee_record.user_id,
                    leave_type_record.leave_type_id,
                    current_year,
                    leave_type_record.max_days_per_year,
                    0,
                    0,
                    NOW()
                )
                ON CONFLICT (user_id, leave_type_id, year) DO NOTHING;
                
                total_created := total_created + 1;
            END IF;
        END LOOP;
    END LOOP;
    
    -- Log summary (this will appear in PostgreSQL logs)
    RAISE NOTICE 'Leave balances initialization completed. Created % balance records for existing employees.', total_created;
END $$;

-- Add comment for documentation
COMMENT ON TABLE public.leave_balances IS 'Employee leave balances per leave type per year. This migration initializes balances for all existing employees based on their organization''s active leave types.';

