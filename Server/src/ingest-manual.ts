
import fs from 'fs';
import path from 'path';
import { SoapBiometricService, type BiometricDevice } from './services/soapBiometricService.js';
import { supabase } from './config/database.js';

type RawLog = {
    employee_id: string;
    punch_datetime: Date;
    punch_time_str: string;
};

type ProcessingReportItem = {
    employee_id: string;
    date: string;
    user_found: boolean;
    user_id?: string;
    action: 'insert' | 'update' | 'skip' | 'error';
    reason: string;
};

type SoapBiometricServiceInternals = typeof SoapBiometricService & {
    storeRawLogs(logs: RawLog[], device: BiometricDevice): Promise<void>;
    updateAttendanceSummary(
        logs: RawLog[],
        device: BiometricDevice,
        report: ProcessingReportItem[]
    ): Promise<number>;
};

async function ingestFromFile() {
    try {
        console.log('🚀 Starting manual ingestion from attendance_schema.txt...');
        
        // 1. Read the file
        // The file is at the root of the project, so go up from custom-backend/src
        const filePath = path.join(process.cwd(), '..', 'attendance_schema.txt');
        if (!fs.existsSync(filePath)) {
            console.error('File not found:', filePath);
            return;
        }

        const xmlContent = fs.readFileSync(filePath, 'utf16le');
        
        // 2. Extract content between <strDataList> tags
        const match = xmlContent.match(/<strDataList>([\s\S]*?)<\/strDataList>/);
        if (!match || !match[1]) {
            console.error('Could not find <strDataList> in file');
            return;
        }

        const dataStr = match[1].trim();
        
        // 3. Use Service to parse
        const logs = SoapBiometricService.parseLogDataString(dataStr);
        console.log(`📊 Parsed ${logs.length} logs from file.`);

        if (logs.length === 0) return;

        // 4. Get a dummy or first device to associate with
        const { data: devices } = await supabase.from('biometric_devices').select('*').limit(1);
        const device = devices?.[0] as BiometricDevice | undefined;

        if (!device) {
            console.error('No biometric device found in DB to associate with.');
            return;
        }

        // 5. Ingest
        console.log(`💾 Storing raw logs...`);
        const biometricService = SoapBiometricService as SoapBiometricServiceInternals;
        await biometricService.storeRawLogs(logs, device);
        
        console.log(`🔄 Processing attendance summaries...`);
        const report: ProcessingReportItem[] = [];
        const count = await biometricService.updateAttendanceSummary(logs, device, report);
        
        console.log(`✅ Success! Processed ${count} daily records.`);
        console.log('--- Summary ---');
        const skips = report.filter(r => r.action === 'skip').length;
        const errors = report.filter(r => r.action === 'error').length;
        console.log(`Inserted/Updated: ${count}`);
        console.log(`Skipped: ${skips}`);
        console.log(`Errors: ${errors}`);

    } catch (error) {
        console.error('Ingestion failed:', error);
    } finally {
        process.exit();
    }
}

ingestFromFile();
