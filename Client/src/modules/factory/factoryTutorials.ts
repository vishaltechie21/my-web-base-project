import type { TutorialLibrary } from '@shared/components/tutorials/tutorialLibrary';

/**
 * The factory help videos, in the order a new user should watch them.
 *
 * The files are in `Client/public/tutorials/factory`. Each video has a
 * preview picture beside it with the same name, ending in `.jpg`.
 */
export const FACTORY_TUTORIALS: TutorialLibrary = {
  folder: '/tutorials/factory',
  lessons: [
    {
      id: 'introduction',
      title: 'Factory module at a glance',
      icon: 'fa-solid fa-industry',
      summary: 'A short tour of the whole factory module, and the kinds of factory it is ready for.',
      steps: [
        'Stock and buying: what you have, what is low, and what is on its way.',
        'Making: where the pieces of each order are now.',
        'Selling: customer orders, dispatches, GST bills and labels.',
        'Wages: job work and what each worker is owed.',
        'The stages are ready for footwear, garments, furniture and electronics. You can change them.',
      ],
      videos: [{ label: 'Introduction', file: '00-factory-at-a-glance', seconds: 69 }],
      screens: ['/factory/dashboard'],
    },
    {
      id: 'set-up',
      title: 'First set-up',
      icon: 'fa-solid fa-sliders',
      summary: 'Do this once: say what you make, look at the stages and stores, and fill in your GST details.',
      steps: [
        'Choose what you make and click Start. Units, sizes and stages are filled in for you.',
        'Open Stages to see the steps of your work. Add or rename them if yours are different.',
        'Open Stores and add each place where you keep goods.',
        'Open Factory Settings, say whether you charge GST and type your GSTIN.',
        'Ask your CA to check the GST rate, then click Save.',
      ],
      videos: [{ label: 'Step by step', file: '01-first-set-up', seconds: 78 }],
      screens: ['/factory/stages', '/factory/stores', '/factory/settings'],
    },
    {
      id: 'staff',
      title: 'Staff logins',
      icon: 'fa-solid fa-id-badge',
      summary: 'Give each person their own login. The role decides what they can see and enter.',
      steps: [
        'Open Staff Logins and click New login.',
        'Choose the role, such as Floor Supervisor or Store Keeper.',
        'Fill in the name, mobile, email and a password, then click Create login.',
        'Use Edit to change the role, Password to set a new one, and Deactivate when the person leaves.',
      ],
      videos: [{ label: 'Step by step', file: '02-staff-logins', seconds: 68 }],
      screens: ['/factory/staff'],
    },
    {
      id: 'buying',
      title: 'Materials and buying',
      icon: 'fa-solid fa-cart-shopping',
      summary: 'Add your material, order it from the supplier, and see the stock go up when it arrives.',
      steps: [
        'Open Materials and click New material. Set the reorder level so you are told when stock is low.',
        'If you have a list in Excel, click Load from Excel. The opening stock comes with it.',
        'Open Purchase Orders and click New purchase order. Pick the supplier and material, then fill in quantity and rate.',
        'When the goods arrive, open the order and click Receive goods. Write what is good and what is rejected.',
        'Open Stock to see what you have. Low material is marked.',
      ],
      videos: [{ label: 'Step by step', file: '03-materials-and-buying', seconds: 95 }],
      screens: ['/factory/materials', '/factory/purchase-orders', '/factory/goods-receipts', '/factory/stock'],
    },
    {
      id: 'orders',
      title: 'Products, customer orders and work orders',
      icon: 'fa-solid fa-clipboard-list',
      summary: 'Set up a product once, then turn a customer order into a work order for the floor.',
      steps: [
        'Open Products and click New product. Fill in the name, sizes, colours, HSN code and MRP.',
        'Write the piece rate for each stage, and the material for one piece.',
        'Open Customer Orders and click New customer order. Fill in how many of each size.',
        'Click Make work order. It is filled from the customer order.',
        'Print the job card and give it to the floor.',
      ],
      videos: [{ label: 'Step by step', file: '04-products-orders-work-orders', seconds: 90 }],
      screens: ['/factory/products', '/factory/customer-orders', '/factory/work-orders'],
    },
    {
      id: 'production',
      title: 'Entering the work done',
      icon: 'fa-solid fa-hammer',
      summary: 'What the supervisor does every day, on a laptop or on a phone, even when the internet is down.',
      steps: [
        'Open the work order and click Enter work done. The next stage is chosen for you.',
        'Pick the worker. If every piece is good, click All are good.',
        'If not, write how many are good, rejected or to be done again, and choose the reason.',
        'Click Save. The material is taken out of stock and the wages are counted.',
        'With no internet, the entry waits on the phone and is sent when it is back. Keep the page open.',
      ],
      videos: [
        { label: 'On a laptop', file: '05-production-entry', seconds: 68 },
        { label: 'On a phone', file: '05-production-entry-phone', seconds: 45, portrait: true },
      ],
      screens: ['/factory/work-orders', '/factory/production'],
    },
    {
      id: 'job-work',
      title: 'Job work outside',
      icon: 'fa-solid fa-truck-fast',
      summary: 'Send pieces to an outside job worker, know what is lying with them, and take the work back.',
      steps: [
        'Open the work order and click Send for job work. Pick or add the job worker.',
        'Choose the stage and click Send all. Write the charge for each piece.',
        'Click Add material from the recipe if material goes along. Save and print the challan.',
        'Stock shows what is lying with each job worker.',
        'When it comes back, open the challan and click Receive back. The charge to pay is worked out.',
      ],
      videos: [{ label: 'Step by step', file: '06-job-work', seconds: 66 }],
      screens: ['/factory/job-work', '/factory/job-work-receipts', '/factory/job-workers'],
    },
    {
      id: 'wages',
      title: 'Workers and wages',
      icon: 'fa-solid fa-hand-holding-dollar',
      summary: 'Pay piece-rate and daily workers from one sheet.',
      steps: [
        'Open Workers and click New worker. Fill in a daily wage only for those paid by the day.',
        'Open Wages and click New wage sheet. Piece work is already counted from the work done.',
        'Write the days for daily workers, and any advance to take back.',
        'Choose cash or bank and click Close wages. The accounts are updated.',
        'Print the sheet for signatures.',
      ],
      videos: [{ label: 'Step by step', file: '07-workers-and-wages', seconds: 59 }],
      screens: ['/factory/workers', '/factory/wages'],
    },
    {
      id: 'dispatch',
      title: 'Dispatch, GST bill and returns',
      icon: 'fa-solid fa-truck',
      summary: 'Send the goods, make the tax invoice, print labels, and give a credit note when goods come back.',
      steps: [
        'Open the customer order and click Send goods. Fill in the cartons, transporter and vehicle.',
        'Click Make bill. Fill in the GSTIN and address of the customer the first time.',
        'Click Transport and e-way bill to copy the details to the government portal.',
        'Click Labels to print stickers for boxes and cartons.',
        'If goods come back, click Goods came back on the dispatch, then Make credit note.',
      ],
      videos: [{ label: 'Step by step', file: '08-dispatch-and-gst-bill', seconds: 91 }],
      screens: ['/factory/customer-orders', '/factory/dispatches', '/factory/sales-returns'],
    },
    {
      id: 'reports',
      title: 'Supplier bills, reports and profit',
      icon: 'fa-solid fa-chart-column',
      summary: 'Get everything ready for your CA, and see what each product costs and earns.',
      steps: [
        'Open the goods receipt and enter the supplier bill with its GST.',
        'Open Factory Reports to see the GST you charged and the GST you paid.',
        'Click Excel for your CA, or Tally files to import in Tally.',
        'Open Cost and profit to see the cost of one piece and the profit on each product.',
      ],
      videos: [{ label: 'Step by step', file: '09-reports-and-tally', seconds: 68 }],
      screens: ['/factory/goods-receipts', '/factory/reports'],
    },
  ],
};
