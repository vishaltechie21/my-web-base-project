import { OrganizationLeadStatusService } from '../../services/organizationLeadStatusService'

// Formatting and status helper utilities shared across lead profile components.

export const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    })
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

