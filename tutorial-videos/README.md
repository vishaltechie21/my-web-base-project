# Vishray Tutorial Videos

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
