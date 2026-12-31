import type { Tutorial, TutorialLibrary } from '@shared/components/tutorials/tutorialLibrary';

/** What every employee does in their own login. */
const EMPLOYEE_PORTAL: Tutorial = {
  id: 'employee-portal',
  title: 'Employee portal',
  icon: 'fa-solid fa-circle-user',
  summary: 'What each employee sees in their own login, on a laptop and on a phone.',
  steps: [
    'Click Clock In when you come to work, and Clock Out when you leave.',
    'Open My Leaves and click Apply for Leave. The request goes to your manager.',
    'Forgot to clock in? Open My Attendance and click Regularise.',
    'Your payslips are in My Pay & Loans.',
    'For any question, open Helpdesk Support and click New Ticket.',
    'Managers approve requests in Approvals Inbox.',
  ],
  videos: [
    { label: 'On a laptop', file: '11-employee-portal', seconds: 74 },
    { label: 'On a phone', file: '11-employee-portal-phone', seconds: 32, portrait: true },
  ],
  screens: ['/hrms/me', '/hrms/me/leaves', '/hrms/me/attendance'],
};

/**
 * The HRMS help videos, in the order a new user should watch them.
 *
 * The files are in `Client/public/tutorials/hrms`. Each video has a
 * preview picture beside it with the same name, ending in `.jpg`.
 */
export const HRMS_TUTORIALS: TutorialLibrary = {
  folder: '/tutorials/hrms',
  lessons: [
    {
      id: 'introduction',
      title: 'HRMS module at a glance',
      icon: 'fa-solid fa-users',
      summary: 'A short tour of the whole HRMS module.',
      steps: [
        'Attendance and leaves: who is here, who is away, and what is pending.',
        'Payroll: salary, PF, ESI and payslips are worked out for you.',
        'Recruitment: from the first application to the offer letter.',
        'Assets: who has which laptop or phone.',
        'Each employee has their own login for attendance, leave and payslips.',
      ],
      videos: [{ label: 'Introduction', file: '00-hrms-at-a-glance', seconds: 57 }],
      screens: ['/hrms'],
    },
    {
      id: 'departments-and-shifts',
      title: 'Departments and shifts',
      icon: 'fa-solid fa-sitemap',
      summary: 'Do this once: add your departments, the working hours and the working days.',
      steps: [
        'Open Dashboard, then Departments, and click Add Department.',
        'Use Add member to put people in the department.',
        'Open Attendance, then Working Schedules, and click New shift.',
        'Type the start time, the end time and the grace minutes, then save.',
        'Open Working Days and choose the days of the week people work.',
      ],
      videos: [{ label: 'Step by step', file: '01-departments-and-shifts', seconds: 72 }],
      screens: ['/hrms/department', '/hrms/shifts'],
    },
    {
      id: 'add-an-employee',
      title: 'Add an employee',
      icon: 'fa-solid fa-user-plus',
      summary: 'Add a new person with a joining checklist, and choose who in HR looks after them.',
      steps: [
        'Open Workforce, then Onboarding Checklists, and make the joining checklist once.',
        'Open Onboarding, add the new person and fill in the details.',
        'Tick each job when it is done.',
        'Open Employees to see or edit the profile and set the shift.',
        'Open Assign HR and choose the HR person. HR sees only the people given to them.',
      ],
      videos: [{ label: 'Step by step', file: '02-add-an-employee', seconds: 104 }],
      screens: ['/hrms/onboarding', '/hrms/employees', '/org/hr/assign'],
    },
    {
      id: 'attendance',
      title: 'Attendance',
      icon: 'fa-solid fa-calendar-check',
      summary: 'See the whole month on one sheet, and mark attendance yourself when it is needed.',
      steps: [
        'Open Attendance, then Attendance Records. The whole month is on one sheet.',
        'Green is present and red is absent. The others are in the legend.',
        'Change the month at the top, or download the sheet in Excel.',
        'Open Manual Attendance to mark the time for someone yourself.',
        'For absent, half day or leave, use Mark Leave/Status.',
        'Today’s Summary shows the days worked and the leave of each person.',
      ],
      videos: [{ label: 'Step by step', file: '03-attendance', seconds: 61 }],
      screens: ['/hrms/attendance', '/hrms/attendance/manual'],
    },
    {
      id: 'leave-and-holidays',
      title: 'Leave and holidays',
      icon: 'fa-solid fa-umbrella-beach',
      summary: 'Set the kinds of leave, add the holidays, and approve requests.',
      steps: [
        'Open Leaves, then Leave Types & Policies, and click Create Leave Type.',
        'Type the name and the days per year, tick what is allowed, and save.',
        'Open Holidays, click Add Holiday and fill in the name and date.',
        'Open Team Requests and click Approve or Reject. The balance is cut on its own.',
        'Leave Balance shows the days left, and Leave Calendar shows who is away.',
      ],
      videos: [{ label: 'Step by step', file: '04-leave-and-holidays', seconds: 67 }],
      screens: ['/hrms/leaves/types', '/hrms/leaves/holidays', '/hrms/leaves/team'],
    },
    {
      id: 'salary-set-up',
      title: 'Salary set-up',
      icon: 'fa-solid fa-sliders',
      summary: 'Do this once: make the parts of a salary, and give each person their pay.',
      steps: [
        'Open Payroll, then Salary Setup, and click Seed Standard Indian Defaults.',
        'Look at the parts of the salary and the structure. You can edit them.',
        'Open Employee Salary and click Assign / Revise Salary.',
        'Choose the person and type the yearly CTC. The breakup is worked out for you.',
        'Do the same for everyone, or use Bulk Assign.',
        'Ask your CA to check the first salaries before you pay.',
      ],
      videos: [{ label: 'Step by step', file: '05-salary-set-up', seconds: 70 }],
      screens: ['/hrms/payroll/masters/salary-setup', '/hrms/payroll/employee-salary'],
    },
    {
      id: 'monthly-payroll',
      title: 'Monthly payroll',
      icon: 'fa-solid fa-indian-rupee-sign',
      summary: 'Run the salary of the month, approve it, and give the payslips.',
      steps: [
        'Open Payroll, then Monthly Run, and check the paid days.',
        'Add an advance, a loan or a bonus, if there is any.',
        'Click Process Monthly Payroll and check the figures.',
        'Look at the totals and click Approve Payroll.',
        'Download the bank file and pay from your bank.',
        'Open Payslips to see or download each payslip.',
      ],
      videos: [{ label: 'Step by step', file: '06-monthly-payroll', seconds: 79 }],
      screens: ['/hrms/payroll/monthly-run', '/hrms/payroll/payslips', '/hrms/payroll/reports'],
    },
    {
      id: 'hiring',
      title: 'Hiring',
      icon: 'fa-solid fa-user-tie',
      summary: 'Take an application, shortlist the person, and move them through each stage.',
      steps: [
        'Open Recruitment, then Create Application, and fill in the details.',
        'Open the application and change the status to Shortlisted.',
        'Open Hiring Pipeline to see all the stages.',
        'When a stage is over, click Complete, give marks and save.',
        'At the end, add the person in Onboarding.',
      ],
      videos: [{ label: 'Step by step', file: '07-hiring', seconds: 70 }],
      screens: ['/hrms/recruitment/create-application', '/hrms/job-applications', '/hrms/recruitment'],
    },
    {
      id: 'documents-and-notices',
      title: 'Documents and notices',
      icon: 'fa-solid fa-file-lines',
      summary: 'Keep each employee’s papers in one place, and post a notice for everyone.',
      steps: [
        'Open Documents, then Manage Documents, and click Upload Document.',
        'Choose the employee and the type, pick the file and click Upload.',
        'In the HR login, open Dashboard, then Manage Notices, and click Add Notice.',
        'Write the notice, set the last date and click Publish Notice.',
      ],
      videos: [{ label: 'Step by step', file: '08-documents-and-notices', seconds: 63 }],
      screens: ['/hrms/ManageDocuments', '/hr/notices'],
    },
    {
      id: 'tasks-and-appraisal',
      title: 'Tasks and appraisal',
      icon: 'fa-solid fa-list-check',
      summary: 'Give work with a last date, see how each person is doing, and do the appraisal.',
      steps: [
        'Open Tasks and click Create Task. Choose the person and the last date.',
        'When the work is done, the employee clicks Complete and writes a short note.',
        'In the HR login, open Performance, then Team Performance, to see the scores.',
        'Open Appraisal Center, click Start Appraisal, and give the stars and the increase.',
      ],
      videos: [{ label: 'Step by step', file: '09-tasks-and-appraisal', seconds: 81 }],
      screens: ['/hrms/tasks', '/hrms/team-performance', '/hrms/appraisal'],
    },
    {
      id: 'assets',
      title: 'Assets',
      icon: 'fa-solid fa-laptop',
      summary: 'Know who has which laptop, phone or tool of the company.',
      steps: [
        'Open Assets and click Add Asset. Type the name, serial number and cost.',
        'Open All Assets and click Assign. Choose the employee.',
        'The employee opens My Assets and confirms.',
        'When it comes back, click Return on the same row.',
      ],
      videos: [{ label: 'Step by step', file: '10-assets', seconds: 60 }],
      screens: ['/hrms/assets', '/hrms/assets/list'],
    },
    EMPLOYEE_PORTAL,
    {
      id: 'when-someone-leaves',
      title: 'When someone leaves',
      icon: 'fa-solid fa-door-open',
      summary: 'Take back company things, hand over the work and close the exit properly.',
      steps: [
        'In the HR login, open Offboarding Checklists and make the exit checklist once.',
        'Open Offboarding and click Create Offboarding.',
        'Choose the person, the last day and the checklist, then start it.',
        'Tick each job when it is done.',
      ],
      videos: [{ label: 'Step by step', file: '12-when-someone-leaves', seconds: 68 }],
      screens: ['/hrms/offboarding', '/hrms/offboarding/checklists'],
    },
  ],
};

interface HrmsScreen {
  to: string;
  label: string;
  icon: string;
  /** Missing means everyone can open it. */
  roles?: readonly string[];
}

const OFFICE = ['administrator', 'organization', 'hr'];
const OWNER = ['administrator', 'organization'];
const HR = ['hr'];

/** The screens the lessons link to, and who can open each. */
export const HRMS_SCREENS: readonly HrmsScreen[] = [
  { to: '/hrms', label: 'Dashboard', icon: 'fa-solid fa-chart-pie' },
  { to: '/hrms/department', label: 'Departments', icon: 'fa-solid fa-sitemap', roles: OFFICE },
  { to: '/hrms/shifts', label: 'Working Schedules', icon: 'fa-solid fa-business-time', roles: OFFICE },
  { to: '/hrms/onboarding', label: 'Onboarding', icon: 'fa-solid fa-user-plus', roles: OFFICE },
  { to: '/hrms/employees', label: 'Employees', icon: 'fa-solid fa-users', roles: OFFICE },
  { to: '/org/hr/assign', label: 'Assign HR', icon: 'fa-solid fa-shuffle', roles: OWNER },
  { to: '/hrms/attendance', label: 'Attendance Records', icon: 'fa-solid fa-calendar-check', roles: OFFICE },
  { to: '/hrms/attendance/manual', label: 'Manual Attendance', icon: 'fa-solid fa-pen-to-square', roles: OFFICE },
  { to: '/hrms/leaves/holidays', label: 'Holidays', icon: 'fa-solid fa-umbrella-beach', roles: OFFICE },
  { to: '/hrms/leaves/types', label: 'Leave Types', icon: 'fa-solid fa-list', roles: OFFICE },
  { to: '/hrms/leaves/team', label: 'Team Requests', icon: 'fa-solid fa-inbox', roles: OFFICE },
  { to: '/hrms/payroll/masters/salary-setup', label: 'Salary Setup', icon: 'fa-solid fa-sliders', roles: OWNER },
  { to: '/hrms/payroll/employee-salary', label: 'Employee Salary', icon: 'fa-solid fa-indian-rupee-sign', roles: OWNER },
  { to: '/hrms/payroll/monthly-run', label: 'Monthly Run', icon: 'fa-solid fa-calculator', roles: OWNER },
  { to: '/hrms/payroll/payslips', label: 'Payslips', icon: 'fa-solid fa-file-invoice', roles: OWNER },
  { to: '/hrms/payroll/reports', label: 'Payroll Reports', icon: 'fa-solid fa-chart-column', roles: OWNER },
  { to: '/hrms/recruitment/create-application', label: 'Create Application', icon: 'fa-solid fa-file-circle-plus', roles: OFFICE },
  { to: '/hrms/job-applications', label: 'Job Applications', icon: 'fa-solid fa-file-lines', roles: OFFICE },
  { to: '/hrms/recruitment', label: 'Hiring Pipeline', icon: 'fa-solid fa-user-tie', roles: OFFICE },
  { to: '/hrms/ManageDocuments', label: 'Manage Documents', icon: 'fa-solid fa-folder-open', roles: OFFICE },
  { to: '/hr/notices', label: 'Manage Notices', icon: 'fa-solid fa-bullhorn', roles: HR },
  { to: '/hrms/tasks', label: 'Tasks', icon: 'fa-solid fa-list-check', roles: OFFICE },
  { to: '/hrms/team-performance', label: 'Team Performance', icon: 'fa-solid fa-chart-line', roles: HR },
  { to: '/hrms/appraisal', label: 'Appraisal Center', icon: 'fa-solid fa-award', roles: HR },
  { to: '/hrms/assets', label: 'Assets', icon: 'fa-solid fa-laptop', roles: OFFICE },
  { to: '/hrms/assets/list', label: 'All Assets', icon: 'fa-solid fa-boxes-stacked', roles: OFFICE },
  { to: '/hrms/me', label: 'Portal Home', icon: 'fa-solid fa-house' },
  { to: '/hrms/me/leaves', label: 'My Leaves', icon: 'fa-solid fa-calendar-xmark' },
  { to: '/hrms/me/attendance', label: 'My Attendance', icon: 'fa-solid fa-calendar-check' },
  { to: '/hrms/offboarding', label: 'Offboarding', icon: 'fa-solid fa-user-minus', roles: OFFICE },
  { to: '/hrms/offboarding/checklists', label: 'Offboarding Checklists', icon: 'fa-solid fa-list-check', roles: OFFICE },
];

export const hrmsScreensFor = (role = '') => HRMS_SCREENS.filter(({ roles }) => !roles || roles.includes(role));

/** Employees get only the lesson about their own login. */
export const hrmsTutorialsFor = (role = ''): TutorialLibrary =>
  [...OFFICE, 'manager'].includes(role) ? HRMS_TUTORIALS : { ...HRMS_TUTORIALS, lessons: [EMPLOYEE_PORTAL] };
