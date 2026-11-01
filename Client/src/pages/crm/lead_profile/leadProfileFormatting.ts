import { OrganizationLeadStatusService } from '../../../services/organizationLeadStatusService'

// Formatting and status helper utilities shared across lead profile components.

export const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${day}/${month}/${year} ${hours}:${minutes}`;
}

export const getStatusColor = (status: string | null) => {
    return OrganizationLeadStatusService.getStatusColor(status)
}

export const getStatusIcon = (status: string | null) => {
    return OrganizationLeadStatusService.getStatusIcon(status)
}

export const countCharacters = (text: string | null | undefined): number => {
    if (!text) return 0
    return text.length
}

