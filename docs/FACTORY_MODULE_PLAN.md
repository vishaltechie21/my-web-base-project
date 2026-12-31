# Factory module plan

Status: **Phases 1 to 5 are built: stock and buying, production, job work and wages, dispatch and GST bills, and then factory types, labels, e-way bill details, entries without internet and WhatsApp.** They are tested on a local database and in a browser, not yet on hosted Supabase or in a real factory. No CA has checked the bills yet. What needs an outside account (e-way bill portal, WhatsApp Business) is listed under Phase 5. Last updated 31 December 2026.

What each phase contains, and where it differs from the first plan, is in [section 10](#what-phase-1-contains).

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

**What was tested before building.** I ran the 4 tables and their functions on a local Postgres 16, on top of this repo's own accounts migrations (095 and 099):

- A full 100-pair order, from leather purchase to finished stock, with rejects, wages, job work, an invoice and cancellations: 21 of 21 checks passed.
- 20 people taking the same leather at the same moment: 12 succeeded, 8 were told "not enough stock", and stock never went below zero.
- 20 factories, 200,000 documents and 1.6 million stock movements: the slowest of the 6 queries measured took about 7 ms inside the database.

These numbers are for the full plan, including phases that are not built. Every built phase has its own checks: see section 10.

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
| Machines, lines, stores, job workers | `fac_masters`, kind `place` |
| Stages, such as cutting | `fac_masters`, kind `stage` |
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

The SQL is in old migrations 107 to 113.

### What is a column and what is `data`

| Put it in a real column when | Put it in `data` when |
|---|---|
| It is a quantity, money, date or link | It only describes the record |
| Every factory has it | Only some factories have it |
| Lists filter or sort by it | It is only shown and printed |

Examples for `data`: leather thickness, heel type, last number, BIS licence number, vehicle number, carton marks.

### One style, not fifty items

A style with 5 colours and 10 sizes could become 50 items, each with its own BOM. Here it is **1 style and 5 articles** (one per colour), and size is a column on stock.

The sizes, BOM and stages sit on the style (called "Product" on screen). Names are kept next to the ids, so old papers stay readable:

```json
{
  "sizes": "6, 7, 8, 9, 10, 11",
  "colours": [ { "id": "<article id>", "name": "Black" } ],
  "bom": [
    { "item_id": "<id>", "name": "Nappa black", "unit": "sq ft", "qty": 1.2, "stage_id": "<id>" }
  ],
  "route": [
    { "stage_id": "<id>", "name": "Cutting",   "rate": 5 },
    { "stage_id": "<id>", "name": "Stitching", "rate": 20 }
  ]
}
```

When a work order is made, the server **copies** the BOM and route into it. Changing the style later never changes old costs or wages.

### Settings (one row per factory)

Kind `setting`, code `factory`. It holds size sets, reject reasons, custom fields, dated GST rates and `wages_closed_until`. Stages are rows of their own kind, `stage`; stock can lie at a stage just as in a store. The template for each factory type is a starting copy of these.

```json
{ "fields": { "material": [ { "key": "thickness", "label": "Thickness (mm)", "type": "number" } ] } }
```

The form, list, Excel export and server check all read this one entry.

### Rules that keep it at four tables

1. A new list is a new master `kind`. A new paper is a new document `kind`.
2. A new detail is a custom field, not a column.
3. Add a table only if the data is not a list, paper, movement or balance, **and** it needs its own database checks.
4. Only `fn_fac_post_document` and `fn_fac_cancel_document` change stock. `fn_fac_post_production` checks the work order first and then uses the same save. No service writes to it directly.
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
| `production` | − previous stage (good and rejected), − materials, + this stage or, after the last one, the store | Work order progress at the last stage; wages |
| `jobwork_out` | − store or stage, + job worker | Return due date |
| `jobwork_in` | − job worker, + next stage | Challan progress; job charge joins the cost |
| `dispatch` | − finished goods | Sales order progress; the GST bill is made from it |
| `sales_return` | + good pieces; damaged ones do not come back into stock | Credit note |
| `material_issue` | − store | For material that is in no recipe. Production takes recipe material by itself |
| `stock_count` | + or − the difference | |
| `product_count` | The same for finished products, by size | |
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
| `GET /setup` | Settings, definitions of every kind, stores, stages, workers, job workers, supplier and customer names |
| `PUT /settings` | Save settings |
| `POST /suppliers` | Add a supplier; it becomes a vendor ledger in Accounts |
| `POST /customers` | Add a customer; it becomes a customer ledger in Accounts |
| `GET /board` | Dashboard and WIP board in one answer |
| `GET /masters/:kind` · `POST` · `PUT /:id` | Any list. A `style` is saved with its colours, stages and materials in one call |
| `POST /masters/material/import` | Many materials at once, with opening stock; all or nothing |
| `GET /documents/:kind` · `POST` | Any paper: list and save |
| `GET /documents/:kind/:id` · `PUT` | Open; edit details that do not affect stock, close or reopen an order |
| `POST /documents/:kind/:id/cancel` | Cancel |
| `GET /documents/:kind/:id/labels` | MRP and BIS details of its products, for the stickers |
| `GET /stock?kind=article` | The same for finished products, with what is being made |
| `GET /stock` · `/stock/:id` · `/stock/place/:id` | Balance by material; one material's lots and ledger; everything in one store, `?kind=article` for products |
| `GET /wages?to=` | Wages that are not closed yet: every worker, the work behind it, and the accounts to pay from |
| `PUT /suppliers/:id` · `/customers/:id` | GSTIN, state, address and phone, kept in Accounts |
| `GET /documents/:kind/:id/bill` | The bill as it would be, and what is missing. Saves nothing |
| `POST /documents/:kind/:id/bill` · `/bill/cancel` | Make or cancel the bill in Accounts |
| `GET /reports/bills` · `/tally` · `/costs` | Bills with an HSN summary; two files for Tally; cost and profit. At most a year at once |
| `GET /staff` · `/staff/roles` · `POST` · `PUT /:id` · `POST /:id/password` | Staff logins of the factory. The same code serves `/api/hospital/staff` |

### Call budget

| Moment | Calls |
|---|---|
| First factory screen after login | 1 `setup` + 1 for the screen |
| Open any other list | 1, or 0 if seen recently |
| Open a record from the list | 1 |
| Open a new form | **0**; every dropdown comes from `setup`. A goods receipt asks once for the supplier's open orders |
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

- Each form makes one `request_key`. A double click or a retry on bad internet saves once, also when it is the entry that closed its order.
- `PUT` sends the `version` it opened. If someone else saved first, the user is told and nothing is overwritten.
- Stock and the invoice are two steps. If the invoice fails, the dispatch shows "Bill pending" with a retry button. Accounts already refuses a second voucher for the same source.
- A dispatch with a live invoice cannot be cancelled until the invoice is cancelled.

## 7. Code: folders, names and reuse

### Files

```
Client/src/modules/factory/
  pages/
    FactoryBoardPage.tsx        stock value, low stock, orders to arrive
    FactoryDocumentPage.tsx     every document kind
    FactoryMasterPage.tsx       every list
    FactoryStockPage.tsx
    FactorySettingsPage.tsx
    FactoryReportPage.tsx       bills for the CA, Tally files, cost and profit
    FactoryStaffPage.tsx        staff logins, on the shared StaffLogins
    FactoryTutorialsPage.tsx    help videos, on the shared TutorialLessons
  components/                   forms, lines, pickers, Excel import, stock ledger
    ProductForm.tsx             colours, sizes, stages and recipe
    ProductionForm.tsx          work done, made for a phone
    JobWorkOutForm.tsx          sends pieces and material to a job worker
    JobWorkInForm.tsx           what came back, and what became of the rest
    WageSheetForm.tsx           closes the wages of a period
    SalesReturnForm.tsx         good and damaged pieces that came back
    BillDialog.tsx, BillSheet.tsx    shows, makes, prints and cancels a bill
    GstSettingsSection.tsx      GST scheme and dated rates
    PaperTools.tsx              WhatsApp, labels and transport of a saved paper
    TransportForm.tsx           vehicle and e-way bill, with the details for the portal
    LabelDialog.tsx, LabelStickers.tsx   stickers for pieces and cartons
    OutboxBanner.tsx            entries that wait for the internet
    StageChoice.tsx, EntryRows.tsx   shared by the forms for work and returns
    WorkOrderProgress.tsx       where every piece is
  workOrder.ts                  works out where the pieces are; no React
  jobWork.ts, wageSheet.ts      sums for those forms; no React
  billTypes.ts, billSums.ts     bills and reports; no React
  factoryOutbox.ts              keeps and sends entries made without internet; no React
  ewayBill.ts, labels.ts, paperMessage.ts   what the portal, the stickers and WhatsApp get; no React
  documentDraft.ts              what the form sends; no React, easy to test
  materialSheet.ts              reads the material Excel sheet
  factoryQueries.ts             every fetch and save hook
  factoryTypes.ts
  factoryTutorials.ts           the help videos and their written steps
Client/src/shared/api/factoryApi.ts
Client/src/shared/components/staffLogins/   staff logins, shared with Hospital
Client/src/shared/components/tutorials/     Tutorials page, shared with Hospital
Client/public/tutorials/factory/            the videos and their preview pictures
Client/src/app/routes/factory.routes.tsx

Server/src/
  routes/factory.ts
  controllers/factoryController.ts
  services/factoryInput.ts              checks what the client sent
  services/factoryDatabase.ts           how the services reach the database
  services/factorySetupService.ts       settings, lists, suppliers and customers
  services/factoryRecordService.ts      papers, stock and dashboard
  services/factoryMovementPlanner.ts    input → movements; no database, easy to test
  services/factoryProductionPlanner.ts  the same for orders, work orders and production
  services/factoryJobWorkPlanner.ts     the same for job work
  services/factoryWageService.ts        open wages, and closing them
  services/factoryDispatchPlanner.ts    the same for dispatches, returns and product counts
  services/factoryBillPlanner.ts        GST, rounding and account entries of a bill; no database
  services/factoryBillService.ts        shows, makes and cancels bills
  services/factoryReportService.ts      bill list, HSN summary, costs
  services/factoryTallyExport.ts        bills as Tally XML
  services/factoryMoney.ts              leaves out rates and amounts for people who may not see them
  services/factoryRecipe.ts             checks sizes, colours, stages and materials of a product
  authorization/factoryStaffRoles.ts    the jobs a login can be made for
  authorization/singleModuleAccess.ts   what a customer with one module may open
  services/moduleStaffService.ts        staff logins of any module
  config/factoryKinds.ts                definition of every kind
  config/factoryTemplates.ts            starting settings of each type of factory
  config/gstStates.ts                   GST state codes

Server/supabase/migrations_old/107_factory_core.sql     tables, saving, cancelling
Server/supabase/migrations_old/108_factory_reads.sql    lists, stock and dashboard
Server/supabase/migrations_old/109_factory_production.sql   products, work orders, production
Server/supabase/migrations_old/110_factory_job_work.sql     challans and receipts
Server/supabase/migrations_old/111_factory_wages.sql        wage sheets, salary and vouchers
Server/supabase/migrations_old/112_factory_dispatch.sql     dispatches, returns and bills
Server/supabase/migrations_old/113_factory_reports.sql      bill list and costs
```

### One definition per document

The server owns it and sends it in `setup`, so client and server cannot disagree.

```ts
goods_receipt: {
  label: 'Goods receipt',
  prefix: 'GRN',
  party: 'supplier',
  parent: 'purchase_order',
  itemKind: 'material',
  permission: 'store',
}
```

**Do not make everything configuration.** `RecordWorkbench.tsx` explains why entry forms are normal React: real rules become unreadable in config. So lists, filters, permissions and simple fields come from the definition. The style recipe and production entry are normal components.

### Reuse what is already here

| Need | Use |
|---|---|
| Page with Entry and Search tabs | `shared/components/workbench` (`RecordWorkbench`, `SearchPane`, `EntryGrid`) |
| Page to copy the pattern from | `modules/hospital/patients/PatientWorkbenchPage.tsx` |
| Entry or Search state | `shared/hooks/useEntrySearch.ts` |
| Forms, dialogs, dropdowns, keyboard | `shared/components/ui` |
| Validation | `shared/validation/rules.ts`, `useFormValidation.ts` |
| Scanner and labels | `shared/hooks/useBarcodeScanner.ts`, `shared/utils/barcode.ts` |
| Excel | `shared/utils/exportWorkbook.ts` |
| Challan, job card and label print | `shared/print`; add keys to `printFormat.ts` |
| Paging, search cleaning, rounding, errors | `Server/src/utils/serviceHelpers.ts` |
| Invoice posting | `fn_acc_post_voucher` through the accounts service |

### Clean up first, only where the module needs it

The factory module uses the shared versions. Hospital and Accounts already use them where marked.

| Copied code | Moved for | New home |
|---|---|---|
| `resolveScope` in controllers | Hospital billing and pharmacy | `Server/src/utils/requestScope.ts` |
| `sendError` in controllers | Hospital | `Server/src/controllers/moduleAnswer.ts` |
| Request wrapper and `toQueryString` | Hospital and Accounts | `Client/src/shared/api/apiClient.ts` |
| Reading an Excel file | Pharmacy purchase bill | `Client/src/shared/utils/readWorkbook.ts` |

Change old files only when you are already working in them. Renaming the whole project at once would risk working modules and give customers nothing.

### Naming rules

| Thing | Rule | Example |
|---|---|---|
| Page | Module + thing + `Page` | `FactoryBoardPage.tsx` |
| Component | What it shows | `SizeTable.tsx` |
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
| `orders` | Products, customer orders, work orders, workers; includes `produce` | Production manager |
| `dispatch` | Send goods, take returns, make bills, bill report and Tally files | Accountant |
| `wages` | See and close wages | Accountant, owner |
| `manage` | Settings, cancel, reports with cost | Owner |

**Built:** `access_factory` is `view`, `manage_factory_store` is `store`, `manage_factory_production` is `produce`, `manage_factory_orders` is `orders`, `manage_factory_dispatch` is `dispatch`, `manage_factory_wages` is `wages`, and `manage_factory` is `manage`, which includes all. Everyone with one of them may view.

A storekeeper sees buying rates but not selling prices or piece rates. A planner sees selling prices and piece rates but not buying rates or stock value. A person with `dispatch` sees buying and selling prices, because they make both kinds of bill, but not costs, stock value or wages. A supervisor who enters work sees no money at all. Wage sheets, daily wages and the login of a worker are only sent to people with `wages`.

Cost, wage and price values are removed **on the server** for people without permission. Hiding a column on screen is not enough.

### Giving a customer only the factory

The administrator can do it in two places:

- **New customer:** Add Organization, plan "Factory Only". All seven factory permissions are ticked, and the CRM team step is left out.
- **Customer you already have:** Organization Access, tick Factory, Save access. Choose single permissions there if needed.

A customer with only Factory gets the factory screens, Accounts and support. The server refuses the other modules, also when somebody types their address. With a second module, both are open.

### Staff logins

The owner, or a Factory Manager, creates a login under Setup > Staff Logins. The job decides the permissions:

| Job | Permissions besides `view` |
|---|---|
| Floor Supervisor | `produce` |
| Store Keeper | `store` |
| Production Planner | `orders` |
| Dispatch and Billing | `dispatch` |
| Wages Clerk | `wages` |
| Factory Viewer | none |
| Factory Manager | all; only the owner can create one |

### Places to register the module

- Server: `authorization/moduleActionMap.ts`, `roleEntitlementDefaults.ts`, `routeAuthorizers.ts`; mount in `server.ts` in the order given in `AGENT_COORDINATION.md`; `AccSourceModule` in `types/accounts.ts`.
- Client: `vite.config.ts` and `tsconfig.app.json` (`@factory`), `app/routes/index.tsx`, `app/providers/module-context.ts` and `ModuleProvider.tsx`, `app/layout/AppLayout.tsx` with a sidebar, and the permission, feature and home-route files in `shared/utils`.
- Plans: a `factory` add-on and a factory-only plan in `subscription_catalog`, the way old migration 101 did it for Hospital.

## 9. Other factories, same tables

The owner chooses the type once, on the first screen. It fills in stages, units, categories, sizes, reasons for rejecting and suggested GST. It is only a start: stages are changed under Stages, the rest under Factory Settings, and each product keeps only the stages it needs. All types are entries in `factoryTemplates.ts`; none has code or tables of its own.

| | Shoes | Garments | Furniture | Electronics | Dye | Small toys |
|---|---|---|---|---|---|---|
| Stages | Cutting, stitching, lasting, finishing, packing | Cutting, sewing, washing, packing | Cutting, assembly, polishing, packing | PCB assembly, testing, packaging | Mixing, drying, grinding, packing | Moulding, painting, assembly, packing |
| Item | Style and colour | Style and colour | Model and finish | Model | Shade | Toy model |
| `size` holds | 8, 9, 10 | S, M, L or 28, 30, 32 | Queen, King, or empty | Empty | 1 kg, 25 kg pack | Usually empty |
| Recipe | Per pair | Per piece, fabric in metres | Per piece, board in sheets | Per piece, one line for each part | Percent of batch | Per piece |
| Suggested GST | 5% to ₹2,500, then 18% | 5% to ₹2,500, then 18% | 18% (bamboo and cane differ) | 18% | 18% | 5% |
| Not there yet | | Bundle tickets, fabric roll by shade | Cutting plan, made-to-measure sizes | Serial number of each piece, test readings, warranty | Expiry (`expires_on` exists), lab test | Safety certificate details |

The first four were each tested from set-up to GST bill, with the stages above. Shoes, garments and furniture fit best. Electronics fits simple goods, such as chargers and lights; a product that needs a serial number for each piece has to wait. Build and sell shoes first, and visit a real factory of each other type before selling to it.

## 10. Build phases

| Phase | Build | Finished when |
|---|---|---|
| **0. Safety** | Section 11 | All items closed |
| **1. Stock and buying** (built, waiting for a real factory) | Old migrations 107 and 108, shared clean-up, module registration, masters, purchase order, receipt, stock count, low stock, Excel import | A storekeeper enters a real week of purchases, and stock matches a physical count |
| **2. Production** (built, waiting for a real factory) | Old migration 109, styles, sales orders, work orders, production entry on phone, rejects and rework, board | One real order is followed from cutting to finished goods, and every pair is accounted for |
| **3. Job work and wages** (built, waiting for a real factory) | Old migrations 110 and 111, challans, return reminders, wage sheet, link to salary | One real week of wages matches the factory's own notebook |
| **4. Dispatch and bill** (built, waiting for a CA) | Old migrations 112 and 113, packing, dispatch, GST bill, returns, cost per pair, Tally export | A CA checks one month of bills and the export |
| **5. When customers ask** (built, without outside accounts) | No migration. More factory types, e-way bill details, box and carton labels with BIS details, entries without internet, WhatsApp by hand | A paying customer uses each part. The official WhatsApp and e-way bill connections are built when one needs them |

**Start charging after phase 2.** Phases 1 and 2 already answer the first two daily questions.

### What Phase 1 contains

Materials, stores, suppliers, purchase orders, goods receipts (several lots on one order line, rejects with a reason), material issues, stock counts, low stock, stock ledger, Excel import and export, printing, and each factory's own fields.

**To turn it on:** run `Server/supabase/check_migrations.sql` to see which files are missing. The factory needs 090, 095 and 099. Then run old migrations 107 and 108, then give the organization the `factory` feature or the `factory` add-on. Both catalog prices are 0 until you set them.

**Good to know**

- One paper is for one store.
- A supplier bill is made from the goods receipt with one button (Phase 4).
- Lots are used oldest first unless the storekeeper chooses one.
- A closed order must be opened again before more goods can be received on it.

### What Phase 2 contains

Products with colours, sizes, stages, piece rates and a recipe; customers and customer orders by size; work orders; production entry on a phone with good, "do again" and rejected; the work order's own page showing where every piece is; finished stock by size; work in progress on the dashboard; a printed job card.

**To turn it on:** run old migration 109 after 107 and 108. Then give people the new permissions.

**How it behaves**

- One work order is for one product in one colour. A customer order with three products gets three work orders.
- No stage can take more pieces than the stage before has ready, and no more can be started than was ordered plus the extra allowed in Settings.
- A rejected piece is gone. The good pieces carry its cost, and it may be started again. There is no "second quality" stock yet.
- "Do again" is only counted. The piece waits at the same stage.
- Recipe material leaves stock when the work is entered. Do not also enter it as a material issue.
- Piece-rate pay is recorded with each entry that names a worker. The wage sheet of Phase 3 adds it up.
- Finished goods leave stock with a dispatch (Phase 4), which also closes the customer order.
- Stock counts and material issues are for materials only.
- The recipe is the same for all sizes. If a big size needs more leather, enter what was measured.
- A factory set up before Phase 2 has no stages or size sets. Add them under Stages and Settings.

### What Phase 3 contains

Job workers; job work challans for pieces, material or both; receipts for what came back; reminders on the dashboard before the last day; stock lying with each job worker; daily wages; a wage sheet for any period; printed challan and wage sheet with room to sign.

**To turn it on:** run old migrations 110 and 111 together, after 107 to 109. Then give the new "Wages" permission to the accountant.

**How job work behaves**

- A job worker is a place. What was sent is still our stock, at the same cost, until a receipt says what became of it.
- One challan is for one stage of one work order, or for material alone.
- If the first stage is done outside, only material goes out. The pieces are counted as promised, so nobody cuts them again.
- The job charge is added to the cost of the good pieces. Material used is filled from the recipe and can be corrected.
- A challan closes itself when everything is back, used or rejected. It cannot be closed by hand, because the goods would still be missing.
- The date to come back can be at most 365 days after the challan. The dashboard says "Due soon" 7 days before, and "Late" after.
- Our customer's name is not printed on the challan.
- Cancelling a receipt or challan puts everything back.

**How wages behave**

- The period starts the day after the last closed one. The person only chooses the last day, and types days, extras and advances.
- Closing does everything in one step or nothing: the sheet, the salary entries, the voucher in Accounts, and the lock on the period. Work inside a closed period cannot be entered or cancelled.
- If work was changed while the sheet was open, closing is refused and the new work is shown.
- Only the last sheet can be cancelled, by the owner, and not once a salary with it has been calculated.

**Limits of Phase 3**

- Material that turns into another material outside, such as hide into cut soles, is not supported.
- Machines and moulds sent out (the 3-year rule) are not tracked.
- Daily wages are not part of the cost of a pair. Piece wages are.
- An advance is given in Accounts, under Loans & Advances to Employees. The wage sheet takes it back but does not yet show what is still owed.
- Attendance does not fill the days by itself.

### What Phase 4 contains

Dispatch from a customer order or without one, with cartons, transporter and vehicle; a packing list; GST bills, credit notes and bills of suppliers and job workers, all posted to Accounts; returns with good and damaged pieces; a count for finished products, which is also their first stock; a bill list with an HSN summary for the CA; two files for Tally; cost of what was made and profit on what was sold.

**To turn it on**

1. Run old migrations 112 and 113, after 107 to 111.
2. Give the new "Send Goods and Make Bills" permission.
3. In Factory Settings, say if the factory charges GST, and enter its GSTIN. Check the suggested rates with a CA.
4. Enter the HSN code of every product. The print format "Factory Bills" has room for bank details and terms.

**How bills behave**

- Goods and bill are two steps. Until the bill is made the dispatch says "Bill pending", and the dashboard counts it.
- The bill is shown before it is made, with everything that is missing in one list.
- The GST rate comes from the product if it has its own, or else from the dated rates in Settings. For shoes the price of one pair after discount decides between the two rates.
- Another state than ours means IGST. Without a GSTIN or a state, the customer is taken to be in our state. From ₹50,000 a customer without GSTIN needs an address and state.
- The bill is kept as it was made. A later change to a product, rate or address does not change it.
- A credit note uses the rates and discount of the first bill. After 30 November of the next financial year it is made without GST.
- The bill of a supplier is worked out from what was accepted. If a total is typed and differs by more than ₹5, saving is refused.
- Under the composition scheme the paper is a bill of supply without tax, and GST on purchases becomes part of the cost.
- A dispatch with a bill cannot be cancelled before its bill, and a bill not before its credit note. Only the owner cancels bills. The number stays used and stays in the bill list.
- A GSTIN with a typing mistake is refused, because its last sign is worked out from the others.

**Limits of Phase 4**

- **A CA has to check it.** The rules were read in search results, not on the government pages.
- **Try the Tally files in a test company first.** They were not loaded into a real Tally. Import the ledgers first, then the bills. Cancelled bills are only in the bill list.
- No freight or other charge on a bill. Put it in the rate.
- No e-invoice, TDS or TCS. The e-way bill is made on the portal (Phase 5).
- A damaged piece that comes back is a loss; it is not kept as "second quality".
- Profit counts material, piece wages and job work. Rent, electricity, daily wages and salaries are not in it.
- The suggested 18% for dyes was not confirmed anywhere.

### What Phase 5 contains

No new table and no migration: everything is a setting, or a field in `data`.

- **Factory types:** garments, furniture and electronics, see section 9.
- **E-way bill:** a dispatch whose bill is above the limit (₹50,000, changed in Settings) reminds about it, and so does a job work challan to another state. "Transport and e-way bill" shows what the portal asks, ready to copy, and keeps the number, which is printed on the bill. Transporter, vehicle, LR and e-way bill number can be added after the bill is made; goods and money cannot.
- **Labels:** one for each piece from a work order, product count or dispatch, or one for each carton. Name, size, MRP, month, batch, barcode, maker, customer care, and BIS standard and licence number if they are on the product. Three roll sizes and A4.
- **No internet:** a production entry that gets no answer in 20 seconds is kept in the browser of that person, and sent by itself later, oldest first. Its key makes sure it is saved once, also when only the answer was lost. If the server refuses it, the reason is shown and nothing is thrown away.
- **WhatsApp:** "Send on WhatsApp" opens the person's own WhatsApp with the text typed in, for purchase orders, customer orders, dispatches and job work challans. A job worker never reads who the customer is. It does not use the unofficial connection.

**Limits of Phase 5**

- **The e-way bill is not made by the software.** The portal's file format could not be read from here, and a wrong file would be refused. A direct connection needs the factory's own API access.
- **The page has to be open already when the internet goes.** Only production entries are kept, for work orders opened on that phone in the last 12 hours. Clearing the browser deletes what still waits.
- **Labels do not promise compliance.** What the law wants differs by product. The BIS mark itself is not printed.
- The barcode is the product code and size. Scanning it to fill a dispatch is not built.
- WhatsApp does not send by itself. That needs a WhatsApp Business account, approved texts, and a price for each message.
- The GST rates for garments, furniture and electronics are from search results. A CA has to confirm them.

### Tutorials

Setup > Tutorials plays the help videos in `Client/public/tutorials/factory`, in the style of the hospital ones: Hinglish voice, English captions, demo data. The list is `factoryTutorials.ts`. A test checks that each video has its file and picture. When a screen changes a lot, record its video again.

### Tests for every phase

- Planner tests: input goes in, expected movements come out. No database needed.
- Database tests: `npm run test:factory-db`. It needs Postgres 16 installed, makes a throwaway database, and removes it.
- One rule that must always hold: total of `fac_movements` equals `fac_stock`, in quantity and value.
- Every endpoint is tried as a second factory and must return nothing of the first.
- Before each release: `npm run migration:check`, the server's `type-check` and `test:unit`, and `npm run lint`.

### Wages into salary

Closing a period makes one `wage_sheet` document, in one database function (`fn_fac_close_wages`), so a retry cannot pay twice.

| Worker | Where the wages go |
|---|---|
| Has a login and a salary | One line in `payroll_adjustments`, for the first month whose salary is not calculated yet |
| Anybody else | One voucher for all of them, paid from cash or bank, or kept as "not paid yet" |

Two things in Payroll shaped this. A salary run leaves out people without an approved salary, so wages sent there would never be paid. And a run that is already calculated does not count what is added later.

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

GST: [what a bill must show (CBIC, Rule 46)](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter6/rule46_v1.00.html), [credit notes](https://tallysolutions.com/gst/credit-note-under-gst/), [toys](https://busy.in/gst-rates/toys/), [footwear rates](https://tapandbill.in/guides/gst-on-footwear/), [footwear guide](https://ezzyerp.in/blog/gst-on-footwear-2026), [November 2026 changes](https://www.gstpress.com/news/cmvskc4gw1e33i35fmy7f1qmc/cbic-notifies-sweeping-gst-rate-changes-exemptions-and-reverse-charge-updates-effective-november-1-2026), [job work rates](https://hisabkitab.co/hsn-code/9988), [job work rules](https://www.gstcouncil.gov.in/sites/default/files/e-version-gst-flyers/Job_Work.pdf), [e-invoice](https://tallysolutions.com/business-guides/what-changed-in-e-invoicing-compliance-in-2026/)
· Tally: [sample XML](https://help.tallysolutions.com/sample-xml/)
· GST on [garments](https://pib.gov.in/PressReleasePage.aspx?PRID=2163905), [furniture](https://razorpay.com/learn/gst-rate-on-furniture/), [electronics](https://tallysolutions.com/gst/hsn-code-8504-product-classification-gst-rate-business-filing-guide/)
· E-way bill: [limit](https://www.taxmann.com/post/blog/e-way-bill-limit), [rules](https://www.taxmann.com/post/blog/e-way-bill-rules)
· Labels: [footwear boxes](https://taxguru.in/corporate-law/legal-metrology-faqs-footwear-measurement-rules.html)
· BIS: [quality orders](https://leatherindia.org/wp-content/uploads/2025/09/QCOs-for-Footwear-Sector.pdf), [date extension](https://bwretailworld.com/manufacturing-2/govt-extends-qco-deadline-for-non-leather-footwear-mses-till-july-2027)
· PF: [wage limit](https://www.keka.com/pf-wage-ceiling-raised-to-25000)
· Leather use: [per pair](https://ora.it.com/footwear-materials/how-much-leather-is-used-in-a-shoe)
· Database: [JSONB in Postgres](https://www.snowflake.com/en/blog/engineering/postgres-jsonb-columns-and-toast/)
· Shoe ERP: [size and colour](https://softhealer.com/blog/articals-11/the-complete-guide-to-erp-software-for-footwear-manufacturing-13877)

## SQL

The tables and functions are in `Server/supabase/migrations_old/107` to `113`. The checks are in `Server/supabase/tests/factory_*.sql`.
