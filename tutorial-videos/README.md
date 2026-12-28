# Vishray Hospital (HMS) Tutorial Videos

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
