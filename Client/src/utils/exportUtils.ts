import * as XLSX from 'xlsx';

export interface ExportField {
    label: string;
    key: string;
}

export const LEAD_EXPORT_FIELDS: ExportField[] = [
    { label: 'ID', key: 'id' },
    { label: 'Full Name', key: 'full_name' },
    { label: 'First Name', key: 'first_name' },
    { label: 'Last Name', key: 'last_name' },
    { label: 'Email', key: 'email' },
    { label: 'Phone', key: 'phone' },
    { label: 'Mobile', key: 'mobile' },
    { label: 'Company', key: 'company' },
    { label: 'Job Title', key: 'title' },
    { label: 'Industry', key: 'industry' },
    { label: 'Website', key: 'website' },
    { label: 'City', key: 'city' },
    { label: 'State', key: 'state' },
    { label: 'Country', key: 'country' },
    { label: 'Postal Code', key: 'postal_code' },
    { label: 'Status', key: 'status' },
    { label: 'Priority', key: 'priority' },
    { label: 'Lead Source', key: 'lead_source' },
    { label: 'Organization Name', key: 'organization_name' },
    { label: 'Organization Email', key: 'organization_email' },
    { label: 'Assigned To', key: 'assigned_to_name' },
    { label: 'Assigned Email', key: 'assigned_email' },
    { label: 'Created Date', key: 'created_at' },
    { label: 'Updated Date', key: 'updated_at' },
    { label: 'Last Activity', key: 'activity_time' },
    { label: 'Ad Platform', key: 'ad_platform' },
    { label: 'Campaign ID', key: 'ad_campaign_id' },
    { label: 'Ad Network', key: 'ad_network' },
    { label: 'Device', key: 'ad_device' },
    { label: 'Project Interested', key: 'project_interested' },
    { label: 'Sub Source', key: 'subsource' },
    { label: 'Location', key: 'location' },
    { label: 'Area in Yards', key: 'area_in_yards' },
    { label: 'Description', key: 'description' }
];

export const DEAL_EXPORT_FIELDS: ExportField[] = [
    { label: 'Deal Name', key: 'full_name' },
    { label: 'Email', key: 'email' },
    { label: 'Phone', key: 'phone' },
    { label: 'Source', key: 'lead_source' },
    { label: 'Subsource', key: 'subsource' },
    { label: 'Deal Stage', key: 'deal_stage' },
    { label: 'Deal Value', key: 'deal_value' },
    { label: 'Company', key: 'company' },
    { label: 'Status', key: 'status' },
    { label: 'Created', key: 'created_at' },
    { label: 'Assigned To', key: 'assigned_to_name' },
    { label: 'Description', key: 'description' }
];

export const ACTIVITY_EXPORT_FIELDS: ExportField[] = [
    { label: 'Task Subject', key: 'task_subject' },
    { label: 'Task Type', key: 'task_type' },
    { label: 'Priority', key: 'task_priority' },
    { label: 'Status', key: 'task_status' },
    { label: 'Lead Name', key: 'lead_name' },
    { label: 'Creator', key: 'creator_name' },
    { label: 'Due Date', key: 'due_date' },
    { label: 'Created', key: 'created_at' },
    { label: 'Description', key: 'description' },
    { label: 'Notes', key: 'notes' }
];

export const CALL_EXPORT_FIELDS: ExportField[] = [
    { label: 'Call ID', key: 'smartflo_call_id' },
    { label: 'Call Type', key: 'call_type' },
    { label: 'Caller Number', key: 'caller_number' },
    { label: 'Called Number', key: 'called_number' },
    { label: 'Call Status', key: 'call_status' },
    { label: 'Duration', key: 'call_duration' },
    { label: 'Start Time', key: 'call_start_time' },
    { label: 'End Time', key: 'call_end_time' },
    { label: 'Outcome', key: 'call_outcome' },
    { label: 'Agent', key: 'tata_agent_name' },
    { label: 'Created', key: 'created_at' },
    { label: 'Description', key: 'description' },
    { label: 'Notes', key: 'notes' }
];

export class ExportUtils {
    static async exportData(
        data: unknown[],
        fields: ExportField[],
        selectedKeys: string[],
        format: 'csv' | 'excel' | 'json',
        filename: string
    ) {
        const selectedFields = fields.filter(f => selectedKeys.includes(f.key));
        const processedData = data.map(rawItem => {
            const item = rawItem as Record<string, unknown>;
            const row: Record<string, unknown> = {};
            selectedFields.forEach(field => {
                let value = item[field.key];

                // Handle special cases based on keys
                if (field.key === 'full_name' && !value) {
                    const firstName = (item.first_name as string) || '';
                    const lastName = (item.last_name as string) || '';
                    value = `${firstName} ${lastName}`.trim();
                } else if (field.key === 'organization_name') {
                    const org = item.organization as Record<string, unknown> | undefined;
                    value = org?.name || '';
                } else if (field.key === 'organization_email') {
                    const org = item.organization as Record<string, unknown> | undefined;
                    value = org?.email || '';
                } else if (field.key === 'assigned_to_name') {
                    const user = item.assigned_user as Record<string, unknown> | undefined;
                    value = user?.name || (item.tata_agent_name as string) || '';
                } else if (field.key === 'assigned_email') {
                    const user = item.assigned_user as Record<string, unknown> | undefined;
                    value = user?.email || '';
                } else if (field.key.includes('_at') || field.key.includes('date') || field.key.includes('time')) {
                    value = value ? this.formatToDMY(value as string) : '';
                } else if (field.key === 'call_duration') {
                    value = this.formatDuration(value as number | null);
                } else if (field.key === 'task_subject') {
                    const taskMeta = item.task_metadata as Record<string, unknown> | undefined;
                    value = taskMeta?.task_subject || '';
                } else if (field.key === 'task_type') {
                    const taskMeta = item.task_metadata as Record<string, unknown> | undefined;
                    value = taskMeta?.task_type || '';
                } else if (field.key === 'task_priority') {
                    const taskMeta = item.task_metadata as Record<string, unknown> | undefined;
                    value = taskMeta?.task_priority || '';
                } else if (field.key === 'task_status') {
                    const taskMeta = item.task_metadata as Record<string, unknown> | undefined;
                    value = taskMeta?.task_status || '';
                } else if (field.key === 'due_date') {
                    const taskMeta = item.task_metadata as Record<string, unknown> | undefined;
                    value = taskMeta?.due_date ? this.formatToDMY(taskMeta.due_date as string) : '';
                } else if (field.key === 'caller_number') {
                    const callType = item.call_type as string;
                    const users = item.users as Record<string, string> | undefined;
                    const leads = item.leads as Record<string, string> | undefined;
                    if (callType === 'outbound') {
                        value = users?.phone || item.tata_agent_name || 'Agent';
                    } else {
                        value = leads?.phone || item.caller_number || '';
                    }
                } else if (field.key === 'called_number') {
                    const callType = item.call_type as string;
                    const users = item.users as Record<string, string> | undefined;
                    const leads = item.leads as Record<string, string> | undefined;
                    if (callType === 'outbound') {
                        value = leads?.phone || item.caller_number || '';
                    } else {
                        value = users?.phone || item.tata_agent_name || 'Agent';
                    }
                }

                row[field.label] = value;
            });
            return row;
        });

        if (format === 'csv') {
            this.exportToCSV(processedData, filename);
        } else if (format === 'json') {
            this.exportToJSON(processedData, filename);
        } else if (format === 'excel') {
            this.exportToExcel(processedData, filename);
        }
    }

    private static formatToDMY(dateStr: string | null | undefined): string {
        if (!dateStr) return '';
        const date = new Date(dateStr);
        if (isNaN(date.getTime())) return String(dateStr);
        const d = String(date.getDate()).padStart(2, '0');
        const m = String(date.getMonth() + 1).padStart(2, '0');
        const y = date.getFullYear();
        const time = date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
        return `${d}/${m}/${y} ${time}`;
    }

    private static formatDuration(seconds: number | null): string {
        if (seconds === null || seconds === undefined || seconds === 0) return '0s';
        const minutes = Math.floor(seconds / 60);
        const remainingSeconds = seconds % 60;
        return minutes > 0 ? `${minutes}m ${remainingSeconds}s` : `${remainingSeconds}s`;
    }

    private static exportToCSV(data: Record<string, unknown>[], filename: string) {
        if (data.length === 0) return;
        const headers = Object.keys(data[0]);
        const csvContent = [
            headers.join(','),
            ...data.map(row =>
                headers.map(header => {
                    const value = row[header] ?? '';
                    const escapedValue = String(value).replace(/"/g, '""');
                    return `"${escapedValue}"`;
                }).join(',')
            )
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${filename}.csv`;
        link.click();
        window.URL.revokeObjectURL(url);
    }

    private static exportToJSON(data: Record<string, unknown>[], filename: string) {
        const jsonContent = JSON.stringify(data, null, 2);
        const blob = new Blob([jsonContent], { type: 'application/json' });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${filename}.json`;
        link.click();
        window.URL.revokeObjectURL(url);
    }

    private static exportToExcel(data: Record<string, unknown>[], filename: string) {
        const workbook = XLSX.utils.book_new();
        const worksheet = XLSX.utils.json_to_sheet(data);
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Data');
        const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
        const blob = new Blob([excelBuffer], {
            type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        });
        const url = window.URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${filename}.xlsx`;
        link.click();
        window.URL.revokeObjectURL(url);
    }
}
