import dotenv from "dotenv";
import { existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

// This file must be imported first to ensure env vars are loaded
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

console.log('🔌 initializing env from:', __dirname);

// Determine which env file to use
const explicitEnvFile = process.env.ENV_FILE?.trim();
const mode =
    process.env.NODE_ENV ||
    process.env.APP_ENV ||
    process.env.ENVIRONMENT ||
    process.env.MODE ||
    process.env.RUNTIME_ENV ||
    '';
const normalizedMode = mode.toLowerCase();
const isProduction = normalizedMode === 'production' || process.env.PROD === 'true' || process.env.IS_PROD === 'true';
const forceProduction = process.env.FORCE_ENV_PRODUCTION === 'true' || process.env.USE_ENV_PRODUCTION === 'true';
const envFile = explicitEnvFile || ((isProduction || forceProduction) ? '.env.production' : '.env');

console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}, searching for: ${envFile}`);

// Try multiple possible paths for .env file
// We want to reach the project root or the monorepo root
const possiblePaths = [
    // If running from dist/src/config (production)
    resolve(__dirname, `../../../../${envFile}`),
    // If running from src/config (local dev) -> ../../.. goes to Maxpine_CRM/
    resolve(__dirname, `../../../${envFile}`),
    // Fallback to current working directory
    resolve(process.cwd(), envFile),
    resolve(process.cwd(), `../${envFile}`)
];

// If production env file not found, fallback to standard .env
if (isProduction) {
    possiblePaths.push(
        resolve(__dirname, '../../../../.env'),
        resolve(__dirname, '../../../.env'),
        resolve(process.cwd(), '.env'),
        resolve(process.cwd(), '../.env')
    );
}

let envPath: string | null = null;
for (const path of possiblePaths) {
    if (existsSync(path)) {
        envPath = path;
        console.log(`✅ Found environment file at: ${envPath}`);
        break;
    }
}

if (envPath) {
    dotenv.config({ path: envPath });
} else {
    console.log(`⚠️ No ${envFile} file found, using process.env`);
    dotenv.config();
}

export const ENV_LOADED = true;
