/**
 * The hospital help videos, in the order a new user should watch them.
 *
 * The files are in `Client/public/tutorials/hospital`. Each video has a
 * preview picture beside it with the same name, ending in `.jpg`.
 */
const FOLDER = '/tutorials/hospital';

export interface TutorialVideo {
  /** Name on the button that picks this version. */
  label: string;
  /** File name without its ending. */
  file: string;
  seconds: number;
  /** Filmed upright, for a phone. */
  portrait?: boolean;
}

export interface Tutorial {
  id: string;
  title: string;
  icon: string;
  summary: string;
  steps: string[];
  /** The first one is shown when the lesson opens. */
  videos: [TutorialVideo, ...TutorialVideo[]];
  /** Hospital screens the lesson uses, as listed in HOSPITAL_NAV. */
  screens: string[];
}

export const HOSPITAL_TUTORIALS: [Tutorial, ...Tutorial[]] = [
  {
    id: 'introduction',
    title: 'Hospital module at a glance',
    icon: 'fa-solid fa-hospital',
    summary: 'A short tour of what the hospital module does, before you start with the lessons.',
    steps: [
      'Patient records and visit history stay together in one place.',
      'Appointments, prescriptions, lab, pharmacy and billing work from the same patient record.',
      'Reports show what was collected and what is still due.',
    ],
    videos: [{ label: 'Introduction', file: 'hospital-module-reel', seconds: 90, portrait: true }],
    screens: ['/hospital/dashboard'],
  },
  {
    id: 'opd',
    title: 'Patients, appointments and prescriptions',
    icon: 'fa-solid fa-hospital-user',
    summary: 'The everyday OPD visit: register the patient, book the doctor, then write the prescription.',
    steps: [
      'Open Patients and click New patient. Fill in the name, mobile, age and allergies, then click Register. The UHID is created for you.',
      'Open Appointments and click Book appointment. Pick the patient, doctor, date and a free slot.',
      'Open Prescriptions and start a new one. Pick the patient and doctor, then enter the diagnosis.',
      'Add each medicine with its dose, such as 1-0-1, the number of days, and before or after food. The quantity is worked out for you.',
      'Choose when the patient should come back, then click Create Prescription.',
    ],
    videos: [
      { label: 'Step by step', file: '01-opd-patients-appointments-prescriptions-live', seconds: 92 },
      { label: 'Overview', file: '01-opd-patients-appointments-prescriptions', seconds: 131 },
    ],
    screens: ['/hospital/patients', '/hospital/appointments', '/hospital/prescriptions', '/hospital/prescriptions/follow-ups'],
  },
  {
    id: 'doctors-staff',
    title: 'Doctors, staff logins and profile',
    icon: 'fa-solid fa-user-doctor',
    summary: 'Set up the people who work in the hospital and decide which screens each of them can open.',
    steps: [
      'To add a new doctor, open Staff Logins, click New login and choose the Doctor role. Fill in the department, specialization and fee.',
      "Open the doctor's schedule and add the consulting hours for each day. The slots are made from these hours.",
      'Share the public profile link so patients can see the timings and book a slot.',
      'Create a login for each receptionist, nurse or other staff member. The role decides which screens they see.',
      'To change your own name, photo or password, open Profile Settings from the menu at the top right.',
    ],
    videos: [
      { label: 'Step by step', file: '02-doctors-staff-and-profile-live', seconds: 205 },
      { label: 'Overview', file: '02-doctors-staff-and-profile', seconds: 102 },
    ],
    screens: ['/hospital/doctors', '/hospital/departments', '/hospital/staff'],
  },
  {
    id: 'lab',
    title: 'Laboratory',
    icon: 'fa-solid fa-flask-vial',
    summary: 'Take a lab test from the price list to a finished report.',
    steps: [
      'Open Lab Tests and click New test. Enter the name, unit, price and reference range. You do this once for each test.',
      'Open Lab Orders and click New lab order. Pick the patient, set the priority and tick the tests.',
      'Open Lab Worklist to see the pending orders. Click Collect Sample when the sample is taken.',
      'Open the order, enter the results and print the report.',
    ],
    videos: [
      { label: 'Step by step', file: '03-lab-module-live', seconds: 69 },
      { label: 'Overview', file: '03-lab-module', seconds: 69 },
    ],
    screens: ['/hospital/lab/tests', '/hospital/lab/orders', '/hospital/lab/worklist'],
  },
  {
    id: 'pharmacy-stock',
    title: 'Pharmacy stock and dispensing',
    icon: 'fa-solid fa-pills',
    summary: 'Keep the medicine list and stock correct, and give out medicines from a prescription.',
    steps: [
      'Open Medicines & Stock and click New item. Set the reorder level so you are told when stock runs low.',
      'Click Receive Stock to add a batch with its expiry date, quantity and MRP.',
      'Check Low Stock for items to reorder, and Expiring Stock for batches that are close to expiry.',
      'Open Dispense Medicine and search for the prescription. The medicines fill in for you.',
      'Check the quantities and click Dispense. The stock goes down by itself.',
    ],
    videos: [
      { label: 'Step by step', file: '04-pharmacy-inventory-and-dispensing-live', seconds: 101 },
      { label: 'Overview', file: '04-pharmacy-inventory-and-dispensing', seconds: 75 },
    ],
    screens: ['/hospital/pharmacy/items', '/hospital/pharmacy/low-stock', '/hospital/pharmacy/expiring', '/hospital/pharmacy/dispense'],
  },
  {
    id: 'ipd',
    title: 'Wards, beds and admissions',
    icon: 'fa-solid fa-bed-pulse',
    summary: 'Set up the wards, see which beds are free, and follow a patient from admission to discharge.',
    steps: [
      'Open Wards and click New ward. Enter its name, type and floor.',
      'Open Bed Board to see every bed. Green is free, red is occupied, yellow is reserved and grey is under maintenance.',
      'Open Admissions and click Admit patient. Pick the patient, a free bed and the doctor.',
      'Use Transfer to move the patient to another bed. The bed history is kept.',
      'Use Discharge when the patient goes home.',
    ],
    videos: [
      { label: 'Step by step', file: '05-ipd-wards-beds-admissions-live', seconds: 97 },
      { label: 'Overview', file: '05-ipd-wards-beds-admissions', seconds: 54 },
    ],
    screens: ['/hospital/ipd/wards', '/hospital/ipd/beds', '/hospital/ipd/admissions'],
  },
  {
    id: 'billing',
    title: 'Billing and reports',
    icon: 'fa-solid fa-file-invoice-dollar',
    summary: 'Make the bill, take the payment, and see what has been collected.',
    steps: [
      'Open Invoices and click New invoice. Pick the patient and add a line for each charge. The total adds up by itself.',
      'Open an invoice to print it for the patient.',
      'Click Record Payment, check the amount and choose cash, card or UPI.',
      'Open Outstanding Dues to see unpaid bills, oldest first.',
      "Open Revenue Summary for today's and this month's collection.",
    ],
    videos: [
      { label: 'Step by step', file: '06-billing-and-reports-live', seconds: 95 },
      { label: 'Overview', file: '06-billing-and-reports', seconds: 55 },
    ],
    screens: ['/hospital/billing/invoices', '/hospital/billing/outstanding', '/hospital/billing/summary'],
  },
  {
    id: 'pharmacy-full',
    title: 'Pharmacy counter: the full process',
    icon: 'fa-solid fa-cash-register',
    summary: 'A full day at the medicine counter, from buying stock to the closing reports.',
    steps: [
      'Add the medicine. Scan the pack to fill in its barcode.',
      'Add the supplier, then enter the purchase bill. Saving the bill adds the stock.',
      'Open Billing Counter and scan the medicines, or bill straight from a prescription. Take cash, card or UPI.',
      'If a bill is wrong, cancel it from Recent bills. The stock comes back.',
      'Send expiring batches back to the supplier from Expiring Stock.',
      'Check the Drug Register. Schedule H1 sales are recorded there for you.',
      'Pay suppliers, remind customers who owe money, and check the day closing, profit and GST reports.',
    ],
    videos: [
      { label: 'On a laptop', file: '07-pharmacy-full-process-laptop', seconds: 295 },
      { label: 'On a phone', file: '07-pharmacy-full-process-phone', seconds: 314, portrait: true },
    ],
    screens: ['/hospital/pharmacy/pos', '/hospital/pharmacy/purchases', '/hospital/pharmacy/suppliers', '/hospital/pharmacy/drug-register', '/hospital/billing/reports'],
  },
];

export const videoUrl = (video: TutorialVideo) => `${FOLDER}/${video.file}.mp4`;
export const posterUrl = (video: TutorialVideo) => `${FOLDER}/${video.file}.jpg`;

/** 205 becomes "3:25". */
export function formatDuration(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
