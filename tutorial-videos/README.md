# Vishray Tutorial Videos

## Where the videos are

| Module | Folder | List shown in the app |
|--------|--------|------------------------|
| Hospital | `Client/public/tutorials/hospital` | `Client/src/modules/hospital/tutorials/hospitalTutorials.ts` |
| Factory | `Client/public/tutorials/factory` | `Client/src/modules/factory/factoryTutorials.ts` |
| HRMS | `Client/public/tutorials/hrms` | `Client/src/modules/hrms/tutorials/hrmsTutorials.ts` |

In the app: profile menu > Tutorials, inside that module.

## Hospital (HMS)

The video files are in `Client/public/tutorials/hospital`, so the app can play them (profile menu > Tutorials in the hospital module). To add one, put the `.mp4` and a `.jpg` preview with the same name there, then list it in `Client/src/modules/hospital/tutorials/hospitalTutorials.ts`.

All tutorial videos feature **fluent Hinglish voiceover** (`hi-IN-SwaraNeural`) with **clean English subtitles (no background box)**.

| # | Video | Covers |
|---|-------|--------|
| 01 | `01-opd-patients-appointments-prescriptions.mp4` | Add Patient (auto UHID), Patient History, Book Appointment (In-Clinic / Online), Create OPD E-Prescription (`1-0-1`, `BF`/`AF`, auto Qty, Follow-ups) |
| 02 | `02-doctors-staff-and-profile.mp4` | Create Doctor, Weekly Schedule & Public Profile (`/dr/:id`, phone, reviews, online booking), Add Staff Login (role-based), Edit Profile |
| 03 | `03-lab-module.mp4` | Lab Test Catalog, Create Lab Order, Worklist & Sample Status, Enter & Share Results |
| 04 | `04-pharmacy-inventory-and-dispensing.mp4` | Add Inventory Item, Receive Stock (batch/expiry), Low Stock & Expiring Alerts, Dispense Medicines from Rx |
| 05 | `05-ipd-wards-beds-admissions.mp4` | Create Wards & Beds, Live Bed Board, Admit / Transfer / Discharge Patient |
| 06 | `06-billing-and-reports.mp4` | Create Invoice, Record Payments (UPI/Cash/Card), Outstanding Dues, Weekly & Monthly Revenue Reports |
| Reel | `hospital-module-reel.mp4` | Vertical `9:16` promotional Reel (English voiceover `en-IN-NeerjaExpressiveNeural` + no-bg captions) |

## Factory

The video files are in `Client/public/tutorials/factory`, and the app plays them under Setup > Tutorials in the factory module, or profile menu > Tutorials. To add one, put the `.mp4` and a `.jpg` preview with the same name there, then list it in `Client/src/modules/factory/factoryTutorials.ts`. `factoryTutorials.test.ts` checks that nothing is missing.

They are recordings of the real screens with demo data, with a Hinglish voice (Kokoro `hf_alpha`, Apache 2.0) and English captions.

| # | Video | Covers |
|---|-------|--------|
| 00 | `00-factory-at-a-glance.mp4` | Tour of the module; footwear, garments, furniture and electronics |
| 01 | `01-first-set-up.mp4` | What you make, stages, stores, GST details |
| 02 | `02-staff-logins.mp4` | Create logins by role, and what a supervisor sees |
| 03 | `03-materials-and-buying.mp4` | New material, load from Excel, purchase order, goods receipt, stock and low stock |
| 04 | `04-products-orders-work-orders.mp4` | Product with colours, sizes, piece rates and material; customer order; work order; job card |
| 05 | `05-production-entry.mp4` | Work done at each stage, rejects and rework |
| 05 | `05-production-entry-phone.mp4` | The same on a phone, `9:16`, and without internet |
| 06 | `06-job-work.mp4` | Challan to a job worker, what is lying there, receiving back |
| 07 | `07-workers-and-wages.mp4` | Workers, piece and daily wages, advance, closing the wages |
| 08 | `08-dispatch-and-gst-bill.mp4` | Dispatch, GST bill, e-way bill details, labels, return and credit note |
| 09 | `09-reports-and-tally.mp4` | Supplier bill, bills for the CA, Tally files, cost and profit |

## HRMS

The video files are in `Client/public/tutorials/hrms`, and the app plays them under Dashboard > Tutorials in the HRMS module, or profile menu > Tutorials. To add one, put the `.mp4` and a `.jpg` preview with the same name there, then list it in `Client/src/modules/hrms/tutorials/hrmsTutorials.ts`. `hrmsTutorials.test.ts` checks that nothing is missing. An employee login shows only the lesson about the employee portal.

They are made the same way as the factory videos: real screens, demo data, Hinglish voice (Kokoro `hf_alpha`) and English captions.

| # | Video | Covers |
|---|-------|--------|
| 00 | `00-hrms-at-a-glance.mp4` | Tour of the module |
| 01 | `01-departments-and-shifts.mp4` | Departments, members, shifts and working days |
| 02 | `02-add-an-employee.mp4` | Joining checklist, new employee, profile, assign HR |
| 03 | `03-attendance.mp4` | Monthly sheet, manual attendance |
| 04 | `04-leave-and-holidays.mp4` | Leave types, holidays, approving requests, balance |
| 05 | `05-salary-set-up.mp4` | Parts of a salary, structure, salary of each person |
| 06 | `06-monthly-payroll.mp4` | Paid days, calculation, approval, bank file, payslips |
| 07 | `07-hiring.mp4` | Application, shortlist, hiring stages |
| 08 | `08-documents-and-notices.mp4` | Upload a document, post a notice |
| 09 | `09-tasks-and-appraisal.mp4` | Give a task, team performance, appraisal |
| 10 | `10-assets.mp4` | Add, assign and return a laptop |
| 11 | `11-employee-portal.mp4` | Clock in, leave, payslip, helpdesk, manager approval |
| 11 | `11-employee-portal-phone.mp4` | The same on a phone, `9:16` |
| 12 | `12-when-someone-leaves.mp4` | Exit checklist and offboarding |
