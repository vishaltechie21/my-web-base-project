// API Base URL configuration
// If VITE_API_BASE_URL is empty string or not set, use relative URLs (same origin)
// This allows nginx to proxy /api/ requests to the backend internally
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV
    ? 'https://maxpine-crm-es6v.onrender.com'
    : ''); // Empty string = relative URLs for production (nginx handles routing)

export { API_BASE_URL };