const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV
    ? 'http://localhost:3002'
    : 'https://rushclick-crm-zzn8.onrender.com');

export { API_BASE_URL };
