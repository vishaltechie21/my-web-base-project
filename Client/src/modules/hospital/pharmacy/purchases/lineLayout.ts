/**
 * The heading row and every line share these columns once there is room for
 * them. The width that counts is the bill's own, not the window's, because the
 * side menu may be open.
 */
export const LINE_GRID =
  '@min-[54rem]:grid-cols-[minmax(9rem,1fr)_5.5rem_4.5rem_3.75rem_3.25rem_3.25rem_4.5rem_4.5rem_3.5rem_3.25rem_5rem_1.75rem]';
export const LINE_HEADINGS = ['Medicine', 'Batch', 'Expiry', 'Quantity', 'In', 'Free', 'Rate', 'MRP', 'Disc. %', 'GST %', 'Amount', ''];
