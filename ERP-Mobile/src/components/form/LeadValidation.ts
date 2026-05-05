import { validators } from './validators';

export type LeadFormData = {
    salutation: string;
    firstName: string;
    lastName: string;
    email: string | null;
    phone: string;
    alternatePhone: string | null;
    whatsappNumber: string | null;
    street: string;
    city: string;
    state: string;
    postalCode: string | null;
    country: string;
    leadSource: string;
    priority: string | null;
    dob: string | null;
    title: string;
};

export const validateLeadForm = (data: LeadFormData) => {
    const errors: Partial<Record<keyof LeadFormData, string>> = {};

    // Required Fields
    if (validators.required(data.firstName).error) {
        errors.firstName = 'First name is required';
    } else if (validators.name(data.firstName).error) {
        errors.firstName = validators.name(data.firstName).error;
    }

    if (validators.required(data.phone).error) {
        errors.phone = 'Mobile number is required';
    } else if (validators.phone(data.phone).error) {
        errors.phone = validators.phone(data.phone).error;
    }

    if (validators.required(data.leadSource).error) {
        errors.leadSource = 'Lead source is required';
    }

    // Optional Fields with Validation
    if (data.email && validators.email(data.email).error) {
        errors.email = validators.email(data.email).error;
    }

    if (data.alternatePhone && validators.phone(data.alternatePhone).error) {
        errors.alternatePhone = validators.phone(data.alternatePhone).error;
    }

    if (data.whatsappNumber && validators.whatsapp(data.whatsappNumber).error) {
        errors.whatsappNumber = validators.whatsapp(data.whatsappNumber).error;
    }

    if (data.postalCode && validators.pincode(data.postalCode).error) {
        errors.postalCode = validators.pincode(data.postalCode).error;
    }
    if (data.dob && validators.date(data.dob).error) {
        errors.dob = validators.date(data.dob).error;
    }
    if (data.title && validators.name(data.title).error) {
        errors.title = validators.name(data.title).error;
    }

    return errors;
};
