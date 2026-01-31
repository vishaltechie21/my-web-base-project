import dotenv from "dotenv";
import { existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

// This file must be imported first to ensure env vars are loaded
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('🔌 initializing env from:', __dirname);

// Try multiple possible paths for .env file
// We want to reach the project root or the monorepo root
const possiblePaths = [
    // If running from dist/src/config (production)
    resolve(__dirname, '../../../../.env'),
    // If running from src/config (local dev) -> ../../.. goes to Maxpine_CRM/
    resolve(__dirname, '../../../.env'),
    // Fallback to current working directory
    resolve(process.cwd(), '.env'),
    resolve(process.cwd(), '../.env')
];

let envPath: string | null = null;
for (const path of possiblePaths) {
    if (existsSync(path)) {
        envPath = path;
        console.log(`✅ Found .env file at: ${envPath}`);
        break;
    }
}

if (envPath) {
    dotenv.config({ path: envPath });
} else {
    console.log('⚠️ No .env file found, using process.env');
    dotenv.config();
}

export const ENV_LOADED = true;
