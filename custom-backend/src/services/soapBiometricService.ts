import axios from 'axios';
import { parseStringPromise } from 'xml2js';
import { supabase } from '../config/database.js';
import cron from 'node-cron';

export interface BiometricDevice {
    id: string;
    device_name: string;
    device_id: string; // This is the Serial Number
    device_type: string;
    api_endpoint?: string; // Corresponds to 'api_endpoint' column
    api_key?: string; // Contains JSON credentials { username, password }
    location?: string;
    sync_frequency: 'realtime' | 'hourly' | 'daily';
    is_active: boolean;
    last_sync_at: string | null;
}

interface RawLog {
    employee_id: string;
    punch_datetime: Date;
    punch_time_str: string; // The raw string date from response
}

interface ProcessingReportItem {
    employee_id: string;
    date: string;
    user_found: boolean;
    user_id?: string;
    action: 'insert' | 'update' | 'skip' | 'error';
    reason: string;
}

// Helper to normalize employee ID
const normalizeId = (id: string) => id.trim().toUpperCase();



export class SoapBiometricService {
    private static isRunning = false;
    private static readonly DEFAULT_SOAP_ACTION = 'http://tempuri.org/GetTransactionsLog';

    public static startScheduler() {
        console.log('Initializing Biometric Sync Scheduler...');
        
        // 1. Scheduled Sync: 9:30 AM IST (Daily)
        cron.schedule('30 9 * * *', () => {
            console.log('⏰ [Cron] Running scheduled 9:30 AM Biometric Sync...');
            this.runSync().catch(error => console.error('Error in 9:30 AM sync:', error));
        }, {
            scheduled: true,
            timezone: "Asia/Kolkata"
        });

        // 2. Scheduled Sync: 7:00 PM IST (Daily)
        cron.schedule('0 19 * * *', () => {
            console.log('⏰ [Cron] Running scheduled 7:00 PM Biometric Sync...');
            this.runSync().catch(error => console.error('Error in 7:00 PM sync:', error));
        }, {
            scheduled: true,
            timezone: "Asia/Kolkata"
        });

        // 3. Keep-alive Sync: Every 2 hours (Backup)
        cron.schedule('0 */2 * * *', () => {
             console.log('⏰ [Cron] Running periodic (2-hour) Biometric Sync Check...');
             this.runSync().catch(error => console.error('Error in periodic sync:', error));
        }, {
            scheduled: true,
            timezone: "Asia/Kolkata"
        });

        // Initial sync on startup to ensure data is fresh
        console.log('Starting initial biometric sync on bootstrap...');
        this.runSync().catch(error => console.error('Initial sync failed:', error));
    }

    public static async runSync() {
        if (this.isRunning) {
            console.log('Biometric sync already running, skipping...');
            return;
        }

        this.isRunning = true;

        try {
            // 1. Fetch active devices
            const { data: devices, error } = await supabase
                .from('biometric_devices')
                .select('*')
                .eq('is_active', true);

            if (error) {
                console.error('Error fetching biometric devices:', error);
                return;
            }

            if (!devices || devices.length === 0) {
                return;
            }

            // 2. Process each device
            for (const device of devices) {
                // Cast to BiometricDevice to ensure type safety with new interface
                await this.processDevice(device as unknown as BiometricDevice);
            }

        } catch (error) {
            console.error('Biometric Sync Batch Failed:', error);
        } finally {
            this.isRunning = false;
        }
    }

    public static async testConnection(device: BiometricDevice): Promise<{ success: boolean; message: string }> {
        try {
            // Ensure URL is valid
            let apiUrl = device.api_endpoint || '';
            if (apiUrl && !apiUrl.startsWith('http://') && !apiUrl.startsWith('https://')) {
                apiUrl = `http://${apiUrl}`;
            }

            if (!apiUrl) {
                return { success: false, message: 'Device API URL is missing' };
            }

            // Try a simple GET first to check reachability (many SOAP endpoints return a wsdl or info on GET)
            // If that fails, we try the SOAP request
            try {
                await axios.get(apiUrl, { timeout: 5000 });
                return { success: true, message: 'Device reachable' };
            } catch {
                // GET failed, try POST with minimal payload (SOAP)
                console.log('GET probe failed, trying SOAP probe...');
            }

            // Try fetching logs for a very short interval (1 minute) to test auth/soap
            const now = new Date();
            const fromStr = this.formatDateForSoap(now);
            const toStr = this.formatDateForSoap(now);

            await this.fetchSoapLogs(device, fromStr, toStr);

            return { success: true, message: 'Connection and authentication successful' };

        } catch (error) {
            console.error(`Test connection failed for device ${device.device_name}:`, error);
            return {
                success: false,
                message: error instanceof Error ? error.message : 'Connection failed'
            };
        }
    }

    public static async forceSyncDevice(deviceId: string, fromDate: Date, toDate: Date): Promise<{ success: boolean; message: string; records: number; logs?: RawLog[]; requestXml?: string; responseXml?: string; processingReport?: ProcessingReportItem[] }> {
        try {
            const { data: device, error } = await supabase
                .from('biometric_devices')
                .select('*')
                .eq('id', deviceId)
                .single();

            if (error || !device) {
                throw new Error('Device not found');
            }

            console.log(`Force syncing device: ${device.device_name} (${device.device_id}) from ${fromDate.toISOString()} to ${toDate.toISOString()}`);

            // 1. CLEANUP PREVIOUS SYNCED DATA FOR THIS RANGE
            // This prevents old, incorrectly offset logs from mixing with the new correct ones.
            console.log(`Cleaning up old biometric logs for ${device.device_name} in range ${fromDate.toISOString()} to ${toDate.toISOString()}`);
            
            // Delete raw logs
            await supabase
                .from('attendance_logs')
                .delete()
                .eq('device_serial', device.device_id)
                .gte('timestamp', fromDate.toISOString())
                .lte('timestamp', toDate.toISOString());

            // Format dates for SOAP request
            const fromStr = this.formatDateForSoap(fromDate);
            const toStr = this.formatDateForSoap(toDate);

            // 2. Fetch fresh logs
            const { logs: rawLogs, requestXml, responseXml } = await this.fetchSoapLogs(device as unknown as BiometricDevice, fromStr, toStr);

            const processingReport: ProcessingReportItem[] = [];
            let processedCount = 0;

            if (rawLogs.length > 0) {
                // 3. Store raw logs in DB
                await this.storeRawLogs(rawLogs, device as unknown as BiometricDevice);

                // 4. Delete existing attendance records for the biometric source in this range to force re-calculation
                // Only for the users found in rawLogs to be safe
                const uniqueDates = [...new Set(rawLogs.map(l => {
                   return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(l.punch_datetime);
                }))];
                const uniqueEmpIds = [...new Set(rawLogs.map(l => normalizeId(l.employee_id)))];
                
                // Get CRM user IDs for these employees
                const { data: users } = await supabase.from('users').select('id, employee_id').in('employee_id', uniqueEmpIds);
                if (users && users.length > 0) {
                    const userIds = users.map(u => u.id);
                    await supabase
                        .from('attendance')
                        .delete()
                        .in('user_id', userIds)
                        .in('date', uniqueDates)
                        .eq('attendance_source', 'biometric');
                }

                // 5. Process attendance summaries (Daily records)
                processedCount = await this.updateAttendanceSummary(rawLogs, device as unknown as BiometricDevice, processingReport);
            }

            // Update Sync State
            await supabase
                .from('biometric_devices')
                .update({ last_sync_at: toDate.toISOString() })
                .eq('id', device.id);

            // Log Success
            await this.logSyncResult(device.id, 'success', processedCount, 'Manual Range Sync');

            return {
                success: true,
                message: 'Sync completed',
                records: processedCount,
                logs: rawLogs,
                requestXml,
                responseXml,
                processingReport
            };

        } catch (error) {
            console.error(`Error processing device ${deviceId}:`, error);
            await this.logSyncResult(deviceId, 'failed', 0, error instanceof Error ? error.message : 'Unknown error');
            return { success: false, message: error instanceof Error ? error.message : 'Unknown error', records: 0, logs: [] };
        }
    }

    private static async processDevice(device: BiometricDevice) {
        try {
            // Check if sync is needed based on frequency
            if (!this.shouldSync(device)) {
                return;
            }

            console.log(`Syncing device: ${device.device_name} (${device.device_id})`);

            // Determine time range
            // If never synced, default to start of today (00:00) as per requirements
            let fromDate: Date;
            if (device.last_sync_at) {
                fromDate = new Date(device.last_sync_at);
            } else {
                fromDate = new Date();
                fromDate.setHours(0, 0, 0, 0);
            }

            const toDate = new Date();

            // Format dates
            const fromStr = this.formatDateForSoap(fromDate);
            const toStr = this.formatDateForSoap(toDate);

            // Fetch logs with retries
            const { logs: rawLogs } = await this.fetchSoapLogs(device, fromStr, toStr);

            if (rawLogs.length > 0) {
                // 1. Store raw logs
                await this.storeRawLogs(rawLogs, device);

                // 2. Update summaries
                const count = await this.updateAttendanceSummary(rawLogs, device);
                // Log Success
                await this.logSyncResult(device.id, 'success', count);
            } else {
                console.log(`No new logs for device ${device.device_name}`);
                // Log Success (0 records)
                await this.logSyncResult(device.id, 'success', 0);
            }

            // Update Sync State
            await supabase
                .from('biometric_devices')
                .update({ last_sync_at: toDate.toISOString() })
                .eq('id', device.id);

        } catch (error) {
            console.error(`Error processing device ${device.device_name}:`, error);
            await this.logSyncResult(device.id, 'failed', 0, error instanceof Error ? error.message : 'Unknown error');
        }
    }

    private static shouldSync(device: BiometricDevice): boolean {
        if (!device.last_sync_at) return true;

        const lastSync = new Date(device.last_sync_at).getTime();
        const now = Date.now();
        const diffMinutes = (now - lastSync) / (1000 * 60);

        switch (device.sync_frequency) {
            case 'realtime':
                return diffMinutes >= 5; // Treat realtime as 5 minutes
            case 'hourly':
                return diffMinutes >= 60;
            case 'daily':
                return diffMinutes >= 1440; // 24 hours
            default:
                return diffMinutes >= 5;
        }
    }

    private static async fetchSoapLogs(device: BiometricDevice, from: string, to: string): Promise<{ logs: RawLog[], requestXml: string, responseXml: string }> {
        // Ensure URL is valid
        let apiUrl = device.api_endpoint || '';
        if (apiUrl && !apiUrl.startsWith('http://') && !apiUrl.startsWith('https://')) {
            apiUrl = `http://${apiUrl}`;
        }

        if (!apiUrl) {
            throw new Error('Device API URL is missing');
        }

        // 1. Extract credentials from api_key (stored as JSON string)
        let username = '';
        let password = '';
        
        if (device.api_key) {
            try {
                // Check if it's JSON
                if (device.api_key.trim().startsWith('{')) {
                    const creds = JSON.parse(device.api_key);
                    username = creds.username || '';
                    password = creds.password || '';
                }
            } catch (e) {
                console.warn('Failed to parse api_key JSON:', e);
            }
        }

        // 2. Fail-safe credentials fallback (as requested by USER)
        if (!username || !password) {
            console.log(`[SOAP] Using fail-safe credentials for device: ${device.device_name}`);
            username = 'admin';
            password = 'Admin@123';
        }

        const soapBody = `<?xml version="1.0" encoding="utf-8"?>
<soap12:Envelope
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xmlns:xsd="http://www.w3.org/2001/XMLSchema"
  xmlns:soap12="http://www.w3.org/2003/05/soap-envelope">
  <soap12:Body>
    <GetTransactionsLog xmlns="http://tempuri.org/">
      <FromDateTime>${from}</FromDateTime>
      <ToDateTime>${to}</ToDateTime>
      <SerialNumber>${device.device_id}</SerialNumber>
      <UserName>${username}</UserName>
      <UserPassword>${password}</UserPassword>
      <strDataList></strDataList>
    </GetTransactionsLog>
  </soap12:Body>
</soap12:Envelope>`;

        let lastError: unknown;
        for (let attempt = 1; attempt <= 3; attempt++) {
            try {
                console.log(`Fetching ${apiUrl} [${from} to ${to}] (Attempt ${attempt}/3)`);
                const response = await axios.post(apiUrl, soapBody, {
                    headers: {
                        'Content-Type': 'application/soap+xml; charset=utf-8; action="http://tempuri.org/GetTransactionsLog"'
                    },
                    timeout: 45000 // 45s timeout
                });

                const logs = await this.parseSoapResponse(response.data);
                return { logs, requestXml: soapBody, responseXml: response.data };
            } catch (error) {
                lastError = error;
                console.warn(`Attempt ${attempt} failed: ${error instanceof Error ? error.message : String(error)}`);
                if (attempt < 3) {
                    await new Promise(resolve => setTimeout(resolve, 2000)); // Wait 2s before retry
                }
            }
        }
        throw new Error(`SOAP API Failed after 3 attempts: ${lastError instanceof Error ? lastError.message : String(lastError)}`);
    }

    private static formatDateForSoap(date: Date): string {
        // Format: YYYY-MM-DD HH:mm:ss in IST (Asia/Kolkata)
        // Since the biometric device is in India, it expects local time range
        const formatter = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        });

        const parts = formatter.formatToParts(date);
        const getPart = (type: string) => parts.find(p => p.type === type)?.value || '';
        
        return `${getPart('year')}-${getPart('month')}-${getPart('day')} ${getPart('hour')}:${getPart('minute')}:${getPart('second')}`;
    }

    /**
     * Helper to parse the internal 'strDataList' string into a structured JSON array.
     * Splits by newlines and tabs.
     */
    public static parseLogDataString(dataStr: string): RawLog[] {
        if (!dataStr || typeof dataStr !== 'string') return [];

        const logs: RawLog[] = [];
        const lines = dataStr.split(/\r?\n/);
        const invalidIds = ['NULL', 'EMPTY', '0', 'UNDEFINED'];

        for (const line of lines) {
            if (!line.trim()) continue;
            // Format: EmployeeCode<TAB>PunchDateTime
            const lineParts = line.split(/\t+/);
            if (lineParts.length >= 2) {
                const employeeCode = (lineParts[0] || '').trim();
                const timeStr = (lineParts[1] || '').trim(); // e.g., 2026-01-02 09:30:10

                // Normalize Code
                const normalizedCode = normalizeId(employeeCode);

                // Validate date - Biometric device returns IST local time.
                // We append +05:30 so JavaScript parses it as local Indian time regardless of server timezone.
                const dateTest = new Date(`${timeStr.replace(' ', 'T')}+05:30`);
                if (!isNaN(dateTest.getTime()) && normalizedCode && !invalidIds.includes(normalizedCode)) {
                    logs.push({
                        employee_id: normalizedCode,
                        punch_datetime: dateTest,
                        punch_time_str: timeStr
                    });
                }
            }
        }
        return logs;
    }

    private static recursiveFind(obj: Record<string, unknown> | unknown, targetKey: string): unknown {
        if (!obj || typeof obj !== 'object') return undefined;
        const objRecord = obj as Record<string, unknown>;
        // Check immediate keys
        if (targetKey in objRecord) return objRecord[targetKey];
        // Check immediate keys case-insensitive (optional but helpful)
        const foundKey = Object.keys(objRecord).find(k => k.toLowerCase() === targetKey.toLowerCase());
        if (foundKey) return objRecord[foundKey];

        // Recurse
        for (const key in objRecord) {
            if (Object.prototype.hasOwnProperty.call(objRecord, key)) {
                const result = this.recursiveFind(objRecord[key] as Record<string, unknown>, targetKey);
                if (result) return result;
            }
        }
        return undefined;
    }

    private static async parseSoapResponse(xml: string): Promise<RawLog[]> {
        try {
            const result = await parseStringPromise(xml, { explicitArray: false });

            // Try to find the data string flexibly
            // Priority 1: strDataList (often typically nested)
            // Priority 2: GetTransactionsLogResult (sometimes direct string or object)

            let dataStr = this.recursiveFind(result, 'strDataList');

            if (!dataStr) {
                dataStr = this.recursiveFind(result, 'GetTransactionsLogResult');
            }

            // If dataStr is an object (sometimes result wraps text), try to convert or find string
            if (typeof dataStr === 'object' && dataStr !== null) {
                // If it has text content (xml2js often puts text in _)
                const dataObj = dataStr as Record<string, unknown>;
                if (dataObj['_']) dataStr = String(dataObj['_']);
                else JSON.stringify(dataStr); // Fallback to stringify if it's weird
            }

            // Ensure it's a string
            if (typeof dataStr !== 'string') {
                dataStr = String(dataStr || '');
            }

            const logs = this.parseLogDataString(dataStr as string);

            if (logs.length > 0) {
                console.log(`[Parser] Successfully converted strDataList to JSON Array. Count: ${logs.length}`);
                console.log(`[Parser] Sample:`, JSON.stringify(logs[0]));
            } else {
                console.warn('[Parser] strDataList was parsed but resulted in 0 logs.');
                // Debug: Log the structure if we failed to find valid logs
                console.log('[Parser Debug] Parsed XML Structure:', JSON.stringify(result, null, 2));
            }
            return logs;
        } catch (e) {
            console.error('Error parsing XML:', e);
            throw new Error('Failed to parse SOAP response');
        }
    }

    public static async storeRawLogs(logs: RawLog[], device: BiometricDevice) {
        if (logs.length === 0) return;

        try {
            const payloads = logs.map(log => ({
                employee_id: log.employee_id,
                timestamp: log.punch_datetime.toISOString(),
                device_serial: device.device_id,
                punch_type: 'IN', // ZK SOAP doesn't always provide type accurately, defaulting to IN
                created_at: new Date().toISOString()
            }));

            // Use upsert to avoid duplicates based on unique constraint (employee_id, timestamp)
            const { error } = await supabase
                .from('attendance_logs')
                .upsert(payloads, { 
                    onConflict: 'employee_id,timestamp'
                });

            if (error) {
                console.error('Error storing raw attendance logs:', error.message);
            } else {
                console.log(`Successfully archived ${logs.length} raw logs for ${device.device_name}`);
            }
        } catch (error) {
            console.error('Failed to store raw logs:', error);
        }
    }

    public static async updateAttendanceSummary(logs: RawLog[], device: BiometricDevice, report?: ProcessingReportItem[]): Promise<number> {
        let successfulUpdates = 0;

        // 1. Group by Employee + Date (Correctly determined in IST)
        const grouped = new Map<string, Date[]>();
        const istDateFormatter = new Intl.DateTimeFormat('en-CA', { // en-CA gives YYYY-MM-DD
            timeZone: 'Asia/Kolkata',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        });

        for (const log of logs) {
            const dateStr = istDateFormatter.format(log.punch_datetime);
            const key = `${normalizeId(log.employee_id)}|${dateStr}`;
            if (!grouped.has(key)) grouped.set(key, []);
            grouped.get(key)?.push(log.punch_datetime);
        }

        // 2. Process each group
        for (const [key, punches] of grouped.entries()) {
            const parts = key.split('|');
            const empId = parts[0];
            const dateStr = parts[1];
            
            if (!empId || !dateStr || punches.length === 0) continue;

            // Sort punches chronologically
            punches.sort((a, b) => a.getTime() - b.getTime());
            
            if (punches.length === 0) continue;
            const earliestPunch = punches[0];
            if (!earliestPunch) continue;

            // Find User ID (Strict Match on employee_id)
            const normalizedEmpId = normalizeId(empId);
            console.log(`Searching for user with employee_id: '${normalizedEmpId}'`);

            let userData: { id: string; employee_id: string; shift_id: string | null } | null = null;

            // 1. Initial Strict Search (Check both employee_id and biometric_id)
            const { data: directMatches } = await supabase
                .from('users')
                .select('id, employee_id, biometric_id, shift_id')
                .or(`employee_id.ilike.${normalizedEmpId},biometric_id.ilike.${normalizedEmpId}`)
                .limit(1);

            if (directMatches && directMatches.length > 0) {
                userData = directMatches[0] as { id: string; employee_id: string; shift_id: string | null };
            } else {
                // 2. Intelligent Fallback (e.g. XML "25" -> DB "MG25")
                if (/^\d+$/.test(normalizedEmpId)) {
                    console.log(`Direct match failed for numeric ID '${normalizedEmpId}'. Trying 'MG' prefixes...`);
                    const variants = [`MG${normalizedEmpId}`];
                    if (normalizedEmpId.length < 2) {
                        variants.push(`MG${normalizedEmpId.padStart(2, '0')}`);
                    }

                    const { data: fallbackMatches } = await supabase
                        .from('users')
                        .select('id, employee_id, biometric_id, shift_id')
                        .in('employee_id', variants)
                        .limit(1);

                    if (fallbackMatches && fallbackMatches.length > 0) {
                        const match = fallbackMatches[0] as { id: string; employee_id: string; shift_id: string | null };
                        console.log(`Fallback successful: '${normalizedEmpId}' -> '${match.employee_id}'`);
                        userData = match;
                    }
                }
            }

            if (!userData) {
                console.log(`User NOT found for employee_id: '${normalizedEmpId}' (including fallbacks) - Skipping.`);
                if (report) {
                    report.push({
                        employee_id: normalizedEmpId,
                        date: dateStr,
                        user_found: false,
                        action: 'skip',
                        reason: 'Employee ID not found in CRM'
                    });
                }
                continue;
            }

            const userId = userData.id;

            // --- Shift-aware check-in / check-out logic ---
            let shiftInfo: { start_time: string; end_time: string; grace_minutes: number } | null = null;
            if (userData.shift_id) {
                const { data: shiftData } = await supabase
                    .from('working_shifts')
                    .select('start_time, end_time, grace_minutes')
                    .eq('id', userData.shift_id)
                    .single();

                if (shiftData) {
                    shiftInfo = shiftData as { start_time: string; end_time: string; grace_minutes: number };
                }
            }

            let shiftMidpoint: Date | null = null;
            if (shiftInfo) {
                const startParts = shiftInfo.start_time.split(':');
                const endParts = shiftInfo.end_time.split(':');
                const shiftStartH = parseInt(startParts[0] || '0', 10);
                const shiftStartM = parseInt(startParts[1] || '0', 10);
                const shiftEndH = parseInt(endParts[0] || '0', 10);
                const shiftEndM = parseInt(endParts[1] || '0', 10);

                const shiftStartDate = new Date(earliestPunch);
                shiftStartDate.setHours(shiftStartH, shiftStartM, 0, 0);

                const shiftEndDate = new Date(earliestPunch);
                shiftEndDate.setHours(shiftEndH, shiftEndM, 0, 0);

                if (shiftEndDate <= shiftStartDate) {
                    shiftEndDate.setDate(shiftEndDate.getDate() + 1);
                }

                const midMs = (shiftStartDate.getTime() + shiftEndDate.getTime()) / 2;
                shiftMidpoint = new Date(midMs);
            }

            // Check existing attendance record for this user+date
            const { data: existing } = await supabase
                .from('attendance')
                .select('id, attendance_source, check_in_time, check_out_time')
                .eq('user_id', userId)
                .eq('date', dateStr)
                .single();

            if (existing && existing.attendance_source !== 'biometric' && existing.attendance_source !== null) {
                if (report) {
                    report.push({
                        employee_id: empId,
                        date: dateStr,
                        user_found: true,
                        user_id: userId,
                        action: 'skip',
                        reason: `Existing record source is ${existing.attendance_source}`
                    });
                }
                continue;
            }

            const isAfterMidpoint = shiftMidpoint ? earliestPunch.getTime() > shiftMidpoint.getTime() : false;
            const hasExistingCheckIn = (existing?.check_in_time && existing?.attendance_source !== 'biometric') ? true : false;

            let finalCheckIn: Date | null = null;
            let finalCheckOut: Date | null = null;
            let attendanceRemarks = 'Biometric check-in';

            if (isAfterMidpoint && !hasExistingCheckIn) {
                finalCheckIn = null;
                finalCheckOut = punches[punches.length - 1] ?? earliestPunch;
                attendanceRemarks = 'Biometric check-out only (no check-in)';
            } else {
                finalCheckIn = earliestPunch;
                const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;
                const validCheckOuts = punches.filter(p => p.getTime() >= (earliestPunch.getTime() + FOUR_HOURS_MS));
                finalCheckOut = validCheckOuts.length > 0 ? validCheckOuts[validCheckOuts.length - 1] ?? null : null;

                if (shiftInfo) {
                    const startParts = shiftInfo.start_time.split(':');
                    const shiftH = parseInt(startParts[0] || '0', 10);
                    const shiftM = parseInt(startParts[1] || '0', 10);

                    const shiftStart = new Date(finalCheckIn);
                    shiftStart.setHours(shiftH, shiftM, 0, 0);

                    const graceEnd = new Date(shiftStart.getTime() + shiftInfo.grace_minutes * 60 * 1000);

                    if (finalCheckIn < shiftStart) {
                        attendanceRemarks = 'Arrived Early';
                    } else if (finalCheckIn <= graceEnd) {
                        attendanceRemarks = 'Arrived On Time';
                    } else {
                        attendanceRemarks = 'Arrived Late';
                    }
                } else {
                    const checkInHours = finalCheckIn.getHours();
                    const checkInMinutes = finalCheckIn.getMinutes();
                    const isEarly = checkInHours < 9 || (checkInHours === 9 && checkInMinutes < 40);
                    attendanceRemarks = isEarly ? 'Arrived Early' : 'Arrived Late';
                }
            }

            let workHours = 0;
            if (finalCheckIn && finalCheckOut) {
                const diffMs = finalCheckOut.getTime() - finalCheckIn.getTime();
                workHours = parseFloat((diffMs / (1000 * 60 * 60)).toFixed(2));
            }

            let action: 'insert' | 'update' | 'error' | 'skip' = 'insert';
            let errorMsg = null;

            if (existing) {
                // When updating...
                if (hasExistingCheckIn && !existing.check_out_time && finalCheckOut) {
                    const existingCheckInTime = new Date(existing.check_in_time as string);
                    const mergedWorkHours = parseFloat(((finalCheckOut.getTime() - existingCheckInTime.getTime()) / (1000 * 60 * 60)).toFixed(2));
                    const res = await supabase.from('attendance').update({
                        check_out_time: finalCheckOut.toISOString(),
                        total_work_hours: mergedWorkHours,
                        remarks: existing.check_in_time ? attendanceRemarks : 'Biometric check-out only (no check-in)'
                    }).eq('id', existing.id);
                    if (res.error) errorMsg = res.error.message;
                } else {
                    const res = await supabase.from('attendance').update({
                        check_in_time: finalCheckIn ? finalCheckIn.toISOString() : null,
                        check_out_time: finalCheckOut ? finalCheckOut.toISOString() : null,
                        attendance_source: 'biometric',
                        status: 'present',
                        total_work_hours: workHours,
                        biometric_device_id: device.id,
                        remarks: attendanceRemarks
                    }).eq('id', existing.id);
                    if (res.error) errorMsg = res.error.message;
                }
                action = errorMsg ? 'error' : 'update';
            } else {
                const payload = {
                    user_id: userId,
                    date: dateStr,
                    check_in_time: finalCheckIn ? finalCheckIn.toISOString() : null,
                    check_out_time: finalCheckOut ? finalCheckOut.toISOString() : null,
                    attendance_source: 'biometric',
                    status: 'present',
                    total_work_hours: workHours,
                    biometric_device_id: device.id,
                    remarks: attendanceRemarks
                };
                const res = await supabase.from('attendance').insert(payload);
                if (res.error) errorMsg = res.error.message;
                action = errorMsg ? 'error' : 'insert';
            }

            if (!errorMsg) successfulUpdates++;

            if (report) {
                report.push({ 
                    employee_id: empId, 
                    date: dateStr, 
                    user_found: true, 
                    user_id: userId, 
                    action: action, 
                    reason: errorMsg ? errorMsg : 'Success'
                });
            }
        }

        return successfulUpdates;
    }

    private static async logSyncResult(deviceId: string, status: 'success' | 'failed' | 'partial', processed: number, errorMsg?: string) {
        await supabase.from('biometric_sync_logs').insert({
            device_id: deviceId,
            sync_type: 'attendance',
            status: status,
            records_processed: processed,
            error_message: errorMsg,
            sync_completed_at: new Date().toISOString()
        });
    }

}
