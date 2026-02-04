/**
 * Global UI Terminology mapping.
 * Used to translate internal database states (like 'sold') to user-facing labels (like 'Booked').
 */
export const UI_TERMINOLOGY = {
    SOLD: 'Booked',
    SOLD_TO: 'Booked To',
    SOLD_BY: 'Booked By',
    SOLD_DATE: 'Booking Date'
} as const;
