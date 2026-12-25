# Entry / Search workbench — whole-project rollout

Goal: every record screen in the app becomes one page with `Entry | Search`
modes, in the ERP style already built for Hospital → Patients. Maximum reuse,
minimum per-screen code. Stat cards live **only on dashboards**.

---

## 1. What this actually covers

Measured, not estimated (`Client/src`):

| Module   | `.tsx` files | Route paths | List-type paths |
|----------|-------------:|------------:|----------------:|
| CRM      | 151          | 138         | 115             |
| HRMS     | 123          |  79         |  71             |
| Hospital |  56          |  31         |  21             |
| Admin    |  50          |  43         |  37             |
| Accounts |  24          |  30         |  16             |
| **Total**| **404**      | **321**     | **260**         |

Also in scope: **88 files** containing a raw `<table>`, and **54 `*Modal.tsx`**
files — most of those modals are entry forms that become Entry mode.

Not every one of the 260 becomes a workbench. See §6 for what stays bespoke.
Realistic target: **~70–90 entities**.

---

## 2. The core problem with rolling out as-is

Patients today is roughly:

| File | Lines |
|---|---:|
| `PatientWorkbenchPage.tsx` | ~330 |
| `entry/PatientEntry.tsx` | ~200 |
| `entry/usePatientForm.ts` | ~420 |
| `search/patientColumns.tsx` | ~120 |

That is ~1,070 lines for one entity. Multiplied by 80 entities it is ~85,000
lines of near-duplicate code — the opposite of what was asked for.

**Search is already declarative** (`RecordColumn[]` plus `SearchPane` does the
rest). **Entry is not** — it is hand-written JSX per entity. That asymmetry is
the whole cost.

---

## 3. The move: one entity = one definition

Make Entry declarative too, and have a single generic page render both modes.

```ts
// modules/hospital/patients/patients.record.ts
export const patientsRecord = defineRecord<HmsPatient, PatientForm>({
  key: 'hospital.patients',
  title: 'Patients',
  subtitle: 'Register, search and update the patient record',
  icon: 'fa-solid fa-hospital-user',

  api: hospitalPatientApi,          // list / getById / create / update / remove

  search: {
    columns: PATIENT_COLUMNS,       // already exists
    chips: PATIENT_CHIPS,           // already exists
    placeholder: 'Search by name, UHID or mobile',
  },

  entry: {
    empty: EMPTY_PATIENT_FORM,
    banner: patientBanner,
    sections: [
      { title: 'Identity', icon: 'fa-solid fa-id-card', fields: [
        { name: 'full_name', label: 'Full name', required: true,
          placeholder: 'As on the ID document' },
        { name: 'gender', label: 'Gender', type: 'select', options: GENDERS },
        { name: 'date_of_birth', label: 'Date of birth', type: 'date',
          required: true, help: 'Give a date of birth, or an age.' },
      ]},
      { title: 'Contact', icon: 'fa-solid fa-phone', collapsible: true, fields: [] },
    ],
    validate: validatePatient,
    toPayload: buildPatientPayload,
    fromRecord: patientToForm,
  },
});
```

Route becomes one line:

```tsx
<Route path="/hospital/patients" element={<RecordWorkbench definition={patientsRecord} />} />
```

**Per-entity cost: ~1,070 lines → ~120–180 lines of config.**

### Field types the renderer must support

`text · number · date · select · multiselect · textarea · checkbox · currency ·
phone · email · lookup (async entity picker) · readonly · computed · repeater`

The `repeater` covers rows like the patient's emergency contacts and an
invoice's line items. It is the one genuinely new piece of work.

---

## 4. Cards only on dashboards

`StatTile` is currently used in **9 Hospital screens — none of them a
dashboard**:

```
doctors/DoctorDetailPage      pharmacy/InventoryListPage
lab/LabTestCatalogPage        pharmacy/InventoryDetailPage
lab/LabWorklistPage           pharmacy/LowStockPage
pharmacy/DispensePage         pharmacy/ExpiringStockPage
pharmacy/StockMovementsPage
```

Rule going forward:

- **Dashboards** keep `StatTile` rows — that is what a dashboard is for.
- **List screens** drop them. The counts they showed become **count chips** in
  the Search header (`● Active 45 · ● Inactive 0 · ● All 45`), which the kit
  already renders and which cost one `limit:1` probe each instead of a row of
  cards pushing the table below the fold.
- **Detail screens** keep at most one compact summary strip (the entry banner),
  not a card grid.

---

## 5. Folder structure

Consistent per entity, and most entities need only the first file:

```
modules/<module>/<entity>/
  <entity>.record.ts        ← the definition. Usually the ONLY file.
  columns.tsx               ← only if a column needs a custom cell
  form.ts                   ← only if validate/toPayload are non-trivial
  pages/                    ← only for genuinely bespoke screens (§6)
```

Shared kit grows by:

```
shared/components/workbench/
  defineRecord.ts           ← the config type + helper
  RecordWorkbenchPage.tsx   ← generic page: modes, toolbar, state, CRUD
  entry/FieldRenderer.tsx   ← switch over field type
  entry/fields/*.tsx        ← one small component per field type
  entry/RepeaterField.tsx   ← row collections
```

---

## 6. What stays hand-written

A workbench is for **one record with fields**. These are not that, and forcing
them through the config would cost more than it saves:

- Dashboards (all modules)
- Calendars: `appointments/calendar`, `leaves/calendar`
- Kanban / pipeline: CRM deals board
- Conversation screens: `lead_whatsapp`, chat, notification centre
- Import wizards: `ImportLeads`, `CreateSampleFilePage`
- Report builders and analytics: `reports/*`, `performance/analytics`
- Profile / timeline pages: `lead_profile`, employee profile, `PatientDetailPage`
- Auth screens

Everything else — masters, vouchers, catalogues, registers, queues, lists with
an add/edit modal — is a workbench.

---

## 7. Order of work

**Phase 0 — kit (prerequisite, nothing else can start)**

Build `defineRecord`, `RecordWorkbenchPage`, `FieldRenderer`, the field set and
`RepeaterField`. Then **re-express Patients through it** and diff the result
against today's screen: if the generic page cannot reproduce the pilot exactly,
the config is wrong and it is cheap to find out now.

**Phase 1 — Hospital** (9 entities; the pattern is proven here)

appointments · doctors · departments · prescriptions · lab tests · lab orders ·
pharmacy items · stock movements · invoices

Also: strip `StatTile` from the 9 screens in §4.

**Phase 2 — Accounts** (~16) — masters, vouchers, the cross-module queues.
Most uniform module; good second.

**Phase 3 — HRMS** (~12 real entities behind 71 paths) — employees, shifts,
leave types, policies, holidays, approvals.

**Phase 4 — CRM** (~20 behind 115 paths) — biggest and least uniform. Leads,
deals, tasks, calls, assignment rules, inventory. The Google Ads sub-tree is
read-only reporting; leave it.

**Phase 5 — Admin** (~10) — organizations, teams, subscriptions, permissions.

Phases 1–5 are independent of each other once Phase 0 lands, so they can run in
parallel sessions, one module each.

---

## 8. Risks and open decisions

1. **Field coverage is the whole bet.** If the renderer cannot express a screen,
   that screen falls back to bespoke and the saving evaporates. Phase 0's
   Patients round-trip is the test; do not start Phase 1 until it passes.
2. **`StatTile` removal is a visible change** to 9 screens. Confirm before doing
   it, since "cards only on dashboard" was stated but those screens were
   designed around them.
3. **CRM has no module dashboard route** in `crm.routes.tsx` the way the others
   do — decide where CRM's cards go before Phase 4.
4. **Existing modals.** 54 `*Modal.tsx` files. Converting an entity means its
   modal is deleted, not kept alongside — otherwise there are two ways to edit
   the same record. Each phase must delete as it goes.
5. **Accounts and Hospital use different list envelopes** (Accounts nests
   pagination inside `data`; Hospital sends it as siblings). `defineRecord`'s
   `api` adapter must absorb that, or it will bite once per module.

---

## 9. Estimate

| Phase | Entities | Rough effort |
|---|---:|---|
| 0 — kit | — | 2–3 days |
| 1 — Hospital | 9 | 2 days |
| 2 — Accounts | ~16 | 2–3 days |
| 3 — HRMS | ~12 | 2 days |
| 4 — CRM | ~20 | 4–5 days |
| 5 — Admin | ~10 | 2 days |

Phase 0 is the only one that cannot be parallelised, and the only one where
getting it wrong is expensive.
