import { day, newKey, send, unknownId, type Suite } from '../client.mts'

export async function factoryCases({ entry, note }: Suite) {
  const set = await entry('Settings', 'choose the type of factory', ['owner', 'PUT', '/factory/settings', { factory_type: 'shoes' }], 'saved')
  await entry('Settings', 'a type that does not exist', ['owner', 'PUT', '/factory/settings', { version: set.data?.settings_version, factory_type: 'rockets' }], { says: 'The factory stays a shoe factory', when: ({ status, data }) => status < 500 && (status >= 400 || data.settings?.factory_type === 'shoes') })
  await entry('Settings', 'a viewer changes them', ['viewer', 'PUT', '/factory/settings', { factory_type: 'dye' }], 'refused')
  await send('otherCompany', 'PUT', '/factory/settings', { factory_type: 'dye' })
  const place = set.data?.places?.[0]?.id
  const [first, second, third] = set.data?.stages ?? []

  // Material, supplier, customer
  const material = (over: object = {}) => ({ name: 'Upper leather', unit: 'sq ft', reorder_level: 50, data: { category: 'Upper leather' }, ...over })
  const materials = '/factory/masters/material'
  const leather = await entry('Material', 'add a material', ['owner', 'POST', materials, material()], 'saved')
  const sole = await entry('Material', 'add a second material', ['owner', 'POST', materials, material({ name: 'Rubber sole', unit: 'pair', data: { category: 'Sole' } })], 'saved')
  await entry('Material', 'no name', ['owner', 'POST', materials, material({ name: ' ' })], 'refused')
  await entry('Material', 'no unit', ['owner', 'POST', materials, material({ name: 'No unit', unit: '' })], 'refused')
  await entry('Material', 'reorder level below zero', ['owner', 'POST', materials, material({ name: 'Minus', reorder_level: -1 })], 'refused')
  await entry('Material', 'a name of 5000 letters', ['owner', 'POST', materials, material({ name: 'x'.repeat(5000) })], { says: 'It is refused or cut to a length a page can show', when: ({ status, data }) => status < 500 && (status >= 400 || data.name.length <= 300) })
  await entry('Material', 'a name in Hindi', ['owner', 'POST', materials, material({ name: 'चमड़ा काला' })], 'saved')
  await entry('Material', 'a viewer adds one', ['viewer', 'POST', materials, material({ name: 'Viewer' })], 'refused')
  await entry('Material', 'another company changes it', ['otherCompany', 'PUT', `${materials}/${leather.data?.id}`, { name: 'Taken', version: 1 }], 'refused')
  const supplier = await entry('Supplier', 'add a supplier', ['owner', 'POST', '/factory/suppliers', { name: 'Agra Leather' }], 'saved')
  await entry('Supplier', 'the same name in small letters', ['owner', 'POST', '/factory/suppliers', { name: 'agra leather' }], 'refused')
  await entry('Supplier', 'a wrong GSTIN', ['owner', 'PUT', `/factory/suppliers/${supplier.data?.id}`, { gstin: '123' }], 'refused')
  const customer = await entry('Customer', 'add a customer', ['owner', 'POST', '/factory/customers', { name: 'Delhi Mart' }], 'saved')
  await entry('Customer', 'no name', ['owner', 'POST', '/factory/customers', { name: '' }], 'refused')

  // Buying and stock
  const doc = (kind: string) => `/factory/documents/${kind}`
  const buy = (over: object = {}) => ({ request_key: newKey(), party_ledger_id: supplier.data?.id, due_date: day(10), lines: [{ item_id: leather.data?.id, qty: 100, rate: 120 }], ...over })
  const order = await entry('Purchase order', 'order a material', ['owner', 'POST', doc('purchase_order'), buy()], 'saved')
  await entry('Purchase order', 'no lines', ['owner', 'POST', doc('purchase_order'), buy({ lines: [] })], 'refused')
  await entry('Purchase order', 'quantity zero', ['owner', 'POST', doc('purchase_order'), buy({ lines: [{ item_id: leather.data?.id, qty: 0, rate: 120 }] })], 'refused')
  await entry('Purchase order', 'quantity below zero', ['owner', 'POST', doc('purchase_order'), buy({ lines: [{ item_id: leather.data?.id, qty: -5, rate: 120 }] })], 'refused')
  await entry('Purchase order', 'quantity in words', ['owner', 'POST', doc('purchase_order'), buy({ lines: [{ item_id: leather.data?.id, qty: 'ten', rate: 120 }] })], 'refused')
  await entry('Purchase order', 'a rate below zero', ['owner', 'POST', doc('purchase_order'), buy({ lines: [{ item_id: leather.data?.id, qty: 5, rate: -1 }] })], 'refused')
  await entry('Purchase order', 'a material that does not exist', ['owner', 'POST', doc('purchase_order'), buy({ lines: [{ item_id: unknownId, qty: 5, rate: 1 }] })], 'refused')
  await entry('Purchase order', 'a date that does not exist', ['owner', 'POST', doc('purchase_order'), buy({ due_date: '2027-02-30' })], 'refused')
  await entry('Purchase order', 'a quantity too large to hold', ['owner', 'POST', doc('purchase_order'), buy({ lines: [{ item_id: leather.data?.id, qty: 1e18, rate: 1e18 }] })], 'refused')
  const once = buy()
  const twice = await Promise.all([1, 2].map(() => send('owner', 'POST', doc('purchase_order'), once)))
  note('Purchase order', 'a double click', 'the same order twice at once', 'One order is made', twice.map(({ status, data, error }) => `${status} ${data?.id ?? error}`).join(' and '), Boolean(twice[0].data?.id) && twice[0].data.id === twice[1].data?.id)
  const receive = (over: object = {}) => ({ request_key: newKey(), parent_id: order.data?.id, data: { place_id: place, bill_no: 'B-1' }, lines: [{ item_id: leather.data?.id, parent_line: 1, qty: 60 }], ...over })
  const receipt = await entry('Goods receipt', 'receive a part', ['owner', 'POST', doc('goods_receipt'), receive()], 'saved')
  await entry('Goods receipt', 'more than was ordered', ['owner', 'POST', doc('goods_receipt'), receive({ lines: [{ item_id: leather.data?.id, parent_line: 1, qty: 41 }] })], 'refused')
  await entry('Goods receipt', 'without an order', ['owner', 'POST', doc('goods_receipt'), { request_key: newKey(), party_ledger_id: supplier.data?.id, data: { place_id: place }, lines: [{ item_id: sole.data?.id, qty: 40, rate: 100 }] }], 'saved')
  await entry('Goods receipt', 'another company receives it', ['otherCompany', 'POST', doc('goods_receipt'), receive()], 'refused')
  const issue = (qty: number) => ({ request_key: newKey(), data: { place_id: place, issued_to: 'Cutting' }, lines: [{ item_id: leather.data?.id, qty }] })
  await entry('Material issue', 'issue a material', ['owner', 'POST', doc('material_issue'), issue(5)], 'saved')
  await entry('Material issue', 'more than there is', ['owner', 'POST', doc('material_issue'), issue(5000)], 'refused')
  const rush = await Promise.all(Array.from({ length: 6 }, () => send('owner', 'POST', doc('material_issue'), issue(20))))
  note('Material issue', 'six people take 20 from 55 at once', '6 x 20 from 55', 'Two can, and stock is never below zero', rush.map(({ status }) => status).join(', '), rush.filter(({ status }) => status === 201).length === 2)
  await entry('Goods receipt', 'cancel one that is already used', ['owner', 'POST', `${doc('goods_receipt')}/${receipt.data?.id}/cancel`, { reason: 'Test' }], 'refused')

  // Product, order, production
  const style = (over: object = {}) => ({ name: 'Oxford', unit: 'pair', data: { sizes: '6, 7, 8' }, colours: [{ name: 'Tan' }], route: [first, second, third].map((stage) => ({ stage_id: stage?.id, rate: 10 })), bom: [{ item_id: sole.data?.id, qty: 1, stage_id: third?.id }], ...over })
  const product = await entry('Product', 'add a product with its recipe', ['owner', 'POST', '/factory/masters/style', style()], 'saved')
  await entry('Product', 'a recipe quantity below zero', ['owner', 'POST', '/factory/masters/style', style({ name: 'Minus', bom: [{ item_id: sole.data?.id, qty: -1, stage_id: third?.id }] })], 'refused')
  await entry('Product', 'the same stage twice', ['owner', 'POST', '/factory/masters/style', style({ name: 'Twice', route: [{ stage_id: first?.id, rate: 1 }, { stage_id: first?.id, rate: 1 }], bom: [] })], 'refused')
  const article = product.data?.data?.colours?.[0]?.id
  const sell = (over: object = {}) => ({ request_key: newKey(), party_ledger_id: customer.data?.id, due_date: day(20), lines: [{ item_id: article, size: '7', qty: 10, rate: 2400 }], ...over })
  const sale = await entry('Customer order', 'take an order', ['owner', 'POST', doc('sales_order'), sell()], 'saved')
  await entry('Customer order', 'a size the product does not have', ['owner', 'POST', doc('sales_order'), sell({ lines: [{ item_id: article, size: '44', qty: 1, rate: 1 }] })], 'refused')
  const work = await entry('Work order', 'plan the order', ['owner', 'POST', doc('work_order'), { request_key: newKey(), parent_id: sale.data?.id, data: { place_id: place }, lines: [{ item_id: article, size: '7', qty: 10 }] }], 'saved')
  const worker = await entry('Worker', 'add a worker', ['owner', 'POST', '/factory/masters/worker', { name: 'Ramesh' }], 'saved')
  const make = (stage: { id?: string } | undefined, qty: number) => ({ request_key: newKey(), worker_id: worker.data?.id, parent_id: work.data?.id, stage_id: stage?.id, lines: [{ parent_line: 1, qty }] })
  await entry('Production', 'the second stage before the first', ['owner', 'POST', doc('production'), make(second, 1)], 'refused')
  await entry('Production', 'the first stage', ['owner', 'POST', doc('production'), make(first, 10)], 'saved')
  await entry('Production', 'more pieces than the work order', ['owner', 'POST', doc('production'), make(first, 1)], 'refused')
  // A second work order, so that a wrong entry that gets through does not disturb the steps that follow.
  const spare = await send('owner', 'POST', doc('work_order'), { request_key: newKey(), data: { place_id: place }, lines: [{ item_id: article, size: '8', qty: 10 }] })
  const wrong = (qty: number) => ({ ...make(first, qty), parent_id: spare.data?.id })
  await entry('Production', 'half a pair', ['owner', 'POST', doc('production'), wrong(0.5)], 'refused')
  await entry('Production', 'pieces below zero', ['owner', 'POST', doc('production'), wrong(-3)], 'refused')
  await entry('Production', 'a viewer enters work', ['viewer', 'POST', doc('production'), make(second, 1)], 'refused')
  await entry('Production', 'the second stage', ['owner', 'POST', doc('production'), make(second, 10)], 'saved')
  await entry('Production', 'the last stage', ['owner', 'POST', doc('production'), make(third, 10)], 'saved')

  // Sending goods
  const dispatch = (qty: number) => ({ request_key: newKey(), parent_id: sale.data?.id, party_ledger_id: customer.data?.id, data: { place_id: place }, lines: [{ item_id: article, size: '7', qty, parent_line: 1 }] })
  await entry('Dispatch', 'more than was ordered', ['owner', 'POST', doc('dispatch'), dispatch(11)], 'refused')
  const sent = await entry('Dispatch', 'send the order', ['owner', 'POST', doc('dispatch'), dispatch(10)], 'saved')
  await entry('Dispatch', 'send it again', ['owner', 'POST', doc('dispatch'), dispatch(1)], 'refused')
  await entry('Dispatch', 'a wrong e-way bill number', ['owner', 'PUT', `${doc('dispatch')}/${sent.data?.id}`, { version: sent.data?.version, data: { eway_no: '12' } }], 'refused')
  await entry('Dispatch', 'another company cancels it', ['otherCompany', 'POST', `${doc('dispatch')}/${sent.data?.id}/cancel`, { reason: 'Test' }], 'refused')
  await entry('Reports', 'stock is not below zero', ['owner', 'GET', '/factory/stock'], { says: 'Every balance is zero or more', when: ({ data }) => Array.isArray(data?.data) && data.data.every((row: { qty: number }) => row.qty >= 0) })
}
