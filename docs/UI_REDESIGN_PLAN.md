# UI redesign plan — the "record workbench" pattern

Target style: the FINAMAN ONE screens you sent (Employees → Entry, and
Employees → Search).

The goal you set: **every form, header, footer, button, filter and table is a
shared component; no duplicated code; a folder structure that makes the right
place obvious.**

---

## 1. What the screenshots actually define

They are not two unrelated screens. They are **one pattern**: an entity gets a
single page with switchable modes.

```
┌─ Employees ─────────────────── [Pending changes] [Org chart] ──┐
│  (Entry) (Search) (Settings)   ● New ▾     +New ✎Modify 🗑Delete 🖨Print [Save ▾] ⋯ │
├────────────────────────────────────────────────────────────────┤
│                      the active pane                           │
└────────────────────────────────────────────────────────────────┘
```

**Entry pane**
- Sections with a tinted header strip: `▤ Personal ?`, `▤ Job ?`
- A banner card: avatar, record code, derived read-only stats
  (Joining date, Service `0 y 0 m`)
- **Label on the left, control on the right** — two such columns per row.
  This is the single biggest departure from what we have today, where labels
  sit above their controls.
- Compact rows (~32px controls), red `*` for required, `?` help bubbles

**Search pane**
- Search box with a `Ctrl+F` affordance
- Count chips: `● Active 45` · `● Inactive 0` · `● All 45` — the count is part
  of the filter, not a separate stat row
- `▦ View ▾` (column chooser), funnel (advanced filter), `⬇ Export ▾`, `⋯`
- Dense table, dark navy header, sortable, single-select with a left accent
  bar, avatar-initial name cells, status dots, truncated cells
- A collapsible **Details** rail on the right edge

---

## 2. What already exists (built earlier in this session)

`Client/src/shared/components/ui/` — verified clean (`tsc` 0, `eslint` 0):

| Component | Replaces |
|---|---|
| `Button` | 2002 raw `<button>` tags app-wide |
| `Modal` + `ModalActions` | 123 hand-rolled `fixed inset-0` overlays |
| `Pagination` | 58 implementations (5 of them inside hospital alone) |
| `Input` / `Textarea` / `Select` / `Checkbox` | 3 competing input styles |
| `Form` / `FormSection` / `FormGrid` / `FormActions` | ad-hoc form scaffolding |
| `form-density.ts` | — (new: `compact` vs `comfortable`) |

Also consolidated inside hospital: `PatientPicker` 3→1, pagination 5→1,
`StatTile` 3→1, `errorMessage` 4→1, plus a new `cn()` and the missing
`no-restricted-imports` boundary for the hospital module.

**These stay.** The workbench below is built *on top of* them — `Button`,
`Modal`, `Pagination` and the controls are reused as-is.

The one thing that changes: `FormField` is label-above. The ERP style needs
label-left. That becomes a new `EntryField`, and `FormField` stays for the
dialogs and short forms where label-above is still right.

---

## 3. New folder structure

```
Client/src/shared/components/
├── ui/                        # primitives — unchanged, already built
│   ├── Button.tsx  Input.tsx  Modal.tsx  Pagination.tsx …
│   └── index.ts
└── workbench/                 # NEW — the ERP record pattern
    ├── RecordWorkbench.tsx    # shell: owns Entry/Search/Settings mode
    ├── WorkbenchTabs.tsx      # Entry | Search | Settings
    ├── RecordToolbar.tsx      # New · Modify · Delete · Print · Save ▾ · ⋯
    ├── RecordStatePill.tsx    # ● New / Saved / Modified
    ├── DetailsRail.tsx        # the collapsible right-edge panel
    ├── entry/
    │   ├── EntrySection.tsx   # ▤ tinted header strip + body
    │   ├── EntryGrid.tsx      # the two-column row grid
    │   ├── EntryField.tsx     # label-LEFT / control-right row
    │   └── EntryBanner.tsx    # avatar + code + derived stats
    ├── search/
    │   ├── SearchPane.tsx     # search + chips + toolbar + table + pager
    │   ├── SearchInput.tsx    # with Ctrl+F
    │   ├── CountChips.tsx     # ● Active 45
    │   ├── ColumnChooser.tsx  # View ▾
    │   ├── ExportMenu.tsx     # Export ▾
    │   └── RecordTable.tsx    # dense, dark header, sortable, selectable
    ├── cells/
    │   ├── AvatarNameCell.tsx  StatusDotCell.tsx  TruncCell.tsx …
    ├── tokens.ts              # row height, label column width, header tint
    └── index.ts
```

A few controls still missing from `ui/`, added alongside:
`DateInput` (calendar button), `CodeInput` (read-only + pencil),
`Lookup` (generalised type-ahead — `PatientPicker` becomes a thin wrapper
over it), `HelpTip` (the `?` bubble).

Per entity, in its own module:

```
modules/hospital/patients/
├── PatientWorkbenchPage.tsx    # <RecordWorkbench …/>
├── patient.entry.tsx           # the Entry sections
├── patient.columns.tsx         # the Search columns + chips
└── …
```

---

## 4. How duplication actually gets killed

Reusable components alone are not enough — 30 entities would still mean 30
near-identical Search panes. So the **Search pane becomes declarative**:

```ts
// patient.columns.tsx
export const patientSearch = defineSearch<HmsPatient>({
  api: hospitalPatientApi.list,
  chips: [
    { key: 'active',   label: 'Active',   filter: { is_active: true } },
    { key: 'inactive', label: 'Inactive', filter: { is_active: false } },
    { key: 'all',      label: 'All',      filter: {} },
  ],
  columns: [
    { key: 'uhid',      header: 'UHID', sortable: true, width: 110 },
    { key: 'full_name', header: 'Name', cell: AvatarNameCell },
    { key: 'status',    header: 'Status', cell: StatusDotCell },
  ],
  export: ['csv', 'xlsx'],
});
```

Search is highly repetitive across entities, so config pays off immediately —
column chooser, sorting, export, chips and paging are then written **once**.

**Entry stays composed JSX**, not config. Forms carry real conditional logic
(a patient needs DOB *or* age; a doctor's fee fields depend on type) and
config-driven forms turn that into an unreadable DSL. `EntrySection` +
`EntryGrid` + `EntryField` give consistency without hiding the logic.

That split — *declarative lists, composed forms* — is the recommendation.

---

## 5. Order of work

| # | Step | Why first |
|---|---|---|
| 1 | Build `workbench/` + the 4 missing controls | nothing can be converted without it |
| 2 | **Pilot: hospital → Patients**, Entry + Search, end to end | one screen to react to before 30 are committed to the style |
| 3 | Your review of the pilot | cheapest point to change the look |
| 4 | Roll across hospital's 9 entities | parallel agents, one feature folder each |
| 5 | Finish the kit migration debt in hospital: 164 raw buttons, 10 hand-rolled modals, 2 inline pagers in billing | mechanical, can ride along with step 4 |
| 6 | CRM → HRMS → Accounts, module by module | same pattern, one module per agent |

Steps 4–6 are the parallel-agent part, with strict file ownership so no two
agents touch the same file.

---

## 6. What I need from you

1. **Pilot first, or build the whole kit and convert all of hospital in one
   go?** Pilot-first is the recommendation — it costs one screen to find out
   the style is not quite what you pictured.
2. **Declarative Search + composed Entry** — agreed, or do you want Entry
   config-driven too?
3. Does the Details rail (right edge of the Search screenshot) matter now, or
   is it a later addition?
4. Is this style for **all four modules** eventually, or hospital only?

---

## 7. Not in this plan

- The backend is untouched; this is presentation only.
- Migrations `097` and `098` still have never run against a real database.
- `Login.tsx` and `hospital.md` are still uncommitted from earlier work.
