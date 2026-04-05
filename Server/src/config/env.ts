import dotenv from "dotenv";
import { existsSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const VERBOSE_SERVER_LOGS = process.env.VERBOSE_SERVER_LOGS === 'true';

// This file must be imported first to ensure env vars are loaded
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Determine which env file to use
const isProduction = process.env.NODE_ENV === 'production';
const envFile = isProduction ? '.env.production' : '.env';

  
// Try Server/.env first, then repo root (Docker / single-file setups)
  
// Try multiple possible paths for .env file
// We want to reach the project root or the monorepo root
 
const possiblePaths = [
    resolve(__dirname, `../../${envFile}`), // Server/ (dev: src/config)
    resolve(__dirname, `../../../${envFile}`), // Server/ (dist) or repo (dev)
    resolve(__dirname, `../../../../${envFile}`), // repo (dist)
    resolve(process.cwd(), envFile),
    resolve(process.cwd(), `../${envFile}`),
];

// If production env file not found, fallback to standard .env
if (isProduction) {
    possiblePaths.push(
        resolve(__dirname, '../../.env'),
        resolve(__dirname, '../../../.env'),
        resolve(__dirname, '../../../../.env'),
        resolve(process.cwd(), '.env'),
        resolve(process.cwd(), '../.env')
    );
}

let envPath: string | null = null;
for (const path of possiblePaths) {
    if (existsSync(path)) {
        envPath = path;
  
                if (VERBOSE_SERVER_LOGS) {
                    console.log(`✅ Found environment file at: ${envPath}`);
                }
  
 
        break;
    }
}

if (envPath) {
        dotenv.config({ path: envPath, quiet: true });
} else {
  
        if (VERBOSE_SERVER_LOGS) {
            console.log(`⚠️ No ${envFile} file found, using process.env`);
        }
        dotenv.config({ quiet: true });
  
    dotenv.config();
 
}

export const ENV_LOADED = true;
