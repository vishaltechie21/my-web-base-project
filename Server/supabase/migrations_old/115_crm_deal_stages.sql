-- 115_crm_deal_stages.sql
-- CRM: each company can have its own deal stages. They are saved in `portal_settings`,
-- so there is no new table and no new column, and no deal is changed.
-- The fixed list of six names on `leads` becomes a check that also knows the company's own stages.
-- Safe to run twice. Needs 20261115_portal_settings.sql.

BEGIN;

CREATE OR REPLACE FUNCTION public.fn_crm_check_deal_stage() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.deal_stage IS NULL
    OR NEW.deal_stage IN ('Qualified', 'Site Visit', 'Quotation', 'Negotiation', 'Closed Won', 'Closed Lost')
    OR (TG_OP = 'UPDATE' AND NEW.deal_stage IS NOT DISTINCT FROM OLD.deal_stage)
    OR EXISTS (
      SELECT 1 FROM public.portal_settings s
      WHERE s.organization_id = NEW.organization_id AND s.key = 'crm_deal_stages'
        AND s.value -> 'stages' @> jsonb_build_array(jsonb_build_object('key', NEW.deal_stage))
    )
  THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'The deal stage "%" does not exist in this company', NEW.deal_stage USING ERRCODE = '23514';
END $$;

-- The old check is found by what it says, because it may have another name.
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.leads'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%deal_stage%Site Visit%'
  LOOP
    EXECUTE format('ALTER TABLE public.leads DROP CONSTRAINT %I', r.conname);
  END LOOP;
END $$;

CREATE OR REPLACE TRIGGER trg_leads_check_deal_stage BEFORE INSERT OR UPDATE OF deal_stage ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.fn_crm_check_deal_stage();

COMMIT;
