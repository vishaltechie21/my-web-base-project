# Deal stages each company sets for itself

Goal: one CRM for property, loan agencies, insurance, software and any other sale.
A company that changes nothing works exactly as before.

## Idea

- **Key**: what `leads.deal_stage` holds. It never changes, so reports, holds and history stay right.
- **Label**: what people see. It can be renamed at any time, also in Hindi.
- The six usual keys stay: Qualified, Site Visit, Quotation, Negotiation, Closed Won, Closed Lost.
  A loan agency calls Closed Won "Loan Disbursed", and everything that counts won deals still works.

## Database

No new table and no new column. The stages are one row of `portal_settings` (`crm_deal_stages`).
The fixed list on `leads.deal_stage` becomes a trigger that also knows the company's own stages.

- Database in use: run `Server/supabase/migrations_old/115_crm_deal_stages.sql` once, **before** the new version goes live.
- New database: it is part of `Server/supabase/migrations/006_leads.sql`.

## Rules

| | |
|---|---|
| First stage, won, lost | Always there. Won and lost are last. Only the name can change. |
| Own stages | Name of 2 to 40 letters. At most 12 stages are on. They ask nothing. |
| Site Visit, Quotation, Negotiation | For property. They can be switched off. |
| Winning | Asks for unit and amount, or only for the amount. The unit is needed while Quotation or Negotiation is on. |
| Switching off | A stage with deals needs a stage for them. Deals that hold a unit must release it first. |
| Deleting | Never. A stage is switched off, so old deals can still be read. |

Only the login of the company, or an administrator for that company, can change the stages.

## Where

| Part | File |
|---|---|
| Rules | `Server/src/services/dealStageRules.ts` |
| Read, save, move deals | `Server/src/services/dealStageService.ts`, address `/api/deal-stages/:organizationId` |
| Web: names, colours, starting sets | `Client/src/shared/utils/dealStages.ts` |
| Web: read them on any screen | `Client/src/shared/hooks/useDealStages.ts` |
| Settings page | `/deals/stages` in `Client/src/modules/crm/deals/pages/DealStageSettings.tsx` |
| Tests | `dealStageRules.test.ts`, `dealStages.test.ts`, `npm run test:entries -- crm` |

A new kind of business needs only one more entry in `STAGE_SETS`.

## Still to do

- Mobile app: it shows the six usual names. Property companies can go on using it.
  A company with its own stages should use the web app until the mobile app reads `/api/deal-stages`.
- Other words made for property, such as Site, Unit and Purpose of Buying, are not part of this step.
