
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error('Missing Supabase environment variables');
    process.exit(1);
}

const supabase = createClient(SUPABASE_URL as string, SUPABASE_SERVICE_ROLE_KEY as string);

async function checkBiometricStatus() {
    console.log('--- Biometric Devices ---');
    const { data: devices, error: deviceError } = await supabase
        .from('biometric_devices')
        .select('*');
    
    if (deviceError) {
        console.error('Error fetching devices:', deviceError);
    } else {
        console.table(devices);
    }

    console.log('\n--- Recent Sync Logs ---');
    const { data: logs, error: logError } = await supabase
        .from('biometric_sync_logs')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(10);
    
    if (logError) {
        console.error('Error fetching logs:', logError);
    } else {
        console.table(logs);
    }

    console.log('\n--- Attendance Logs (sample) ---');
    const { data: attLogs, error: attError } = await supabase
        .from('attendance_logs')
        .select('*')
        .order('timestamp', { ascending: false })
        .limit(5);
    
    if (attError) {
        console.error('Error fetching attendance logs:', attError);
    } else {
        console.table(attLogs);
    }
}

checkBiometricStatus();
