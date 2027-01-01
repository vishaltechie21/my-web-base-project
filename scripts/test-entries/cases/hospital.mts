import { day, ids, send, unknownId, type Suite } from '../client.mts'

const slot = (offset: number, time = '10:00') => `${day(offset)}T${time}:00+05:30`

export async function hospitalCases({ entry, note }: Suite) {
  // Patients
  const person = (over: object = {}) => ({ full_name: 'Asha Devi', mobile: '9876543210', age_years: 40, gender: 'female', ...over })
  const patients = '/hospital/patients'
  const patient = await entry('Patient', 'register a patient', ['owner', 'POST', patients, person()], 'saved')
  const other = await entry('Patient', 'two people of a family on one mobile', ['owner', 'POST', patients, person({ full_name: 'Mohan Lal' })], 'saved')
  await entry('Patient', 'no name', ['owner', 'POST', patients, person({ full_name: '' })], 'refused')
  await entry('Patient', 'a mobile of 5 digits', ['owner', 'POST', patients, person({ mobile: '12345' })], 'refused')
  await entry('Patient', 'a mobile in letters', ['owner', 'POST', patients, person({ mobile: 'abcdefghij' })], 'refused')
  await entry('Patient', 'neither age nor birth date', ['owner', 'POST', patients, person({ age_years: '' })], 'refused')
  await entry('Patient', 'age below zero', ['owner', 'POST', patients, person({ age_years: -1 })], 'refused')
  await entry('Patient', 'age 500', ['owner', 'POST', patients, person({ age_years: 500 })], 'refused')
  await entry('Patient', 'a newborn of age 0', ['owner', 'POST', patients, person({ full_name: 'Baby of Asha', age_years: 0 })], 'saved')
  await entry('Patient', 'born tomorrow', ['owner', 'POST', patients, person({ age_years: undefined, date_of_birth: day(1) })], 'refused')
  await entry('Patient', 'a birth date that does not exist', ['owner', 'POST', patients, person({ age_years: undefined, date_of_birth: '2001-02-30' })], 'refused')
  await entry('Patient', 'a name in Hindi', ['owner', 'POST', patients, person({ full_name: 'आशा देवी' })], 'saved')
  await entry('Patient', 'a gender that is not in the list', ['owner', 'POST', patients, person({ gender: 'x' })], 'refused')
  await entry('Patient', 'a UHID already in use', ['owner', 'POST', patients, person({ uhid: patient.data?.uhid })], 'refused')
  await entry('Patient', 'another company opens the patient', ['otherCompany', 'GET', `${patients}/${patient.data?.id}`], 'refused')
  await entry('Patient', 'an employee without permission registers', ['viewer', 'POST', patients, person()], 'refused')
  const rush = await Promise.all(Array.from({ length: 5 }, (_, index) => send('owner', 'POST', patients, person({ full_name: `Queue Patient ${'ABCDE'[index]}` }))))
  note('Patient', 'five registrations at once', '5 at the same moment', 'Five patients with five numbers', rush.map(({ status, data, error }) => data?.uhid ?? `${status} ${error}`).join(', '), new Set(rush.map(({ data }) => data?.uhid).filter(Boolean)).size === 5)

  // Appointments
  const visit = (over: object = {}) => ({ patient_id: patient.data?.id, doctor_id: ids.doctor, scheduled_at: slot(2), appointment_type: 'consultation', ...over })
  const appointments = '/hospital/appointments'
  const booked = await entry('Appointment', 'book a visit', ['owner', 'POST', appointments, visit()], 'saved')
  await entry('Appointment', 'the same patient, doctor and time again', ['owner', 'POST', appointments, visit()], 'refused')
  await entry('Appointment', 'in the past', ['owner', 'POST', appointments, visit({ scheduled_at: slot(-2) })], 'refused')
  await entry('Appointment', 'no patient', ['owner', 'POST', appointments, visit({ patient_id: '' })], 'refused')
  await entry('Appointment', 'a doctor that does not exist', ['owner', 'POST', appointments, visit({ doctor_id: unknownId, scheduled_at: slot(3) })], 'refused')
  await entry('Appointment', 'a time that is not a time', ['owner', 'POST', appointments, visit({ scheduled_at: 'tomorrow' })], 'refused')
  await entry('Appointment', 'a fee below zero', ['owner', 'POST', appointments, visit({ consultation_fee: -100, scheduled_at: slot(4) })], 'refused')
  await entry('Appointment', 'finish before the start', ['owner', 'POST', `${appointments}/${booked.data?.id}/status`, { action: 'complete' }], 'refused')
  await entry('Appointment', 'cancel', ['owner', 'POST', `${appointments}/${booked.data?.id}/cancel`, { reason: 'Test', cancel_reason: 'Test' }], 'saved')
  await entry('Appointment', 'cancel twice', ['owner', 'POST', `${appointments}/${booked.data?.id}/cancel`, { reason: 'Test', cancel_reason: 'Test' }], 'refused')

  // Bills
  const bill = (over: object = {}, line: object = {}) => ({ patient_id: patient.data?.id, items: [{ description: 'Consultation', item_type: 'consultation', quantity: 1, unit_price: 500, ...line }], ...over })
  const invoices = '/hospital/billing/invoices'
  const invoice = await entry('Bill', 'make a bill', ['owner', 'POST', invoices, bill()], 'saved')
  note('Bill', 'one line of 500 is a bill of 500', '1 x 500', '500', String(invoice.data?.grand_total), Number(invoice.data?.grand_total) === 500)
  await entry('Bill', 'no lines', ['owner', 'POST', invoices, bill({ items: [] })], 'refused')
  await entry('Bill', 'quantity below zero', ['owner', 'POST', invoices, bill({}, { quantity: -1 })], 'refused')
  await entry('Bill', 'a price below zero', ['owner', 'POST', invoices, bill({}, { unit_price: -1 })], 'refused')
  await entry('Bill', 'a price in words', ['owner', 'POST', invoices, bill({}, { unit_price: 'five hundred' })], 'refused')
  await entry('Bill', 'GST of 150%', ['owner', 'POST', invoices, bill({}, { gst_rate: 150 })], 'refused')
  await entry('Bill', 'a discount of 150%', ['owner', 'POST', invoices, bill({ discount_percent: 150 })], 'refused')
  await entry('Bill', 'a discount larger than the bill', ['owner', 'POST', invoices, bill({ discount_amount: 900 })], 'refused')
  await entry('Bill', 'a date that does not exist', ['owner', 'POST', invoices, bill({ invoice_date: '2027-02-30' })], 'refused')
  await entry('Bill', 'a patient of another company', ['otherCompany', 'POST', invoices, bill()], 'refused')
  const pay = `${invoices}/${invoice.data?.id}/payments`
  await entry('Payment', 'more than is due', ['owner', 'POST', pay, { amount: 501 }], 'refused')
  await entry('Payment', 'zero', ['owner', 'POST', pay, { amount: 0 }], 'refused')
  await entry('Payment', 'below zero', ['owner', 'POST', pay, { amount: -50 }], 'refused')
  await entry('Payment', 'an unknown way of paying', ['owner', 'POST', pay, { amount: 100, payment_method: 'shells' }], 'refused')
  await entry('Payment', 'a part', ['owner', 'POST', pay, { amount: 200, payment_method: 'upi' }], 'saved')
  const rest = await Promise.all([1, 2].map(() => send('owner', 'POST', pay, { amount: 300 })))
  const after = await send('owner', 'GET', `${invoices}/${invoice.data?.id}`)
  note('Payment', 'a double click on the rest', `${pay}: two payments of 300 at once, 300 is due`, '500 is paid in all', `${rest.map(({ status }) => status).join(' and ')}, paid ${after.data?.amount_paid}`, Number(after.data?.amount_paid) === 500)
  await entry('Refund', 'more than was paid', ['owner', 'POST', `${invoices}/${invoice.data?.id}/refund`, { amount: 5000 }], 'refused')

  // Beds
  const ward = await entry('Ward', 'add a ward', ['owner', 'POST', '/hospital/ipd/wards', { name: 'General' }], 'saved')
  await entry('Ward', 'the same name again', ['owner', 'POST', '/hospital/ipd/wards', { name: 'General' }], 'refused')
  const bed = await entry('Bed', 'add a bed', ['owner', 'POST', '/hospital/ipd/beds', { ward_id: ward.data?.id, bed_number: 'G-1', daily_charge: 800 }], 'saved')
  await entry('Bed', 'the same number again', ['owner', 'POST', '/hospital/ipd/beds', { ward_id: ward.data?.id, bed_number: 'G-1' }], 'refused')
  await entry('Bed', 'a charge below zero', ['owner', 'POST', '/hospital/ipd/beds', { ward_id: ward.data?.id, bed_number: 'G-2', daily_charge: -1 }], 'refused')
  const admissions = '/hospital/ipd/admissions'
  const stay = await entry('Admission', 'admit a patient', ['owner', 'POST', admissions, { patient_id: patient.data?.id, bed_id: bed.data?.id, admitting_doctor_id: ids.doctor }], 'saved')
  await entry('Admission', 'the same patient again', ['owner', 'POST', admissions, { patient_id: patient.data?.id }], 'refused')
  await entry('Admission', 'a second patient in the same bed', ['owner', 'POST', admissions, { patient_id: other.data?.id, bed_id: bed.data?.id }], 'refused')
  await entry('Admission', 'to be discharged before being admitted', ['owner', 'POST', admissions, { patient_id: other.data?.id, expected_discharge_at: slot(-5) }], 'refused')
  await entry('Discharge', 'before the admission', ['owner', 'POST', `${admissions}/${stay.data?.id}/discharge`, { discharged_at: slot(-5), status: 'discharged' }], 'refused')
  await entry('Discharge', 'discharge', ['owner', 'POST', `${admissions}/${stay.data?.id}/discharge`, { status: 'discharged' }], 'saved')
  await entry('Discharge', 'discharge twice', ['owner', 'POST', `${admissions}/${stay.data?.id}/discharge`, { status: 'discharged' }], 'refused')

  // Pharmacy
  const medicine = await entry('Medicine', 'add a medicine', ['owner', 'POST', '/hospital/pharmacy/items', { name: 'Paracetamol 650', category: 'medicine', unit: 'tablet', gst_rate: 12 }], 'saved')
  await entry('Medicine', 'no name', ['owner', 'POST', '/hospital/pharmacy/items', { name: '' }], 'refused')
  await entry('Medicine', 'GST below zero', ['owner', 'POST', '/hospital/pharmacy/items', { name: 'Minus GST', gst_rate: -5 }], 'refused')
  const stock = (over: object = {}) => ({ item_id: medicine.data?.id, batch_number: 'B1', quantity: 10, cost_price: 1, mrp: 2, expiry_date: day(200), ...over })
  await entry('Medicine stock', 'receive a batch', ['owner', 'POST', '/hospital/pharmacy/batches', stock()], 'saved')
  await entry('Medicine stock', 'quantity below zero', ['owner', 'POST', '/hospital/pharmacy/batches', stock({ quantity: -1 })], 'refused')
  await entry('Medicine stock', 'MRP below the cost', ['owner', 'POST', '/hospital/pharmacy/batches', stock({ batch_number: 'B2', cost_price: 5 })], 'refused')
  await entry('Medicine stock', 'an expiry date that does not exist', ['owner', 'POST', '/hospital/pharmacy/batches', stock({ batch_number: 'B3', expiry_date: '2027-02-30' })], 'refused')
  await send('owner', 'POST', '/hospital/pharmacy/batches', stock({ batch_number: 'OLD', quantity: 50, expiry_date: day(-10) }))
  const give = (quantity: number) => ({ patient_id: patient.data?.id, items: [{ item_id: medicine.data?.id, quantity }] })
  await entry('Dispense', 'more than the stock that is not expired', ['owner', 'POST', '/hospital/pharmacy/dispense', give(11)], 'refused')
  await entry('Dispense', 'zero', ['owner', 'POST', '/hospital/pharmacy/dispense', give(0)], 'refused')
  const taken = await Promise.all(Array.from({ length: 4 }, () => send('owner', 'POST', '/hospital/pharmacy/dispense', give(4))))
  note('Dispense', 'four counters give 4 from 10 at once', '4 x 4 from 10', 'One or two can, the others are told to try again', taken.map(({ status }) => status).join(', '), taken.every(({ status }) => status < 500) && [1, 2].includes(taken.filter(({ status }) => status < 300).length))

  // Lab
  const test = await entry('Lab test', 'add a test', ['owner', 'POST', '/hospital/lab/tests', { name: 'Blood Sugar', price: 100, parameters: [{ name: 'Glucose', unit: 'mg/dL' }] }], 'saved')
  await entry('Lab test', 'a price below zero', ['owner', 'POST', '/hospital/lab/tests', { name: 'Minus', price: -1 }], 'refused')
  const order = await entry('Lab order', 'order a test', ['owner', 'POST', '/hospital/lab/orders', { patient_id: patient.data?.id, test_ids: [test.data?.id] }], 'saved')
  await entry('Lab order', 'no tests', ['owner', 'POST', '/hospital/lab/orders', { patient_id: patient.data?.id, test_ids: [] }], 'refused')
  await entry('Lab order', 'a discount of 150%', ['owner', 'POST', '/hospital/lab/orders', { patient_id: patient.data?.id, test_ids: [test.data?.id], discount_percent: 150 }], 'refused')
  await entry('Lab order', 'a sample taken tomorrow', ['owner', 'POST', `/hospital/lab/orders/${order.data?.id}/sample`, { collected_at: slot(1), at: slot(1) }], 'refused')
  await entry('Lab order', 'approve without results', ['owner', 'POST', `/hospital/lab/orders/${order.data?.id}/approve`, {}], 'refused')
}
