# Factory module plan

Status: **plan only, nothing is built yet.** Last updated 30 December 2026.

One module, sold to small Indian factories, starting with shoe factories. It must be small enough for one person to understand and maintain.

## 1. The plan in one minute

| Your goal | Decision |
|---|---|
| Few tables | **4 new tables**, for every factory type. Customers, suppliers, invoices, dues, attendance and salary use tables you already have. |
| Dynamic tables | New fields, stages, sizes and paper types are settings. They need no new table. |
| No unnecessary API calls | One setup call per login, then at most one call to open a screen and one to save. |
| Reusable code | One list-and-form page runs every document. A new document is one definition, not a new page, route and service. |
| Clear names | One naming rule for client, server and database (section 7). |

**Build order:** stock and buying → production → job work and wages → dispatch and GST bill. Each phase is usable alone.

**What was tested.** I ran the 4 tables and their functions on a local Postgres 16, on top of this repo's own accounts migrations (095 and 099):

- A full 100-pair order, from leather purchase to finished stock, with rejects, wages, job work, an invoice and cancellations: 21 of 21 checks passed.
- 20 people taking the same leather at the same moment: 12 succeeded, 8 were told "not enough stock", and stock never went below zero.
- 20 factories, 200,000 documents and 1.6 million stock movements: the slowest of the 6 queries measured took about 7 ms inside the database.

Not tested: hosted Supabase, the API, the screens, and real factory data.

## 2. Who it is for

**First customer:** a shoe factory with about 20 to 150 workers that sells to shops or bigger brands, uses Excel or paper, and already uses Tally or a CA for tax.

**The four questions the product must answer every day:**

1. Where is each order now?
2. How much material is left, and what must be bought?
3. How much does each worker get this week?
4. What did one pair really cost?

**Left out on purpose:** machine sensors, multi-currency, automatic scheduling, e-invoice, a separate mobile app. Add these only when a paying customer asks.

## 3. How the factory works in the system

```
Customer order → Work order → Cutting → Stitching → Lasting → Finishing → Packing → Dispatch → GST bill
                     ↑            ↕ job work out / in
Purchase order → Goods receipt → Store
```

Two ideas remove most of the tables:

1. **A stage is a place.** "After cutting" is a place, just like "Main store". Pairs waiting there are the work in progress, so WIP needs no table. A job worker is also a place, so material lying with them is simply stock at that place.
2. **Every paper is a document that moves stock.** A goods receipt adds, a dispatch removes, and production removes from one place and adds to the next.

### Every register in the report, without a new table

| Register from the report | Where it lives |
|---|---|
| Material, component and sole master | `fac_masters`, kind `material` |
| Style, size and colour master | `fac_masters`, kinds `style` and `article` |
| BOM and routing | Inside the style's `data` |
| Machines, lines, stores, stages, job workers | `fac_masters`, kind `place` |
| Workers, including contract workers with no login | `fac_masters`, kind `worker` |
| Customers and suppliers | Existing `acc_ledgers` |
| Sales, purchase and work orders | `fac_documents` |
| Goods receipt and incoming inspection | `fac_documents`, kind `goods_receipt` |
| Cutting, stitching, lasting and finishing registers | `fac_documents`, kind `production` |
| QC, rejection and rework register | Reject quantity and reason on the production entry |
| Job work challan and pending register | Kinds `jobwork_out` and `jobwork_in` |
| Stock register | `fac_movements` |
| Wage register | `fac_movements` (worker and pay amount) |
| Packing list and dispatch | Kind `dispatch`; cartons in `data` |
| Invoice, payment, dues, credit note | Existing `acc_vouchers` and `acc_bill_allocations` |
| Attendance, salary, PF, ESI | Existing HRMS |
| Audit log and document numbers | Existing `acc_audit_logs` and `acc_counters` |

## 4. Database: four tables

For comparison, the Hospital module has 25 tables of its own.

| Table | In simple words | Main columns |
|---|---|---|
| `fac_masters` | Every **list** (materials, styles, places, workers, settings) | `kind`, `code`, `name`, `unit`, `reorder_level`, `parent_id`, `data` |
| `fac_documents` | Every **paper** | `kind`, `doc_no`, `doc_date`, `due_date`, `status`, `progress`, `party_ledger_id`, `parent_id`, `lines`, `data` |
| `fac_movements` | Every **plus and minus**, never edited | `item_id`, `size`, `lot`, `place_id`, `qty`, `value`, `worker_id`, `pay_amount` |
| `fac_stock` | The **balance now** | `item_id`, `size`, `lot`, `place_id`, `qty`, `value` |

**Why not one or two tables?** Stock and wages are money. They need real number columns, "never below zero" checks and fast totals. JSON gives none of these safely. The balance is a separate table because adding up years of movements on every screen gets slower each month.

The full tested SQL is in the appendix.

### What is a column and what is `data`

| Put it in a real column when | Put it in `data` when |
|---|---|
| It is a quantity, money, date or link | It only describes the record |
| Every factory has it | Only some factories have it |
| Lists filter or sort by it | It is only shown and printed |

Examples for `data`: leather thickness, heel type, last number, BIS licence number, vehicle number, carton marks.

### One style, not fifty items

A style with 5 colours and 10 sizes could become 50 items, each with its own BOM. Here it is **1 style and 5 articles** (one per colour), and size is a column on stock.

The BOM sits on the style. An article stores only what differs:

```json
{
  "size_set": "UK 6-11",
  "bom": [
    { "part": "upper", "material": "<id>", "qty": 1.2, "stage": "cutting", "by_size": { "11": 1.3 } },
    { "part": "sole",  "material": "<id>", "qty": 1,   "stage": "lasting" }
  ],
  "route": [
    { "stage": "cutting",   "place": "<id>", "rate": 5 },
    { "stage": "stitching", "place": "<id>", "rate": 20 }
  ]
}
```

When a work order is made, the server **copies** the BOM and route into it. Changing the style later never changes old costs or wages.

### Settings (one row per factory)

Kind `setting`, code `factory`. It holds size sets, reject reasons, custom fields, dated GST rates and `wages_closed_until`. Stages are `place` rows. The template for each factory type is a starting copy of these.

```json
{ "fields": { "material": [ { "key": "thickness", "label": "Thickness (mm)", "type": "number" } ] } }
```

The form, list, Excel export and server check all read this one entry.

### Rules that keep it at four tables

1. A new list is a new master `kind`. A new paper is a new document `kind`.
2. A new detail is a custom field, not a column.
3. Add a table only if the data is not a list, paper, movement or balance, **and** it needs its own database checks.
4. Only `fn_fac_post_document` and `fn_fac_cancel_document` change stock. No service writes to it directly.
5. Mistakes are cancelled, which writes opposite rows. Nothing is deleted.

### Limits to accept

- Order lines are JSON. "Pending pairs by article" must open the lines of open orders. That is fine for hundreds of open orders, not for hundreds of thousands.
- Keep a document under about 200 lines, because the whole line list is saved each time.
- Lines cannot be edited after stock has moved against them. Cancel and re-enter, or make a second document.
- A factory posts one document at a time. This prevents deadlocks and overselling. Different factories do not wait for each other.

## 5. What each document does

| Kind | Stock effect | Updates |
|---|---|---|
| `sales_order` | None | |
| `purchase_order` | None | |
| `goods_receipt` | + store | Purchase order progress |
| `work_order` | None; copies BOM and route | |
| `production` | − previous stage, − materials, + next stage, + rejects | Work order progress at the last stage; wages |
| `jobwork_out` | − store or stage, + job worker | Return due date |
| `jobwork_in` | − job worker, + next stage | Challan progress; job charge joins the cost |
| `dispatch` | − finished goods | Sales order progress; GST bill |
| `sales_return` | + finished goods or rejects | Credit note |
| `stock_count` | + or − the difference | |
| `wage_sheet` | None | Closes the wage period |

The user enters only what they know, for example "work order 12, cutting, size 8, 25 good, 0 rejected, Ramesh". The **server** works out the movements. The client never sends stock movements, so a wrong screen cannot damage stock.

### Worked example (these are the tested numbers)

Order: 100 pairs, sizes 8 to 11. Leather ₹120 per sq ft, soles ₹80 per pair.

| Step | What happens | Money |
|---|---|---|
| Cutting | 125 sq ft used. The BOM says 120, so **4.2% over** | 15,000 + 500 wages |
| Stitching | 2 pairs of size 8 rejected; 98 good pairs paid at ₹20 | 1,960 wages |
| Final stage | 98 soles used | 7,840 |
| Finished | 98 pairs in stock, work order 98% done | **25,300** |

Cost is ₹258.16 per good pair. The good pairs carry the cost of the two rejects. This covers only leather, soles and two wages. Lining, thread, glue, packing and overhead must be added for a real price.

### Rules to confirm with each factory

- Is a rejected pair paid or not? (Default: not paid.)
- How much extra may be received or produced? (Default: 0%.)
- Are wages by pair, by day, or both?

## 6. API: few calls, one shape

### Endpoints

All under `/api/factory`. Every answer is `{ success, data }`, or `{ success, error }`.

| Method and path | Use |
|---|---|
| `GET /setup` | Settings, document definitions, places, workers, styles, customer and supplier names |
| `GET /board` | Dashboard and WIP board in one answer |
| `GET /masters/:kind` · `POST` · `PATCH /:id` | Any list |
| `GET /documents/:kind` · `POST` | Any paper: list and save |
| `GET /documents/:kind/:id` · `PATCH` | Open; edit a draft or details that do not affect stock |
| `POST /documents/:kind/:id/cancel` | Cancel |
| `GET /stock` | Balance by item, size, lot and place |
| `GET /reports/:name` | Ledger, wages, cost per pair, material used against BOM, pending job work |

### Call budget

| Moment | Calls |
|---|---|
| First factory screen after login | 1 `setup` + 1 for the screen |
| Open any other list | 1, or 0 if seen recently |
| Open a record from the list | 1 |
| Open a new form | **0**; every dropdown comes from `setup` |
| Save | 1 save + 1 refresh of the list on screen |
| Type in search | 1 after a 300 ms pause |

How this stays true:

- `setup` is kept until a master or setting is saved. It is read by one database function that returns one JSON, because `Server/supabase/config.toml` cuts normal reads at 1,000 rows.
- Materials can be thousands, so they are searched on the server, not put in `setup`.
- A save returns the full saved record, and the client puts it straight into its cache. It does not fetch it again.
- Lists return only the columns shown. `lines` and `data` come only when a record is opened.
- Totals are added in the database, never by downloading rows.
- No polling. Only a wall-mounted board refreshes, once a minute while visible, with the existing `useVisibleInterval`.
- `dedupeFetch.ts` and `readCache.ts` already merge repeated reads. Do not add a third cache.

### Safe saving

- Each form makes one `request_key`. A double click or a retry on bad internet saves once.
- `PATCH` sends the `version` it opened. If someone else saved first, the user is told and nothing is overwritten.
- Stock and the invoice are two steps. If the invoice fails, the dispatch shows "Bill pending" with a retry button. Accounts already refuses a second voucher for the same source.
- A dispatch with a live invoice cannot be cancelled until the invoice is cancelled.

## 7. Code: folders, names and reuse

### New files

```
Client/src/modules/factory/
  pages/
    FactoryBoardPage.tsx        orders, WIP, low stock
    FactoryDocumentPage.tsx     every document kind
    FactoryMasterPage.tsx       every list
    FactoryReportPage.tsx       every report
    FactorySettingsPage.tsx
  components/
    SizeQuantityGrid.tsx        pairs by size, used on 6 documents
    DocumentLines.tsx           item, quantity, rate
    StyleRecipeEditor.tsx       BOM and route
    ProductionEntry.tsx         large buttons for phone use on the floor
  factoryQueries.ts             built with createCrudHooks
  factoryTypes.ts
Client/src/shared/api/factoryApi.ts
Client/src/app/routes/factory.routes.tsx

Server/src/
  routes/factory.ts
  controllers/factoryController.ts
  services/factoryRecordService.ts      lists, search, save, cancel
  services/factoryMovementPlanner.ts    input → movements; no database, easy to test
  services/factoryReportService.ts
  config/factoryKinds.ts                definition of every kind
  config/factoryTemplates.ts            shoe, dye and toy starting settings

Server/supabase/migrations/107_factory_core.sql
```

That is 5 pages, not one per screen in the report.

### One definition per document

The server owns it and sends it in `setup`, so client and server cannot disagree.

```ts
goods_receipt: {
  label: 'Goods receipt',
  prefix: 'GRN',
  party: 'vendor',
  parent: 'purchase_order',
  lineType: 'material',
  columns: ['doc_no', 'doc_date', 'party', 'total_qty', 'status'],
  permission: 'store',
  plan: planGoodsReceipt,   // stays on the server
}
```

**Do not make everything configuration.** `RecordWorkbench.tsx` explains why entry forms are normal React: real rules become unreadable in config. So lists, filters, permissions and simple fields come from the definition. The style recipe and production entry are normal components.

### Reuse what is already here

| Need | Use |
|---|---|
| Page with Entry and Search tabs | `shared/components/workbench` (`RecordWorkbench`, `SearchPane`, `EntryGrid`) |
| Page to copy the pattern from | `modules/hospital/patients/PatientWorkbenchPage.tsx` |
| Entry or Search state | `shared/hooks/useEntrySearch.ts` |
| Fetch and save hooks | `shared/hooks/createCrudHooks.ts` |
| Forms, dialogs, dropdowns, keyboard | `shared/components/ui` |
| Validation | `shared/validation/rules.ts`, `useFormValidation.ts` |
| Scanner and labels | `shared/hooks/useBarcodeScanner.ts`, `shared/utils/barcode.ts` |
| Excel | `shared/utils/exportWorkbook.ts` |
| Challan, job card and label print | `shared/print`; add keys to `printFormat.ts` |
| Paging, search cleaning, rounding, errors | `Server/src/utils/serviceHelpers.ts` |
| Invoice posting | `fn_acc_post_voucher` through the accounts service |

### Clean up first, only where the module needs it

These are copied today. Move each to one shared place, then use it in the new module.

| Copied code | Copies now | New home |
|---|---|---|
| `resolveScope` in controllers | 8 | `Server/src/utils/requestScope.ts` |
| `sendError` in controllers | 6 | `Server/src/utils/answer.ts` (from `hospitalAnswer.ts`) |
| `asString` in controllers | 3 | `Server/src/utils/serviceHelpers.ts` |
| Request wrapper and `toQueryString` | `hospitalApi.ts`, `accountsApi.ts` | `Client/src/shared/api/apiClient.ts` |

Change old files only when you are already working in them. Renaming the whole project at once would risk working modules and give customers nothing.

### Naming rules

| Thing | Rule | Example |
|---|---|---|
| Page | Module + thing + `Page` | `FactoryBoardPage.tsx` |
| Component | What it shows | `SizeQuantityGrid.tsx` |
| Hook | `use` + what it gives | `useFactorySetup.ts` |
| Server file | Module + job | `factoryMovementPlanner.ts` |
| Table | `fac_` + plural | `fac_documents` |
| Database function | `fn_fac_` + verb | `fn_fac_post_document` |
| Kind | Single, small letters | `work_order` |
| Avoid | `helper`, `common`, `misc`, `new`, `final`, `v2` | |

One file does one job. If a file passes about 300 lines, look for a second job inside it.

## 8. Who can do what

Use the same pattern as Hospital: `authz.factory.<action>` with `alwaysEnforce: true`.

| Permission | Allows | Usual role |
|---|---|---|
| `view` | Board and lists, without money | Supervisor |
| `store` | Purchase order, receipt, stock count, job work | Storekeeper |
| `produce` | Production entry | Supervisor, quality inspector |
| `plan` | Styles, sales orders, work orders | Production manager |
| `dispatch` | Dispatch and bill | Accountant |
| `wages` | See and close wages | Accountant, owner |
| `manage` | Settings, cancel, reports with cost | Owner |

Cost, wage and price values are removed **on the server** for people without permission. Hiding a column on screen is not enough.

### Places to register the module

- Server: `authorization/moduleActionMap.ts`, `roleEntitlementDefaults.ts`, `routeAuthorizers.ts`; mount in `server.ts` in the order given in `AGENT_COORDINATION.md`; `AccSourceModule` in `types/accounts.ts`.
- Client: `vite.config.ts` and `tsconfig.app.json` (`@factory`), `app/routes/index.tsx`, `app/providers/module-context.ts` and `ModuleProvider.tsx`, `app/layout/AppLayout.tsx` with a sidebar, and the permission, feature and home-route files in `shared/utils`.
- Plans: a `factory` add-on and a factory-only plan in `subscription_catalog`, the way migration 101 did it for Hospital.

## 9. Other factories, same tables

| | Shoes | Dye | Small toys |
|---|---|---|---|
| Item | Style and colour | Shade | Toy model |
| `size` holds | 8, 9, 10 | 1 kg, 25 kg pack | Usually empty |
| `lot` holds | Work order or leather lot | Batch number | Moulding batch |
| Recipe | Per pair | Percent of batch | Per piece |
| Stages | Cutting, stitching, lasting | Mixing, drying, grinding, packing | Moulding, painting, assembly, packing |
| Extra need | Size grid | Expiry (`expires_on` exists), lab test | Safety certificate details |

Build and sell shoes first. Dye and toys start as a template file, then a visit to a real factory.

## 10. Build phases

| Phase | Build | Finished when |
|---|---|---|
| **0. Safety** | Section 11 | All items closed |
| **1. Stock and buying** | Migration 107, shared clean-up, module registration, masters, purchase order, receipt, stock count, low stock, Excel import | A storekeeper enters a real week of purchases, and stock matches a physical count |
| **2. Production** | Styles, sales orders, work orders, production entry on phone, rejects and rework, board | One real order is followed from cutting to finished goods, and every pair is accounted for |
| **3. Job work and wages** | Challans, return reminders, wage sheet, link to salary | One real week of wages matches the factory's own notebook |
| **4. Dispatch and bill** | Packing, dispatch, GST bill, returns, cost per pair, Tally export | A CA checks one month of bills and the export |
| **5. When customers ask** | E-way bill, BIS label details, offline entry, WhatsApp updates through the official API | A paying customer needs it |

**Start charging after phase 2.** Phases 1 and 2 already answer the first two daily questions.

### Tests for every phase

- Planner tests: input goes in, expected movements come out. No database needed.
- Database tests: the 21 scenario checks used for this plan, rebuilt as a test file in phase 1.
- One rule that must always hold: total of `fac_movements` equals `fac_stock`, in quantity and value.
- Every endpoint is tried as a second factory and must return nothing of the first.
- Before each release: `npm run migration:check`, the server's `type-check` and `test:unit`, and `npm run lint`.

### Wages into salary

Closing a week makes one `wage_sheet` document. Workers who have a user account get one line each in the existing `payroll_adjustments`. Contract workers without a login are paid with a payment voucher. Both must be written in the same database function as the wage sheet, so a retry cannot pay twice. This function is not written or tested yet.

## 11. Fix before the first customer

This file may be public, so it names the work, not the weak spots. Details were given to the owner in chat.

1. **Security clean-up.** Make the repository private, replace every key and password, and keep secrets only on the server. Then review login checks on the API and live connections.
2. **Prove that companies cannot see each other's data.** Test with two companies in every module you sell.
3. **Update the PF wage limit.** The code uses ₹15,000; it is reported as ₹25,000 from 17 September 2026.
4. **WhatsApp:** the current connection is unofficial and numbers can be blocked. Do not sell it as a feature.
5. **Backups.** Turn on daily database backups and try restoring one.

## 12. Corrections to the research report

I could read search results but not open the government pages. **Ask a CA to confirm every tax and legal point before release.**

| Report says | Better |
|---|---|
| Leather shoes (6403) are 18% GST | It depends on price: **5% up to ₹2,500 per pair, 18% above**, since 22 September 2025. Decide per pair on the selling price, not the bill total. I found no footwear change in the November 2026 updates. |
| (Job work rate not covered) | Sources disagree. Most say footwear job work is **18%**, and only leather processing is 5%. |
| IS 1989 for safety shoes | IS 1989 covers leather boots for miners and heavy metal work. General safety shoes are IS 15298. |
| BIS as one simple rule | Small-unit exemptions and dates differ by product; one date is reported as 31 July 2027. Store the licence details, but do not promise compliance. |
| Leather 0.5 sq ft per shoe in one place, 1.2 per pair in another | Use each factory's own figure per style. Published figures vary widely. |
| Yield compares planned and issued | Compare the **BOM quantity for good pairs** with the **quantity actually used**. |
| A BOM for every variant | One BOM per style, with exceptions by colour and size. |
| Microservices and many schemas | One server and four tables. One person cannot maintain microservices. |

Other rules to design for:

- **Job work:** material must return within 1 year, capital goods within 3. The challan stores the due date and the board warns early.
- **Small suppliers:** payment is due within 15 days, or up to 45 with a written agreement. Show it on supplier dues.
- **E-invoice:** applies above ₹5 crore turnover, so it can wait.
- **Rates change.** Keep GST rates in settings with a start date, never in code.

## 13. Before writing code

Visit **three shoe factories** and collect:

- One blank copy of every register and slip they use
- One finished order with its real leather use, wages and rejects
- One week of the wage notebook
- How they write sizes, and how they pack cartons
- Who would do the entry, and on which phone
- What they pay for software today

If the three factories disagree on something, make it a setting. If they agree, build it in.

## Sources

GST: [footwear rates](https://tapandbill.in/guides/gst-on-footwear/), [footwear guide](https://ezzyerp.in/blog/gst-on-footwear-2026), [November 2026 changes](https://www.gstpress.com/news/cmvskc4gw1e33i35fmy7f1qmc/cbic-notifies-sweeping-gst-rate-changes-exemptions-and-reverse-charge-updates-effective-november-1-2026), [job work rates](https://hisabkitab.co/hsn-code/9988), [job work rules](https://www.gstcouncil.gov.in/sites/default/files/e-version-gst-flyers/Job_Work.pdf), [e-invoice](https://tallysolutions.com/business-guides/what-changed-in-e-invoicing-compliance-in-2026/)
· BIS: [quality orders](https://leatherindia.org/wp-content/uploads/2025/09/QCOs-for-Footwear-Sector.pdf), [date extension](https://bwretailworld.com/manufacturing-2/govt-extends-qco-deadline-for-non-leather-footwear-mses-till-july-2027)
· PF: [wage limit](https://www.keka.com/pf-wage-ceiling-raised-to-25000)
· Leather use: [per pair](https://ora.it.com/footwear-materials/how-much-leather-is-used-in-a-shoe)
· Database: [JSONB in Postgres](https://www.snowflake.com/en/blog/engineering/postgres-jsonb-columns-and-toast/)
· Shoe ERP: [size and colour](https://softhealer.com/blog/articals-11/the-complete-guide-to-erp-software-for-footwear-manufacturing-13877)

## Appendix: tested SQL

Starting point for `107_factory_core.sql`. Create the file with `npm run migration:new factory_core`. It is safe to run more than once.

<details>
<summary>Show the SQL</summary>

```sql
-- Four tables. Everything else the module needs already exists.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. MASTERS: every "list of things" (material, article, place, worker, setting)
CREATE TABLE IF NOT EXISTS public.fac_masters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind ~ '^[a-z][a-z_]{1,30}$'),
  code text NOT NULL,
  name text NOT NULL,
  unit text NULL,
  reorder_level numeric(14,3) NOT NULL DEFAULT 0 CHECK (reorder_level >= 0),
  parent_id uuid NULL,
  party_ledger_id uuid NULL REFERENCES public.acc_ledgers(id),
  user_id uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(data) = 'object'),
  is_active boolean NOT NULL DEFAULT true,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, kind, code),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, parent_id) REFERENCES public.fac_masters (organization_id, id)
);
CREATE INDEX IF NOT EXISTS idx_fac_masters_list ON public.fac_masters (organization_id, kind, name) WHERE is_active;
CREATE INDEX IF NOT EXISTS idx_fac_masters_name ON public.fac_masters USING gin (name gin_trgm_ops);

-- 2. DOCUMENTS: every paper the factory writes (order, work order, GRN, challan...)
CREATE TABLE IF NOT EXISTS public.fac_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind ~ '^[a-z][a-z_]{1,30}$'),
  doc_no text NOT NULL,
  doc_date date NOT NULL DEFAULT CURRENT_DATE,
  due_date date NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('draft', 'open', 'done', 'cancelled')),
  progress numeric(5,1) NOT NULL DEFAULT 0,
  party_ledger_id uuid NULL REFERENCES public.acc_ledgers(id),
  parent_id uuid NULL,
  voucher_id uuid NULL REFERENCES public.acc_vouchers(id),
  total_qty numeric(14,3) NOT NULL DEFAULT 0,
  total_amount numeric(16,2) NOT NULL DEFAULT 0,
  lines jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(lines) = 'array'),
  data jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(data) = 'object'),
  request_key uuid NOT NULL,
  version integer NOT NULL DEFAULT 1,
  created_by uuid NULL REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, kind, doc_no),
  UNIQUE (organization_id, request_key),
  UNIQUE (organization_id, id),
  FOREIGN KEY (organization_id, parent_id) REFERENCES public.fac_documents (organization_id, id)
);
CREATE INDEX IF NOT EXISTS idx_fac_documents_list ON public.fac_documents (organization_id, kind, doc_date DESC, id);
CREATE INDEX IF NOT EXISTS idx_fac_documents_open ON public.fac_documents (organization_id, kind, due_date) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS idx_fac_documents_party ON public.fac_documents (organization_id, party_ledger_id) WHERE party_ledger_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_fac_documents_parent ON public.fac_documents (parent_id) WHERE parent_id IS NOT NULL;

-- 3. MOVEMENTS: append-only. One row = one item, one size, one place, + or -.
CREATE TABLE IF NOT EXISTS public.fac_movements (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  document_id uuid NOT NULL,
  moved_on date NOT NULL,
  item_id uuid NOT NULL,
  size text NOT NULL DEFAULT '',
  lot text NOT NULL DEFAULT '',
  place_id uuid NOT NULL,
  qty numeric(14,3) NOT NULL CHECK (qty <> 0),
  value numeric(16,2) NOT NULL DEFAULT 0,
  worker_id uuid NULL,
  pay_amount numeric(12,2) NOT NULL DEFAULT 0,
  reason text NULL,
  reverses_id bigint NULL UNIQUE REFERENCES public.fac_movements(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (organization_id, document_id) REFERENCES public.fac_documents (organization_id, id),
  FOREIGN KEY (organization_id, item_id) REFERENCES public.fac_masters (organization_id, id),
  FOREIGN KEY (organization_id, place_id) REFERENCES public.fac_masters (organization_id, id),
  FOREIGN KEY (organization_id, worker_id) REFERENCES public.fac_masters (organization_id, id)
);
CREATE INDEX IF NOT EXISTS idx_fac_movements_document ON public.fac_movements (document_id);
CREATE INDEX IF NOT EXISTS idx_fac_movements_item ON public.fac_movements (organization_id, item_id, moved_on DESC);
CREATE INDEX IF NOT EXISTS idx_fac_movements_date ON public.fac_movements (organization_id, moved_on DESC);
CREATE INDEX IF NOT EXISTS idx_fac_movements_worker ON public.fac_movements (organization_id, worker_id, moved_on) WHERE worker_id IS NOT NULL;

-- 4. STOCK: the balance now. Written only by the functions below.
CREATE TABLE IF NOT EXISTS public.fac_stock (
  organization_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  item_id uuid NOT NULL,
  size text NOT NULL DEFAULT '',
  lot text NOT NULL DEFAULT '',
  place_id uuid NOT NULL,
  qty numeric(14,3) NOT NULL CHECK (qty >= 0),
  value numeric(16,2) NOT NULL DEFAULT 0 CHECK (value >= 0),
  first_in date NOT NULL,
  expires_on date NULL,
  PRIMARY KEY (organization_id, item_id, size, lot, place_id),
  FOREIGN KEY (organization_id, item_id) REFERENCES public.fac_masters (organization_id, id),
  FOREIGN KEY (organization_id, place_id) REFERENCES public.fac_masters (organization_id, id)
);
CREATE INDEX IF NOT EXISTS idx_fac_stock_place ON public.fac_stock (organization_id, place_id) WHERE qty > 0;

-- Only the API (service role) may touch these: RLS on, no policy.
ALTER TABLE public.fac_masters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fac_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fac_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fac_stock ENABLE ROW LEVEL SECURITY;

-- Let Accounts accept entries that come from the factory.
ALTER TABLE public.acc_vouchers DROP CONSTRAINT IF EXISTS acc_vouchers_source_module_check;
ALTER TABLE public.acc_vouchers ADD CONSTRAINT acc_vouchers_source_module_check
  CHECK (source_module IN ('manual', 'crm', 'hrms', 'hospital', 'factory'));
ALTER TABLE public.acc_integration_events DROP CONSTRAINT IF EXISTS acc_integration_events_source_module_check;
ALTER TABLE public.acc_integration_events ADD CONSTRAINT acc_integration_events_source_module_check
  CHECK (source_module IN ('crm', 'hrms', 'hospital', 'factory'));

-- Applies one movement to the ledger and to the balance. Returns its value.
CREATE OR REPLACE FUNCTION public.fn_fac_move(
  p_org uuid, p_document uuid, p_date date, p_move jsonb, p_value numeric, p_reverses bigint DEFAULT NULL
) RETURNS numeric LANGUAGE plpgsql AS $$
DECLARE
  v_item uuid := (p_move->>'item_id')::uuid;
  v_place uuid := (p_move->>'place_id')::uuid;
  v_size text := COALESCE(p_move->>'size', '');
  v_lot text := COALESCE(p_move->>'lot', '');
  v_qty numeric := (p_move->>'qty')::numeric;
  v_have public.fac_stock%ROWTYPE;
  v_value numeric := COALESCE(p_value, 0);
BEGIN
  IF v_qty < 0 THEN
    SELECT * INTO v_have FROM public.fac_stock
    WHERE organization_id = p_org AND item_id = v_item AND size = v_size AND lot = v_lot AND place_id = v_place
    FOR UPDATE;
    IF NOT FOUND OR v_have.qty < -v_qty THEN
      RAISE EXCEPTION 'Not enough stock of %: have %, need %',
        (SELECT name FROM public.fac_masters WHERE id = v_item AND organization_id = p_org),
        COALESCE(v_have.qty, 0), -v_qty USING ERRCODE = 'P0001';
    END IF;
    -- Average cost, or the exact original value when undoing. Emptying a row takes all of it.
    v_value := CASE
      WHEN v_have.qty = -v_qty THEN v_have.value
      WHEN p_value IS NOT NULL THEN LEAST(-p_value, v_have.value)
      ELSE round(v_have.value * -v_qty / v_have.qty, 2) END;
    UPDATE public.fac_stock SET qty = qty + v_qty, value = value - v_value
    WHERE organization_id = p_org AND item_id = v_item AND size = v_size AND lot = v_lot AND place_id = v_place;
    v_value := -v_value;
  ELSE
    INSERT INTO public.fac_stock AS s (organization_id, item_id, size, lot, place_id, qty, value, first_in, expires_on)
    VALUES (p_org, v_item, v_size, v_lot, v_place, v_qty, v_value, p_date, (p_move->>'expires_on')::date)
    ON CONFLICT (organization_id, item_id, size, lot, place_id) DO UPDATE
      SET qty = s.qty + EXCLUDED.qty, value = s.value + EXCLUDED.value,
          first_in = CASE WHEN s.qty = 0 THEN EXCLUDED.first_in ELSE s.first_in END,
          expires_on = COALESCE(EXCLUDED.expires_on, s.expires_on);
  END IF;

  INSERT INTO public.fac_movements (organization_id, document_id, moved_on, item_id, size, lot, place_id,
    qty, value, worker_id, pay_amount, reason, reverses_id)
  VALUES (p_org, p_document, p_date, v_item, v_size, v_lot, v_place, v_qty, v_value,
    (p_move->>'worker_id')::uuid, COALESCE((p_move->>'pay_amount')::numeric, 0), p_move->>'reason', p_reverses);
  RETURN v_value;
END $$;

-- Adds (or, with -1, takes back) what a child document finished on its parent's lines.
CREATE OR REPLACE FUNCTION public.fn_fac_progress(p_org uuid, p_parent uuid, p_done jsonb, p_sign int, p_tolerance numeric)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE v_lines jsonb; v_status text; v_over text; v_progress numeric;
BEGIN
  SELECT lines, status INTO v_lines, v_status FROM public.fac_documents
  WHERE id = p_parent AND organization_id = p_org FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Linked document not found' USING ERRCODE = 'P0002'; END IF;
  IF v_status IN ('draft', 'cancelled') THEN RAISE EXCEPTION 'Linked document is %', v_status USING ERRCODE = 'P0001'; END IF;

  SELECT jsonb_agg(l || jsonb_build_object('done', COALESCE((l->>'done')::numeric, 0) + p_sign * COALESCE(d.qty, 0)) ORDER BY n)
    INTO v_lines
  FROM jsonb_array_elements(v_lines) WITH ORDINALITY AS t(l, n)
  LEFT JOIN (SELECT (x->>'line')::int AS line, sum((x->>'qty')::numeric) AS qty
             FROM jsonb_array_elements(p_done) x GROUP BY 1) d ON d.line = (l->>'line')::int;

  SELECT l->>'line' INTO v_over FROM jsonb_array_elements(v_lines) l
  WHERE (l->>'done')::numeric > (l->>'qty')::numeric * (1 + p_tolerance / 100) LIMIT 1;
  IF v_over IS NOT NULL AND p_sign > 0 THEN
    RAISE EXCEPTION 'Line % would be more than ordered', v_over USING ERRCODE = 'P0001';
  END IF;

  SELECT round(avg(LEAST((l->>'done')::numeric / (l->>'qty')::numeric, 1)) * 100, 1) INTO v_progress
  FROM jsonb_array_elements(v_lines) l;
  UPDATE public.fac_documents SET lines = v_lines, progress = v_progress,
    status = CASE WHEN v_progress >= 100 THEN 'done' ELSE 'open' END,
    version = version + 1, updated_at = now() WHERE id = p_parent;
END $$;

-- Saves a document and all its effects, or nothing.
CREATE OR REPLACE FUNCTION public.fn_fac_post_document(p_org uuid, p_actor uuid, p_doc jsonb, p_moves jsonb DEFAULT '[]')
RETURNS public.fac_documents LANGUAGE plpgsql AS $$
DECLARE
  v_doc public.fac_documents; v_date date := COALESCE((p_doc->>'doc_date')::date, CURRENT_DATE);
  v_fy text; v_next bigint; v_move jsonb; v_closed date;
  v_pool jsonb := '{}'; v_left jsonb := '{}'; v_group text; v_value numeric; v_qty numeric;
BEGIN
  -- One posting at a time per factory: no deadlocks and no overselling.
  PERFORM pg_advisory_xact_lock(hashtextextended('fac:' || p_org::text, 0));

  -- A double click or an offline retry returns the first result.
  SELECT * INTO v_doc FROM public.fac_documents
  WHERE organization_id = p_org AND request_key = (p_doc->>'request_key')::uuid;
  IF FOUND THEN RETURN v_doc; END IF;

  SELECT (data->>'wages_closed_until')::date INTO v_closed FROM public.fac_masters
  WHERE organization_id = p_org AND kind = 'setting' AND code = 'factory';
  IF v_date <= v_closed AND EXISTS (SELECT 1 FROM jsonb_array_elements(p_moves) m WHERE COALESCE((m->>'pay_amount')::numeric, 0) <> 0) THEN
    RAISE EXCEPTION 'Wages are closed up to %', v_closed USING ERRCODE = 'P0001';
  END IF;

  v_fy := to_char(v_date - interval '3 months', 'YYYY') || '-' || to_char(v_date + interval '9 months', 'YY');
  INSERT INTO public.acc_counters AS c (organization_id, voucher_type, financial_year, last_value)
  VALUES (p_org, 'fac_' || (p_doc->>'kind'), v_fy, 1)
  ON CONFLICT (organization_id, voucher_type, financial_year)
  DO UPDATE SET last_value = c.last_value + 1, updated_at = now() RETURNING last_value INTO v_next;

  INSERT INTO public.fac_documents (organization_id, kind, doc_no, doc_date, due_date, status, party_ledger_id,
    parent_id, total_qty, total_amount, lines, data, request_key, created_by)
  VALUES (p_org, p_doc->>'kind', (p_doc->>'prefix') || '-' || v_fy || '-' || lpad(v_next::text, 5, '0'),
    v_date, (p_doc->>'due_date')::date, COALESCE(p_doc->>'status', 'open'), (p_doc->>'party_ledger_id')::uuid,
    (p_doc->>'parent_id')::uuid, COALESCE((p_doc->>'total_qty')::numeric, 0), COALESCE((p_doc->>'total_amount')::numeric, 0),
    COALESCE(p_doc->'lines', '[]'), COALESCE(p_doc->'data', '{}') || jsonb_build_object('finishes', COALESCE(p_doc->'finishes', '[]')),
    (p_doc->>'request_key')::uuid, p_actor)
  RETURNING * INTO v_doc;

  -- Outgoing first. Its cost, plus wages and extra charges, collects in the group's pool.
  FOR v_move IN SELECT m FROM jsonb_array_elements(p_moves) m ORDER BY (m->>'qty')::numeric > 0 LOOP
    v_group := COALESCE(v_move->>'group', '1');
    IF (v_move->>'qty')::numeric < 0 THEN
      v_value := -public.fn_fac_move(p_org, v_doc.id, v_date, v_move, NULL);
    ELSE v_value := 0; END IF;
    v_value := v_value + COALESCE((v_move->>'pay_amount')::numeric, 0) + COALESCE((v_move->>'extra_cost')::numeric, 0);
    v_pool := v_pool || jsonb_build_object(v_group, COALESCE((v_pool->>v_group)::numeric, 0) + v_value);
    IF (v_move->>'qty')::numeric > 0 AND COALESCE((v_move->>'absorb')::boolean, false) THEN
      v_left := v_left || jsonb_build_object(v_group, COALESCE((v_left->>v_group)::numeric, 0) + (v_move->>'qty')::numeric);
    END IF;
  END LOOP;

  -- Incoming: a bought item has its own price; a made item shares its group's pool.
  FOR v_move IN SELECT m FROM jsonb_array_elements(p_moves) m WHERE (m->>'qty')::numeric > 0 LOOP
    v_group := COALESCE(v_move->>'group', '1'); v_qty := (v_move->>'qty')::numeric;
    IF COALESCE((v_move->>'absorb')::boolean, false) THEN
      v_value := round((v_pool->>v_group)::numeric * v_qty / (v_left->>v_group)::numeric, 2);
      v_pool := v_pool || jsonb_build_object(v_group, (v_pool->>v_group)::numeric - v_value);
      v_left := v_left || jsonb_build_object(v_group, (v_left->>v_group)::numeric - v_qty);
    ELSE v_value := round(v_qty * COALESCE((v_move->>'unit_cost')::numeric, 0), 2); END IF;
    PERFORM public.fn_fac_move(p_org, v_doc.id, v_date, v_move, v_value);
  END LOOP;

  IF v_doc.parent_id IS NOT NULL AND jsonb_array_length(v_doc.data->'finishes') > 0 THEN
    PERFORM public.fn_fac_progress(p_org, v_doc.parent_id, v_doc.data->'finishes', 1, COALESCE((p_doc->>'tolerance')::numeric, 0));
  END IF;

  INSERT INTO public.acc_audit_logs (organization_id, entity_type, entity_id, version_no, action, snapshot_data, performed_by, tamper_hash)
  VALUES (p_org, 'fac_' || v_doc.kind, v_doc.id, 1, 'created', to_jsonb(v_doc) || jsonb_build_object('moves', p_moves), p_actor,
    encode(digest(v_doc::text || p_moves::text, 'sha256'), 'hex'));
  RETURN v_doc;
END $$;

-- Cancels by writing the opposite rows. Nothing is ever deleted.
CREATE OR REPLACE FUNCTION public.fn_fac_cancel_document(p_org uuid, p_actor uuid, p_id uuid, p_reason text)
RETURNS public.fac_documents LANGUAGE plpgsql AS $$
DECLARE v_doc public.fac_documents; m public.fac_movements; v_closed date;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('fac:' || p_org::text, 0));
  SELECT * INTO v_doc FROM public.fac_documents WHERE id = p_id AND organization_id = p_org FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Document not found' USING ERRCODE = 'P0002'; END IF;
  IF v_doc.status = 'cancelled' THEN RETURN v_doc; END IF;
  IF EXISTS (SELECT 1 FROM public.fac_documents WHERE parent_id = p_id AND status <> 'cancelled') THEN
    RAISE EXCEPTION 'Cancel the entries made from this document first' USING ERRCODE = 'P0001';
  END IF;
  IF EXISTS (SELECT 1 FROM public.acc_vouchers WHERE organization_id = p_org AND status <> 'cancelled'
             AND (id = v_doc.voucher_id OR (source_module = 'factory' AND source_entity_id = p_id))) THEN
    RAISE EXCEPTION 'Cancel its invoice in Accounts first' USING ERRCODE = 'P0001';
  END IF;
  SELECT (data->>'wages_closed_until')::date INTO v_closed FROM public.fac_masters
  WHERE organization_id = p_org AND kind = 'setting' AND code = 'factory';
  IF v_doc.doc_date <= v_closed AND EXISTS (SELECT 1 FROM public.fac_movements WHERE document_id = p_id AND pay_amount <> 0) THEN
    RAISE EXCEPTION 'Wages are closed up to %', v_closed USING ERRCODE = 'P0001';
  END IF;

  FOR m IN SELECT * FROM public.fac_movements WHERE document_id = p_id AND reverses_id IS NULL ORDER BY qty DESC LOOP
    PERFORM public.fn_fac_move(p_org, p_id, v_doc.doc_date,
      jsonb_build_object('item_id', m.item_id, 'size', m.size, 'lot', m.lot, 'place_id', m.place_id, 'qty', -m.qty,
        'worker_id', m.worker_id, 'pay_amount', -m.pay_amount, 'reason', p_reason), -m.value, m.id);
  END LOOP;
  IF v_doc.parent_id IS NOT NULL AND jsonb_array_length(COALESCE(v_doc.data->'finishes', '[]')) > 0 THEN
    PERFORM public.fn_fac_progress(p_org, v_doc.parent_id, v_doc.data->'finishes', -1, 0);
  END IF;
  UPDATE public.fac_documents SET status = 'cancelled', version = version + 1, updated_at = now(),
    data = data || jsonb_build_object('cancel_reason', p_reason) WHERE id = p_id RETURNING * INTO v_doc;
  INSERT INTO public.acc_audit_logs (organization_id, entity_type, entity_id, version_no, action, snapshot_data, performed_by, tamper_hash)
  VALUES (p_org, 'fac_' || v_doc.kind, p_id, (SELECT max(version_no) + 1 FROM public.acc_audit_logs WHERE entity_id = p_id),
    'cancelled', to_jsonb(v_doc), p_actor, encode(digest(v_doc::text, 'sha256'), 'hex'));
  RETURN v_doc;
END $$;

-- The browser must not call these directly, only the API.
REVOKE EXECUTE ON FUNCTION
  public.fn_fac_move(uuid, uuid, date, jsonb, numeric, bigint),
  public.fn_fac_progress(uuid, uuid, jsonb, int, numeric),
  public.fn_fac_post_document(uuid, uuid, jsonb, jsonb),
  public.fn_fac_cancel_document(uuid, uuid, uuid, text)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.fn_fac_move(uuid, uuid, date, jsonb, numeric, bigint),
  public.fn_fac_progress(uuid, uuid, jsonb, int, numeric),
  public.fn_fac_post_document(uuid, uuid, jsonb, jsonb),
  public.fn_fac_cancel_document(uuid, uuid, uuid, text)
TO service_role;

NOTIFY pgrst, 'reload schema';
```

</details>
