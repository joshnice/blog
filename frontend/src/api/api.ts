// Remote
const productionApiUrl = "https://api-blog.joshliamnice.workers.dev";

// Set VITE_API_URL to point the frontend at a local or preview API.
export const apiUrl = import.meta.env.VITE_API_URL?.trim() || productionApiUrl;
