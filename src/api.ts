// For localhost development (unused for now, but kept for future use)
const _LOCALHOST_API_BASE_URL = 'http://localhost:3002';



// For production (Render) - Currently using Render for personal use
export const PRODUCTION_API_BASE_URL = 'https://rushclick-crm-cymc.onrender.com';

// For production (AWS)
// const AWS_API_BASE_URL = 'https://api.rushclickmedia.com';

// Use Render URL as default base URL (for personal use)
export const API_BASE_URL = PRODUCTION_API_BASE_URL; // Using Render deployment

// To switch back to localhost for development, uncomment the line below:
// export const API_BASE_URL = typeof window !== 'undefined' && window.location.hostname.includes('localhost') ? _LOCALHOST_API_BASE_URL : PRODUCTION_API_BASE_URL;