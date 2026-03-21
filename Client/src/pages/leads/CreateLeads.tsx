import React, { useMemo, useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, type NavigateOptions, type To } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { API_BASE_URL } from '../../api';
import type { Database } from '../../../supabase/types/database.types';
import { sendNewLeadNotification } from '../../utils/notifications';
import { createAutoTimelineEvent } from '../../utils/timelineUtils';
import Swal from 'sweetalert2';
import { useUnsavedChangesPrompt } from '../../hooks/useUnsavedChangesPrompt';
import { useNavigationGuard } from '../../hooks/useNavigationGuard';
import { useFormContext } from '../../hooks/useFormContext';
import { sanitizeAlphabeticInput, validateNameInput, validateInputLength, validateTitleInput, validateCompanyInput, sanitizeTitleInput, MAX_NAME_LENGTH, MAX_EMAIL_LENGTH, MAX_COMPANY_LENGTH, MAX_ADDRESS_LENGTH, MAX_GENERAL_TEXT_LENGTH, MAX_TITLE_LENGTH } from '../../utils/inputSanitizers';

type LeadFormState = {
  id: string;
  title: string;
  firstName: string;
  lastName: string;
  fullName: string;
  company: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  fax: string;
  phone: string;
  activityTime: string;
  dateOfBirth: string;
  email: string;
  priority: string;
  webPage: string;
  salutation: string;
  leadSource: string;
  status: string;
  industry: string;
  skypeId: string;
  secondaryEmail: string;
  twitter: string;
  mobile: string;
  website: string;
  description: string;
};

type FormErrors = Record<string, string>;

type LeadInsert = Database['public']['Tables']['leads']['Insert'];

// Duplicate lead types
type DuplicateLeadInfo = {
  id: string
  full_name: string | null
  phone: string | null
  email: string | null
  assigned_user: {
    name: string
    email: string | null
  } | null
} | null

// Inline Duplicate Error Component
function DuplicateLeadError({
  duplicateLead,
  duplicateType
}: {
  duplicateLead: DuplicateLeadInfo
  duplicateType: 'phone' | 'email' | 'both'
}) {
  const navigate = useNavigate()
  const [showTooltip, setShowTooltip] = useState(false)

  if (!duplicateLead) {
    return null
  }

  const handleViewLeadClick = (e: React.MouseEvent) => {
    e.preventDefault()
    navigate(`/leads/profile/${duplicateLead.id}`)
  }

  const getFieldName = () => {
    if (duplicateType === 'phone') return 'Phone'
    if (duplicateType === 'email') return 'Email'
    return 'Phone or Email'
  }

  const leadName = duplicateLead.full_name || 'Unknown Lead'
  const assignedUserName = duplicateLead.assigned_user?.name || 'Unassigned'

  return (
    <div className="mt-1">
      <p className="text-xs text-error" role="alert">
        Duplicate values are not allowed. An existing lead with the same {getFieldName()} has been found.{' '}
        <span
          className="relative inline-block cursor-pointer underline text-chart-purple hover:text-chart-purple/80 transition-colors"
          onClick={handleViewLeadClick}
          onMouseEnter={() => setShowTooltip(true)}
          onMouseLeave={() => setShowTooltip(false)}
        >
          View Lead
          {showTooltip && (
            <div className="absolute bottom-full left-0 mb-1 z-50">
              <div className="bg-neutral-800 text-white text-sm rounded-lg shadow-lg p-3 min-w-[200px] border border-neutral-700">
                <div className="absolute top-full left-4 border-4 border-transparent border-t-neutral-800"></div>
                <div className="space-y-2">
                  <div>
                    <span className="text-neutral-400 text-xs">Lead Name:</span>
                    <p className="text-white font-medium">{leadName}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-neutral-400 text-xs">Lead Owner:</span>
                    <div className="flex items-center gap-1">
                      <i className="fas fa-user text-neutral-400 text-xs"></i>
                      <p className="text-white font-medium">{assignedUserName}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </span>
      </p>
    </div>
  )
}

// Duplicate detection utility functions
function normalizePhone(phone: string | null | undefined): string | null {
  if (!phone) return null
  const normalized = phone.replace(/[^\d+]/g, '').trim()
  if (normalized.startsWith('+')) {
    return normalized
  }
  return normalized.replace(/\+/g, '') || null
}

function _normalizeEmail(email: string | null | undefined): string | null {
  if (!email) return null
  return email.toLowerCase().trim() || null
}

async function checkDuplicateLead(
  phone: string | null | undefined,
  email: string | null | undefined,
  organizationId: string | null | undefined,
  excludeLeadId?: string | null
): Promise<{
  isDuplicate: boolean
  duplicateType: 'phone' | 'email' | 'both' | 'none'
  duplicateLead: DuplicateLeadInfo
}> {
  if (!organizationId) {
    return {
      isDuplicate: false,
      duplicateType: 'none',
      duplicateLead: null
    }
  }

  const normalizedPhone = normalizePhone(phone)
  // NOTE: Email duplicate checking is disabled - only phone-based duplicates are checked

  if (!normalizedPhone) {
    return {
      isDuplicate: false,
      duplicateType: 'none',
      duplicateLead: null
    }
  }

  // Extract the last 10 digits for searching (ignoring country code for search)
  // This helps find matches even if one has +91 and the other doesn't
  const phoneDigits = normalizedPhone.replace(/\D/g, '').slice(-10);

  const authData = localStorage.getItem('supabase.auth.token');
  let token = '';
  if (authData) {
    const parsed = JSON.parse(authData);
    token = parsed.currentSession?.access_token || '';
  }

  // Use a custom backend API call or an RPC if available
  // Here we simulate it by using the fetch API if an endpoint is created
  // The correct endpoint to check duplicates
  try {
    const response = await fetch(`${API_BASE_URL}/api/leads?phone=${encodeURIComponent(normalizedPhone)}&organization_id=${organizationId}`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    
    // We expect the backend to return { data: leadsData } matching the phone 
    if (response.ok) {
      const { data: leadsData } = await response.json();
      
      if (!leadsData || leadsData.length === 0) {
        return { isDuplicate: false, duplicateType: 'none', duplicateLead: null }
      }
      
      // Look for matches
      for (const lead of leadsData) {
        if (excludeLeadId && lead.id === excludeLeadId) continue;
        
        let phoneMatch = false
        if (normalizedPhone && lead.phone) {
          const leadPhoneNormalized = normalizePhone(lead.phone)
          if (leadPhoneNormalized) {
            if (leadPhoneNormalized === normalizedPhone) {
              phoneMatch = true
            } else {
              const leadDigits = leadPhoneNormalized.replace(/\\D/g, '').slice(-10);
              const inputDigits = normalizedPhone.replace(/\\D/g, '').slice(-10);
              if (leadDigits === inputDigits && leadDigits.length === 10) {
                phoneMatch = true
              }
            }
          }
        }

        if (phoneMatch) {
          return {
            isDuplicate: true,
            duplicateType: 'phone',
            duplicateLead: {
              id: lead.id,
              full_name: lead.full_name || lead.name,
              phone: lead.phone,
              email: lead.email,
              assigned_user: lead.users ? { name: lead.users.name, email: lead.users.email } : null
            }
          }
        }
      }
    }
  } catch (error) {
    console.error('Error checking for duplicates via fetch:', error)
  }

  return {
    isDuplicate: false,
    duplicateType: 'none',
    duplicateLead: null
  }
}

const defaultState: LeadFormState = {
  id: '',
  title: '',
  firstName: '',
  lastName: '',
  fullName: '',
  company: '',
  street: '',
  city: '',
  state: '',
  postalCode: '',
  country: '',
  fax: '',
  phone: '',
  activityTime: '',
  dateOfBirth: '',
  email: '',
  priority: 'Normal',
  webPage: '',
  salutation: '',
  leadSource: 'Manual Entry',
  status: 'Not Contacted',
  industry: '',
  skypeId: '',
  secondaryEmail: '',
  twitter: '',
  mobile: '',
  website: '',
  description: '',
};

/**
 * LeadForm component for creating new leads in the CRM system.
 * Handles form validation, data submission, and error states.
 */
const LeadForm: React.FC = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState<LeadFormState>(defaultState);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formSubmitted, setFormSubmitted] = useState(false);
  const { data: me, loading: profileLoading } = useProfile();
  const { setIsFormActive, setFormType, setHasUserInteracted } = useFormContext();
  const [phoneDuplicate, setPhoneDuplicate] = useState<DuplicateLeadInfo | null>(null);
  const [emailDuplicate, setEmailDuplicate] = useState<DuplicateLeadInfo | null>(null);
  const [checkingPhoneDuplicate, setCheckingPhoneDuplicate] = useState(false);
  const [checkingEmailDuplicate, _setCheckingEmailDuplicate] = useState(false);
  const pendingNavigationRef = useRef<{ to: To | number; options?: NavigateOptions } | null>(null);
  const phoneDebounceRef = useRef<NodeJS.Timeout | null>(null);
  const maxDateOfBirth = useMemo(() => new Date().toISOString().split('T')[0], []);

  const leadSourceOptions = useMemo(
    () => [
      'Manual Entry',
    ],
    []
  );

  // Only allow default statuses (Not Contacted, Contacted) when creating new leads
  // Other statuses can be changed later from lead profile

  const industryOptions = useMemo(
    () => [
      '',
      'Apparel',
      'Banking',
      'Biotechnology',
      'Consulting',
      'Education',
      'Electronics',
      'Energy',
      'Engineering',
      'Entertainment',
      'Finance',
      'Food & Beverage',
      'Government',
      'Healthcare',
      'Hospitality',
      'Insurance',
      'Legal',
      'Manufacturing',
      'Media',
      'Not For Profit',
      'Recreation',
      'Retail',
      'Shipping',
      'Technology',
      'Telecommunications',
      'Transportation',
      'Utilities',
      'Other',
    ],
    []
  );

  const priorityOptions = useMemo(
    () => ['Normal', 'High', 'Urgent'],
    []
  );

  const releaseAndNavigate = useCallback(
    (target: To | number, options?: NavigateOptions) => {
      setIsFormActive(false);
      setHasUserInteracted(false);
      if (typeof target === 'number') {
        navigate(target);
      } else {
        navigate(target, options);
      }
    },
    [navigate, setIsFormActive, setHasUserInteracted]
  );

  const { attemptNavigation } = useNavigationGuard('Please save or cancel the lead before navigating away.');

  // Initialize form context for create form
  useEffect(() => {
    setFormType('create');
    setIsFormActive(false); // Start inactive until user interacts
    setHasUserInteracted(false);

    return () => {
      setIsFormActive(false);
      setFormType(null);
      setHasUserInteracted(false);
    };
  }, [setIsFormActive, setFormType, setHasUserInteracted]);

  // Check if user has interacted with any input field (excluding default values)
  const hasAnyInput = useMemo(() => {
    // Check if any field differs from default state (excluding default dropdown values)
    const defaultDropdownValues = {
      priority: 'Normal',
      status: 'Not Contacted'
    };

    return Object.entries(form).some(([key, value]) => {
      // Skip default dropdown values
      if (key === 'priority' && value === defaultDropdownValues.priority) return false;
      if (key === 'status' && value === defaultDropdownValues.status) return false;

      // Check if value is non-empty
      if (value === null || value === undefined) return false;
      if (typeof value === 'string' && value.trim().length > 0) return true;
      return false;
    });
  }, [form]);

  // Update form active state based on user interaction
  useEffect(() => {
    if (hasAnyInput) {
      setHasUserInteracted(true);
      setIsFormActive(true);
    }
  }, [hasAnyInput, setHasUserInteracted, setIsFormActive]);

  /**
   * Intercept navigation clicks (React Router NavLink and regular links)
   */
  /**
   * Auto-generate full name from first name and last name
   */
  useEffect(() => {
    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();

    if (firstName || lastName) {
      const generatedFullName = lastName
        ? `${firstName} ${lastName}`.trim()
        : firstName.trim();
      setForm((prev) => ({ ...prev, fullName: generatedFullName }));
    } else {
      setForm((prev) => ({ ...prev, fullName: '' }));
    }
  }, [form.firstName, form.lastName]);

  /**
   * Helper function to count characters in text
   */
  const countCharacters = (text: string | null | undefined): number => {
    if (!text) return 0;
    return text.length;
  };

  /**
   * Sanitize name inputs to allow only alphabetic characters and spaces, limited to MAX_NAME_LENGTH
   */
  const sanitizeNameInput = (value: string): string => sanitizeAlphabeticInput(value)

  /**
   * Sanitize alpha-only inputs (city/state/country)
   */
  const sanitizeAlphaInput = (value: string): string => value.replace(/[^A-Za-z\s]/g, '')

  /**
   * Sanitize alphanumeric inputs (street)
   */
  const sanitizeAlphaNumericInput = (value: string): string => value.replace(/[^A-Za-z0-9\s,./#-]/g, '')

  /**
   * Sanitize postal code input to digits (exactly 6 digits when valid)
   */
  const sanitizePostalCodeInput = (value: string): string => value.replace(/\D/g, '').slice(0, 6)

  /**
   * Sanitize fax input to digits (max 15 digits)
   */
  const sanitizeFaxInput = (value: string): string => value.replace(/\D/g, '').slice(0, 15)

  /**
   * Updates a specific form field value
   * @param key - The field key to update
   * @param value - The new value for the field
   */
  const updateField = (key: keyof LeadFormState, value: string): void => {
    setForm((prev) => ({ ...prev, [key]: value }));

    // Reset formSubmitted flag when user makes changes (in case form was previously submitted)
    if (formSubmitted) {
      setFormSubmitted(false);
    }

    // Clear duplicate errors when user changes phone or email
    if (key === 'phone') {
      setPhoneDuplicate(null);
    }
    if (key === 'email') {
      setEmailDuplicate(null);
    }

    if (key === 'firstName' || key === 'lastName') {
      const msg = validateNameInput(value);
      setErrors(prev => { const next = { ...prev }; if (msg) next[key] = msg; else delete next[key]; return next; });
    } else {
      setErrors(prev => {
        const next = { ...prev };
        switch (key) {
          case 'email': {
            const len = validateInputLength(value, 'email');
            if (len) { next[key] = len; break; }
            const v = value.trim();
            if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) next[key] = 'Please enter a valid email address'; else delete next[key];
            break;
          }
          case 'secondaryEmail': {
            const len = validateInputLength(value, 'email');
            if (len) { next[key] = len; break; }
            const v = value.trim();
            if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) next[key] = 'Please enter a valid secondary email'; else delete next[key];
            break;
          }
          case 'company': { const msg = validateCompanyInput(value); if (msg) next[key] = msg; else delete next[key]; break; }
          case 'title': { const msg = validateTitleInput(value, value, MAX_TITLE_LENGTH); if (msg) next[key] = msg; else delete next[key]; break; }
          case 'street': { const msg = validateInputLength(value, 'address'); if (msg) next[key] = msg; else if (value.trim() && !/[A-Za-z]/.test(value.trim())) next[key] = 'Street must include alphabetic characters'; else delete next[key]; break; }
          case 'city': { const msg = validateInputLength(value, 'text'); if (msg) next[key] = msg; else if (value.trim() && !/^[A-Za-z\s]+$/.test(value.trim())) next[key] = 'City can contain only alphabets and spaces'; else delete next[key]; break; }
          case 'state': { const msg = validateInputLength(value, 'text'); if (msg) next[key] = msg; else if (value.trim() && !/^[A-Za-z\s]+$/.test(value.trim())) next[key] = 'State can contain only alphabets and spaces'; else delete next[key]; break; }
          case 'country': { const msg = validateInputLength(value, 'text'); if (msg) next[key] = msg; else if (value.trim() && !/^[A-Za-z\s]+$/.test(value.trim())) next[key] = 'Country can contain only alphabets and spaces'; else delete next[key]; break; }
          case 'postalCode': { const v = value.trim(); if (v && v.length !== 6) next[key] = 'Postal code must be exactly 6 digits'; else delete next[key]; break; }
          case 'website':
          case 'webPage': { const len = validateInputLength(value, 'text'); if (len) { next[key] = len; break; } const v = value.trim(); if (v && !/^(https?:\/\/)?([A-Za-z0-9.-]+\.[A-Za-z]{2,})(\/\S*)?$/.test(v)) next[key] = 'Please enter a valid URL'; else delete next[key]; break; }
          case 'fax': { const digits = value.replace(/\D/g, ''); if (digits && (digits.length < 6 || digits.length > 15)) next[key] = 'Fax number must be between 6 and 15 digits'; else delete next[key]; break; }
          case 'twitter': { const len = validateInputLength(value, 'text', 15); if (len) next[key] = len; else { const v = value.trim(); if (v && !/^@?[A-Za-z0-9_]{1,15}$/.test(v)) next[key] = 'Twitter username can contain letters, numbers, and underscores (max 15 characters)'; else delete next[key]; } break; }
          case 'phone': { const v = value.trim(); if (!v) next[key] = 'Phone number is required'; else { const digits = v.replace(/\D/g, ''); if (v.startsWith('+91')) { if (digits.length !== 12) next[key] = 'Mobile number must be exactly 10 digits after +91 (e.g., +919876543210)'; else delete next[key]; } else if (digits.length < 10 || digits.length > 13) next[key] = 'Mobile number must be between 10 and 13 digits'; else delete next[key]; } break; }
          case 'mobile': { const v = value.trim(); const digits = v.replace(/\D/g, ''); if (v && digits.length > 2) { if (v.startsWith('+91')) { const d = digits.length - 2; if (d !== 10) next[key] = 'Alternate number must be exactly 10 digits after +91'; else delete next[key]; } else if (digits.length !== 10) next[key] = 'Alternate number must be exactly 10 digits'; else delete next[key]; } else delete next[key]; break; }
          case 'description': { const len = validateInputLength(value, 'text'); if (len) next[key] = len; else if (value && value.length < 20) next[key] = `Description must contain at least 20 characters. Current character count: ${value.length}`; else delete next[key]; break; }
          default: { delete next[key]; }
        }
        return next;
      });
    }
  };

  /**
   * Handles phone number input - only digits (without +91 prefix which is fixed in UI)
   */
  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const value = e.target.value;

    // Extract only digits from the input
    const digitsOnly = value.replace(/\D/g, '');

    // Limit to 10 digits maximum (for Indian phone numbers)
    const limitedDigits = digitsOnly.substring(0, 10);

    // Always prepend +91 to the digits before updating state, otherwise leave empty
    const phoneValue = limitedDigits ? '+91' + limitedDigits : '';

    updateField('phone', phoneValue);

    // Clear any existing debounce timeout
    if (phoneDebounceRef.current) {
      clearTimeout(phoneDebounceRef.current);
    }

    // Reset duplicate state when phone changes
    setPhoneDuplicate(null);

    // Debounce duplicate check while typing (only if we have a complete 10-digit number)
    if (limitedDigits.length === 10) {
      phoneDebounceRef.current = setTimeout(async () => {
        // Early return if user context is missing
        if (!me?.id) {
          return;
        }

        // For administrators, organization_id can be null
        // For other roles, organization_id is required
        if (me.role !== 'administrator' && !me.organization_id) {
          return;
        }

        const organizationId = me.role === 'organization' ? me.id : me.organization_id;
        if (!organizationId) {
          return;
        }

        setCheckingPhoneDuplicate(true);
        try {
          const phoneResult = await checkDuplicateLead(
            phoneValue,
            null,
            organizationId
          );

          if (phoneResult.isDuplicate && phoneResult.duplicateLead) {
            setPhoneDuplicate(phoneResult.duplicateLead);
          } else {
            setPhoneDuplicate(null);
          }
        } catch (error) {
          console.error('Error checking phone duplicate:', error);
          // Don't set error state on check failure
        } finally {
          setCheckingPhoneDuplicate(false);
        }
      }, 500); // 500ms debounce delay
    }
  };

  /**
   * Handles alternate mobile number input - only 10 digits (without +91 prefix which is fixed in UI)
   */
  const handleMobileChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const value = e.target.value;

    // Extract only digits from the input (reject any alphabets or special characters)
    const digitsOnly = value.replace(/\D/g, '');

    // Limit to 10 digits maximum (excluding the +91 prefix which is fixed)
    const limitedDigits = digitsOnly.substring(0, 10);

    // Always prepend +91 to the digits before updating state, otherwise leave empty
    const mobileValue = limitedDigits ? '+91' + limitedDigits : '';

    updateField('mobile', mobileValue);
  };

  /**
   * Handles WhatsApp number input - only digits (without +91 prefix which is fixed in UI)
   */
  const handleWhatsAppChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const value = e.target.value;

    // Extract only digits from the input
    const digitsOnly = value.replace(/\D/g, '');

    // Limit to 10 digits maximum (for Indian WhatsApp numbers)
    const limitedDigits = digitsOnly.substring(0, 10);

    // Always prepend +91 to the digits before updating state
    const whatsappValue = limitedDigits ? '+91' + limitedDigits : '';

    updateField('skypeId', whatsappValue);
  };

  /**
   * Checks for duplicate phone when user leaves the phone field
   */
  const handlePhoneBlur = async (): Promise<void> => {
    const phoneValue = form.phone?.trim();

    // Only check if phone has a value
    if (!phoneValue) {
      setPhoneDuplicate(null);
      return;
    }

    // Early return if user context is missing
    if (!me?.id) {
      return;
    }

    // For administrators, organization_id can be null
    // For other roles, organization_id is required
    if (me.role !== 'administrator' && !me.organization_id) {
      return;
    }

    const organizationId = me.role === 'organization' ? me.id : me.organization_id;
    if (!organizationId) {
      return;
    }

    setCheckingPhoneDuplicate(true);
    try {
      const phoneResult = await checkDuplicateLead(
        phoneValue,
        null,
        organizationId
      );

      if (phoneResult.isDuplicate && phoneResult.duplicateLead) {
        setPhoneDuplicate(phoneResult.duplicateLead);
      } else {
        setPhoneDuplicate(null);
      }
    } catch (error) {
      console.error('Error checking phone duplicate:', error);
      // Don't set error state on blur check failure
    } finally {
      setCheckingPhoneDuplicate(false);
    }
  };

  /**
   * Checks for duplicate email when user leaves the email field
   * NOTE: Email duplicate checking is disabled - this function now does nothing
   */
  const handleEmailBlur = async (): Promise<void> => {
    // Email duplicate checking is disabled - only phone-based duplicates are checked
    setEmailDuplicate(null);
    return;
  };


  /**
   * Validates the form data and sets error messages
   * @returns true if form is valid, false otherwise
   */
  const validate = (): boolean => {
    const newErrors: FormErrors = {};

    if (!form.firstName.trim()) {
      newErrors.firstName = 'First name is required';
    }

    // Require Lead Source to be selected
    if (!form.leadSource.trim()) {
      newErrors.leadSource = 'Lead Source is required';
    }

    // Email format validation (if provided)
    if (form.email.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(form.email.trim())) {
        newErrors.email = 'Please enter a valid email address';
      }
    }

    // Phone number is required
    const phoneValue = form.phone.trim();
    if (!phoneValue) {
      newErrors.phone = 'Phone number is required';
    } else {
      // Mobile validation (phone field): require exactly 12 digits for +91 (country code + 10 digit number)
      const phoneDigits = phoneValue.replace(/\D/g, ''); // Remove non-digits
      // If phone starts with +91, ensure it has exactly 12 digits total (91 country code + 10 digit number)
      if (phoneValue.startsWith('+91')) {
        if (phoneDigits.length !== 12) {
          newErrors.phone = 'Mobile number must be exactly 10 digits after +91 (e.g., +919876543210)';
        }
      } else if (phoneDigits.length < 10 || phoneDigits.length > 13) {
        newErrors.phone = 'Mobile number must be between 10 and 13 digits';
      }
    }

    // Alternate Number validation (mobile field): optional, but if provided, must be valid
    // Only validate if mobile has more than just the '+91' prefix (i.e., user has entered digits)
    const mobileValue = form.mobile.trim();
    const mobileDigits = mobileValue.replace(/\D/g, ''); // Remove non-digits
    // Check if mobile has actual digits beyond the country code (more than 2 digits means user entered a number)
    if (mobileValue && mobileDigits.length > 2) {
      // If mobile starts with +91, ensure it has exactly 12 digits total (91 country code + 10 digits)
      if (mobileValue.startsWith('+91')) {
        const digitsAfterPrefix = mobileDigits.length - 2; // Subtract 91 from total
        if (digitsAfterPrefix !== 10) {
          newErrors.mobile = 'Alternate number must be exactly 10 digits after +91';
        }
      } else if (mobileDigits.length !== 10) {
        newErrors.mobile = 'Alternate number must be exactly 10 digits';
      }
    }

    const streetValue = form.street.trim();
    if (streetValue) {
      if (!/[A-Za-z]/.test(streetValue)) {
        newErrors.street = 'Street must include alphabetic characters';
      }
    }

    if (form.city.trim() && !/^[A-Za-z\s]+$/.test(form.city.trim())) {
      newErrors.city = 'City can contain only alphabets and spaces';
    }

    if (form.state.trim() && !/^[A-Za-z\s]+$/.test(form.state.trim())) {
      newErrors.state = 'State can contain only alphabets and spaces';
    }

    if (form.country.trim() && !/^[A-Za-z\s]+$/.test(form.country.trim())) {
      newErrors.country = 'Country can contain only alphabets and spaces';
    }

    const postalValue = form.postalCode.trim();
    if (postalValue && postalValue.length !== 6) {
      newErrors.postalCode = 'Postal code must be exactly 6 digits';
    }

    if (form.dateOfBirth) {
      const selectedDate = new Date(form.dateOfBirth);
      const today = new Date();
      if (selectedDate > today) {
        newErrors.dateOfBirth = 'Date of birth cannot be in the future';
      }
    }

    // Description validation: if description is provided, it must have at least 20 characters
    if (form.description && countCharacters(form.description) < 20) {
      newErrors.description = `Description must contain at least 20 characters. Current character count: ${countCharacters(form.description)}`;
    }

    setErrors(newErrors);
    const isValid = Object.keys(newErrors).length === 0;

    // If validation failed, scroll to the form to show all errors (no popup, all errors shown inline)
    if (!isValid) {
      setTimeout(() => {
        // Scroll to the form container to ensure all validation errors are visible
        const formElement = document.getElementById('lead-form');
        if (formElement) {
          formElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 100);
    }

    return isValid;
  };

  /**
   * Resets the form to default state and clears all errors
   */
  const handleFormReset = (): void => {
    setForm(defaultState);
    setErrors({});
    setPhoneDuplicate(null);
    setEmailDuplicate(null);
    setFormSubmitted(false);
    setIsFormActive(false);
    setHasUserInteracted(false);
  };

  useUnsavedChangesPrompt({
    active: hasAnyInput && !isSubmitting && !formSubmitted,
    message: 'You have unsaved changes. What would you like to do?',
    confirmText: 'Save Lead',
    denyText: 'Discard Changes',
    cancelText: 'Cancel',
    icon: 'warning',
    onConfirm: async (to, options) => {
      pendingNavigationRef.current = { to, options };
      const formElement = document.getElementById('lead-form') as HTMLFormElement | null;
      if (formElement) {
        formElement.requestSubmit();
      }
      return false;
    },
    onDeny: async (to, options) => {
      handleFormReset();
      pendingNavigationRef.current = null;

      // Always navigate to leads list page (same behavior for browser back and page back button)
      // This ensures browser back discard goes to leads list, not just one step back
      releaseAndNavigate('/organization/leads?status=all', options);
      // Return true to signal that navigation was handled, so guard doesn't call window.history.back()
      return true;
    },
    beforeUnload: true
  })

  /**
   * Handles form submission with proper error handling and early returns
   * @param e - Form submission event
   */
  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();

    // Validate form first (includes description validation)
    if (!validate()) {
      return;
    }

    // Early return if duplicates are already detected from blur handlers
    if (phoneDuplicate || emailDuplicate) {
      await Swal.fire({
        title: 'Duplicate Lead Detected',
        text: 'A lead with this phone number or email already exists. Please check the form and correct the duplicate field.',
        icon: 'warning',
        confirmButtonText: 'OK'
      });
      return;
    }

    // Early return if user context is missing
    if (!me?.id) {
      setErrors({
        company: 'Please log in to create leads. Your session may have expired.'
      });
      await Swal.fire({
        title: 'Session Expired',
        text: 'Please log in to create leads. Your session may have expired.',
        icon: 'error',
        confirmButtonText: 'OK'
      });
      return;
    }

    // For administrators, organization_id can be null
    // For other roles, organization_id is required
    if (me.role !== 'administrator' && !me.organization_id) {
      setErrors({
        company: 'Your account is not associated with an organization. Please contact your administrator.'
      });
      await Swal.fire({
        title: 'Organization Required',
        text: 'Your account is not associated with an organization. Please contact your administrator.',
        icon: 'error',
        confirmButtonText: 'OK'
      });
      return;
    }

    setIsSubmitting(true);
    setErrors({});

    try {
      // Quick duplicate check before submission (in case blur handlers didn't catch it)
      const organizationId = me.role === 'organization' ? me.id : me.organization_id;
      if (organizationId && (form.phone.trim() || form.email.trim())) {
        const duplicateCheck = await checkDuplicateLead(
          form.phone.trim() || null,
          form.email.trim() || null,
          organizationId
        );

        if (duplicateCheck.isDuplicate) {
          setIsSubmitting(false);
          if (duplicateCheck.duplicateType === 'phone') {
            setPhoneDuplicate(duplicateCheck.duplicateLead);
          } else if (duplicateCheck.duplicateType === 'email') {
            setEmailDuplicate(duplicateCheck.duplicateLead);
          } else {
            setPhoneDuplicate(duplicateCheck.duplicateLead);
            setEmailDuplicate(duplicateCheck.duplicateLead);
          }
          await Swal.fire({
            title: 'Duplicate Lead Detected',
            text: 'A lead with this phone number or email already exists. Please check the form and correct the duplicate field.',
            icon: 'warning',
            confirmButtonText: 'OK'
          });
          return;
        }
      }

      const payload: LeadInsert = {
        id: form.id || `zcrm_${Date.now()}`,
        title: form.title || null,
        first_name: form.firstName || null,
        last_name: form.lastName || null,
        full_name: form.fullName || (form.lastName ? `${form.firstName} ${form.lastName}`.trim() : form.firstName.trim()) || null,
        company: form.company,
        street: form.street || null,
        city: form.city || null,
        state: form.state || null,
        postal_code: form.postalCode || null,
        country: form.country || null,
        fax: form.fax || null,
        phone: form.phone || null,
        activity_time: form.activityTime || null,
        date_of_birth: form.dateOfBirth || null,
        email: form.email || null,
        priority: (form.priority as Database['public']['Enums']['crm_lead_priority']) || 'Normal',
        private: false,
        web_page: form.webPage || null,
        email_opt_out: false,
        salutation: form.salutation || null,
        lead_source: form.leadSource || null,
        status: form.status || 'Not Contacted',
        industry: form.industry || null,
        skype_id: form.skypeId || null,
        secondary_email: form.secondaryEmail || null,
        twitter: form.twitter || null,
        mobile: form.mobile || null,
        website: form.website || null,
        description: form.description || null,
        organization_id: organizationId || null,
        // Automatically assign lead to agent if the creator is an agent
        assigned_to: me?.role === 'agent' ? me.id : null,
      };

      const authData = localStorage.getItem('supabase.auth.token');
      let token = '';
      if (authData) {
        const parsed = JSON.parse(authData);
        token = parsed.currentSession?.access_token || '';
      }

      // Convert payload to expected backend structure
      const backendPayload = {
        name: payload.full_name || payload.first_name,
        ...payload
      };

      const createResponse = await fetch(`${API_BASE_URL}/api/leads`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(backendPayload)
      });

      const responseData = await createResponse.json();
      
      if (!createResponse.ok || !responseData.success) {
        const errorMsg = responseData.error || 'Failed to create lead';
        console.error('Error creating lead:', errorMsg);
        setIsSubmitting(false);
        setErrors({ company: errorMsg });

        // Show error alert
        await Swal.fire({
          title: 'Error Creating Lead',
          text: errorMsg,
          icon: 'error',
          confirmButtonText: 'OK'
        });
        return;
      }
      
      const insertedLead = responseData.lead;

      if (!insertedLead) {
        setIsSubmitting(false);
        setErrors({ company: 'Lead was created but no data was returned. Please refresh the page.' });
        await Swal.fire({
          title: 'Warning',
          text: 'Lead was created but no data was returned. Please refresh the page.',
          icon: 'warning',
          confirmButtonText: 'OK'
        });
        return;
      }

      // Success: reset form and clear errors immediately for instant feedback
      setForm(defaultState);
      setErrors({});
      setPhoneDuplicate(null);
      setEmailDuplicate(null);
      setFormSubmitted(true); // Mark form as submitted to prevent navigation blocking
      setIsFormActive(false);
      setHasUserInteracted(false);

      // Reset submitting state immediately
      setIsSubmitting(false);

      // Show success popup and then redirect
      await Swal.fire({
        title: 'Success!',
        text: 'Lead created successfully',
        icon: 'success',
        timer: 2000,
        showConfirmButton: false
      });

      const pendingNavigation = pendingNavigationRef.current;
      if (pendingNavigation) {
        pendingNavigationRef.current = null;
        releaseAndNavigate(pendingNavigation.to, pendingNavigation.options);
      } else {
        releaseAndNavigate('/leads?status=all');
      }

      // Send notification and create timeline event asynchronously in background (non-blocking)
      if (insertedLead && me) {
        const orgId = me.role === 'organization' ? me.id : me.organization_id;
        if (orgId) {
          const leadName = insertedLead.full_name || `${insertedLead.first_name || ''} ${insertedLead.last_name || ''}`.trim() || 'Unknown Lead';

          // Send notification asynchronously without blocking
          sendNewLeadNotification({
            leadId: insertedLead.id,
            leadName: leadName,
            leadSource: insertedLead.lead_source || 'Manual Entry',
            organizationId: orgId,
            organizationName: me.role === 'organization' ? me.name : undefined,
            leadEmail: insertedLead.email,
            leadPhone: insertedLead.phone,
            leadCompany: insertedLead.company,
            createdByUserId: me.id,
            createdByUserName: me.name
          }).catch((notificationError) => {
            console.error('Error sending new lead notification:', notificationError);
            // Don't show error to user - lead creation was successful
          });

          // Create timeline event asynchronously without blocking
          Promise.resolve().then(async () => {
            try {
              // Check if lead was auto-assigned to the creating agent
              const isAutoAssigned = insertedLead.assigned_to === me.id && me.role === 'agent';
              const assignmentNote = isAutoAssigned
                ? ` and automatically assigned to ${me.name}`
                : '';
              await createAutoTimelineEvent({
                leadId: insertedLead.id,
                eventType: 'assignment',
                eventSubtype: insertedLead.assigned_to ? 'lead_assigned' : undefined,
                title: insertedLead.assigned_to ? 'Lead Created & Assigned' : 'Lead Created',
                description: `New lead "${leadName}" was created${assignmentNote}${insertedLead.lead_source ? ` via ${insertedLead.lead_source}` : ''}`,
                metadata: {
                  created_by: me.name,
                  assigned_to: insertedLead.assigned_to || null,
                  auto_assigned: isAutoAssigned,
                  lead_source: insertedLead.lead_source || 'Manual Entry',
                  company: insertedLead.company || null,
                  email: insertedLead.email || null,
                  phone: insertedLead.phone || null
                }
              });
            } catch (timelineError) {
              console.error('Error creating timeline event for new lead:', timelineError);
              // Don't block lead creation if timeline event fails
            }
          }).catch((timelineError) => {
            console.error('Error in timeline event promise:', timelineError);
          });
        }
      }
    } catch (error) {
      // Handle unexpected errors
      console.error('Unexpected error creating lead:', error);
      const errorMessage = error instanceof Error ? error.message : 'An unexpected error occurred';
      setIsSubmitting(false);
      setErrors({ company: errorMessage });

      await Swal.fire({
        title: 'Error',
        text: errorMessage,
        icon: 'error',
        confirmButtonText: 'OK'
      });
    }
  };

  return (
    <div className="bg-neutral-50">
      <div className="mx-auto w-full max-w-7xl">
        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => void attemptNavigation('/leads?status=all')}
                className="mr-4 p-2 text-neutral-600 hover:text-neutral-800 hover:bg-neutral-100 rounded-lg transition-colors duration-200 cursor-pointer"
                title="Back to Leads"
              >
                <i className="fas fa-arrow-left text-xl"></i>
              </button>
              <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <i className="fas fa-user-plus text-white text-xl"></i>
              </div>
              <div>
                <h1 className="text-4xl font-bold text-neutral-800 mb-2">Create Lead</h1>
                <p className="text-neutral-600 text-lg">Add a new lead to your CRM system</p>
              </div>
            </div>
          </div>
        </div>

        <div>
          <form
            id="lead-form"
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl shadow-lg border border-neutral-200"
            aria-labelledby="form-title"
            noValidate
          >
            <div className="px-8 py-5 border-b border-neutral-200 bg-neutral-50">
              <h2 id="form-title" className="text-lg font-bold text-neutral-900 flex items-center">
                <i className="fas fa-address-card text-primary mr-3"></i>
                Lead Information
              </h2>
              <p className="text-sm text-neutral-600 mt-1 ml-8">Basic details about the lead</p>
            </div>

            <div className="px-8 py-6">

              {/* Basic Information Section */}
              <div className="space-y-6 mb-6">
                {/* Title and Company Row */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-neutral-700">Title</label>
                    <input
                      type="text"
                      value={form.title}
                      onChange={(e) => {
                        const original = e.target.value
                        const sanitized = sanitizeTitleInput(original)
                        updateField('title', sanitized)
                        const msg = validateTitleInput(sanitized, original, MAX_TITLE_LENGTH)
                        setErrors(prev => {
                          const next = { ...prev }
                          if (msg) next.title = msg; else delete next.title
                          return next
                        })
                      }}
                      placeholder="e.g., CEO, Director, Manager"
                      maxLength={MAX_TITLE_LENGTH}
                      className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 transition-colors ${errors.title ? 'border-error focus:ring-error/20 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'}`}
                      aria-invalid={!!errors.title}
                      aria-describedby={errors.title ? 'title-error' : undefined}
                    />
                    {errors.title && (
                      <p id="title-error" className="text-xs text-error mt-1" role="alert">
                        {errors.title}
                      </p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="company" className="block text-sm font-medium text-neutral-700">
                      Company
                    </label>
                    <input
                      id="company"
                      type="text"
                      value={form.company}
                      onChange={(e) => {
                        const original = e.target.value
                        const truncated = original.slice(0, MAX_COMPANY_LENGTH)
                        updateField('company', truncated)
                        const msg = validateCompanyInput(truncated, original)
                        setErrors(prev => {
                          const next = { ...prev }
                          if (msg) next.company = msg; else delete next.company
                          return next
                        })
                      }}
                      placeholder="Enter company name"
                      maxLength={MAX_COMPANY_LENGTH}
                      className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 transition-colors ${errors.company ? 'border-error focus:ring-error/20 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'}`}
                      aria-invalid={!!errors.company}
                      aria-describedby={errors.company ? 'company-error' : undefined}
                    />
                    {errors.company && (
                      <p id="company-error" className="text-xs text-error mt-1" role="alert">
                        {errors.company}
                      </p>
                    )}
                  </div>
                </div>

                {/* Other fields */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div className="grid grid-cols-4 gap-2">
                    <div className="col-span-1">
                      <label className="block text-sm font-medium text-neutral-700">Salutation</label>
                      <select
                        value={form.salutation}
                        onChange={(e) => updateField('salutation', e.target.value)}
                        className="mt-1 w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors cursor-pointer"
                      >
                        <option value=""></option>
                        <option>Mr.</option>
                        <option>Ms.</option>
                        <option>Mrs.</option>
                        <option>Dr.</option>
                      </select>
                    </div>
                    <div className="col-span-3">
                      <label className="block text-sm font-medium text-neutral-700">
                        First Name<span className="text-error"> *</span>
                      </label>
                      <input
                        type="text"
                        value={form.firstName}
                        onChange={(e) => {
                          const original = e.target.value
                          const sanitized = sanitizeNameInput(original)
                          updateField('firstName', sanitized)
                          const nameError = validateNameInput(sanitized, original)
                          setErrors(prev => {
                            const next = { ...prev }
                            if (nameError) next.firstName = nameError; else delete next.firstName
                            return next
                          })
                        }}
                        maxLength={MAX_NAME_LENGTH}
                        placeholder="Enter first name"
                        className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 transition-colors ${errors.firstName ? 'border-error focus:ring-error/20 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'
                          }`}
                        aria-invalid={!!errors.firstName}
                        aria-describedby={errors.firstName ? 'firstname-error' : undefined}
                        required
                      />
                      {errors.firstName && (
                        <p id="firstname-error" className="text-xs text-error mt-1" role="alert">
                          {errors.firstName}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-700">Last Name</label>
                    <input
                      type="text"
                      value={form.lastName}
                      onChange={(e) => {
                        const original = e.target.value
                        const sanitized = sanitizeNameInput(original)
                        updateField('lastName', sanitized)
                        const nameError = validateNameInput(sanitized, original)
                        setErrors(prev => {
                          const next = { ...prev }
                          if (nameError) next.lastName = nameError; else delete next.lastName
                          return next
                        })
                      }}
                      maxLength={MAX_NAME_LENGTH}
                      placeholder="Enter last name"
                      className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 transition-colors ${errors.lastName ? 'border-error focus:ring-error/20 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'
                        }`}
                    />
                    {errors.lastName && (
                      <p className="mt-1 text-xs text-error" role="alert">
                        {errors.lastName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-neutral-700">Full Name</label>
                    <input
                      type="text"
                      value={form.fullName}
                      readOnly
                      disabled
                      placeholder="Auto-generated from first + last name"
                      className="mt-1 w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-neutral-100 text-neutral-600 placeholder-neutral-400 cursor-not-allowed"
                    />
                  </div>
                </div>
              </div>

              {/* Contact Information Section */}
              <div className="my-6 border-t border-neutral-200"></div>
              <h3 className="text-md font-semibold text-neutral-900 mb-4 flex items-center">
                <i className="fas fa-phone text-primary mr-2"></i>
                Contact Information
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                <div>
                  <label className="block text-sm font-medium text-neutral-700">Email</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => updateField('email', e.target.value.slice(0, MAX_EMAIL_LENGTH))}
                    onBlur={handleEmailBlur}
                    maxLength={MAX_EMAIL_LENGTH}
                    placeholder="e.g., john.doe@example.com"
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 transition-colors ${errors.email || emailDuplicate ? 'border-error focus:ring-error/20 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'}`}
                    disabled={checkingEmailDuplicate}
                  />
                  {checkingEmailDuplicate && (
                    <p className="text-xs text-neutral-500 mt-1">Checking for duplicates...</p>
                  )}
                  {errors.email && <p className="text-xs text-error mt-1">{errors.email}</p>}
                  {emailDuplicate && !errors.email && !checkingEmailDuplicate && (
                    <DuplicateLeadError duplicateLead={emailDuplicate} duplicateType="email" />
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700">Mobile<span className="text-error"> *</span></label>
                  <div className="mt-1 flex rounded-lg shadow-sm">
                    <span className="inline-flex items-center px-4 rounded-l-lg border border-r-0 border-neutral-300 bg-neutral-50 text-neutral-700 text-sm font-medium">
                      +91
                    </span>
                    <input
                      type="tel"
                      value={form.phone.startsWith('+91') ? form.phone.substring(3) : form.phone.replace(/\D/g, '')}
                      onChange={handlePhoneChange}
                      onBlur={handlePhoneBlur}
                      maxLength={10}
                      placeholder="9876543210"
                      className={`flex-1 block w-full min-w-0 rounded-none rounded-r-lg px-4 py-2.5 border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${errors.phone || phoneDuplicate ? 'border-error focus:ring-error/20' : ''}`}
                      disabled={checkingPhoneDuplicate}
                    />
                  </div>
                  {checkingPhoneDuplicate && (
                    <p className="text-xs text-neutral-500 mt-1">Checking for duplicates...</p>
                  )}
                  {errors.phone && <p className="text-xs text-error mt-1">{errors.phone}</p>}
                  {phoneDuplicate && !errors.phone && !checkingPhoneDuplicate && (
                    <DuplicateLeadError duplicateLead={phoneDuplicate} duplicateType="phone" />
                  )}

                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700">Alternate Number</label>
                  <div className="mt-1 flex rounded-lg shadow-sm">
                    <span className="inline-flex items-center px-4 rounded-l-lg border border-r-0 border-neutral-300 bg-neutral-50 text-neutral-700 text-sm font-medium">
                      +91
                    </span>
                    <input
                      type="tel"
                      value={form.mobile.startsWith('+91') ? form.mobile.substring(3) : form.mobile.replace(/\D/g, '')}
                      onChange={handleMobileChange}
                      maxLength={10}
                      placeholder="Enter mobile number"
                      className={`flex-1 block w-full min-w-0 rounded-none rounded-r-lg px-4 py-2.5 border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${errors.mobile ? 'border-error focus:ring-error/20' : ''}`}
                    />
                  </div>
                  {errors.mobile && <p className="text-xs text-error mt-1">{errors.mobile}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700">Fax</label>
                  <input
                    type="tel"
                    value={form.fax}
                    onChange={(e) => updateField('fax', sanitizeFaxInput(e.target.value))}
                    placeholder="e.g., +1234567890"
                    maxLength={15}
                    className="mt-1 w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700">Secondary Email</label>
                  <input
                    type="email"
                    value={form.secondaryEmail}
                    onChange={(e) => updateField('secondaryEmail', e.target.value.slice(0, MAX_EMAIL_LENGTH))}
                    placeholder="e.g., alternate@example.com"
                    maxLength={MAX_EMAIL_LENGTH}
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 transition-colors ${errors.secondaryEmail ? 'border-error focus:ring-error/20 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'}`}
                    aria-invalid={!!errors.secondaryEmail}
                    aria-describedby={errors.secondaryEmail ? 'secondaryemail-error' : undefined}
                  />
                  {errors.secondaryEmail && (
                    <p id="secondaryemail-error" className="text-xs text-error mt-1" role="alert">{errors.secondaryEmail}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700">WhatsApp No.</label>
                  <div className="mt-1 flex rounded-lg shadow-sm">
                    <span className="inline-flex items-center px-4 rounded-l-lg border border-r-0 border-neutral-300 bg-neutral-50 text-neutral-700 text-sm font-medium">
                      +91
                    </span>
                    <input
                      type="tel"
                      value={form.skypeId.startsWith('+91') ? form.skypeId.substring(3) : form.skypeId.replace(/\D/g, '')}
                      onChange={handleWhatsAppChange}
                      maxLength={10}
                      placeholder="9876543210"
                      className="flex-1 block w-full min-w-0 rounded-none rounded-r-lg px-4 py-2.5 border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700">Twitter</label>
                  <input
                    type="text"
                    value={form.twitter}
                    onChange={(e) => updateField('twitter', e.target.value.slice(0, 15))}
                    placeholder="@username"
                    maxLength={15}
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 transition-colors ${errors.twitter ? 'border-error focus:ring-error/20 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'}`}
                    aria-invalid={!!errors.twitter}
                    aria-describedby={errors.twitter ? 'twitter-error' : undefined}
                  />
                </div>
              </div>

              {/* Address Information Section */}
              <div className="my-6 border-t border-neutral-200"></div>
              <h3 className="text-md font-semibold text-neutral-900 mb-4 flex items-center">
                <i className="fas fa-map-marker-alt text-primary mr-2"></i>
                Address Information
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                <div className="md:col-span-2 lg:col-span-3">
                  <label className="block text-sm font-medium text-neutral-700">Street</label>
                  <input
                    type="text"
                    value={form.street}
                    onChange={(e) => updateField('street', sanitizeAlphaNumericInput(e.target.value).slice(0, MAX_ADDRESS_LENGTH))}
                    placeholder="Enter street address"
                    maxLength={MAX_ADDRESS_LENGTH}
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 transition-colors ${errors.street ? 'border-error focus:ring-error/20 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'}`}
                    aria-invalid={!!errors.street}
                    aria-describedby={errors.street ? 'street-error' : undefined}
                  />
                  {errors.street && (
                    <p id="street-error" className="text-xs text-error mt-1" role="alert">
                      {errors.street}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700">City</label>
                  <input
                    type="text"
                    value={form.city}
                    onChange={(e) => updateField('city', sanitizeAlphaInput(e.target.value).slice(0, MAX_GENERAL_TEXT_LENGTH))}
                    placeholder="Enter city name"
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${errors.city ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                    aria-invalid={!!errors.city}
                    aria-describedby={errors.city ? 'city-error' : undefined}
                  />
                  {errors.city && (
                    <p id="city-error" className="text-xs text-error mt-1" role="alert">
                      {errors.city}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700">State</label>
                  <input
                    type="text"
                    value={form.state}
                    onChange={(e) => updateField('state', sanitizeAlphaInput(e.target.value).slice(0, MAX_GENERAL_TEXT_LENGTH))}
                    placeholder="Enter state or province"
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${errors.state ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                    aria-invalid={!!errors.state}
                    aria-describedby={errors.state ? 'state-error' : undefined}
                  />
                  {errors.state && (
                    <p id="state-error" className="text-xs text-error mt-1" role="alert">
                      {errors.state}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700">Postal Code</label>
                  <input
                    type="text"
                    value={form.postalCode}
                    onChange={(e) => updateField('postalCode', sanitizePostalCodeInput(e.target.value))}
                    placeholder="Enter postal/zip code"
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${errors.postalCode ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                    aria-invalid={!!errors.postalCode}
                    aria-describedby={errors.postalCode ? 'postalcode-error' : undefined}
                  />
                  {errors.postalCode && (
                    <p id="postalcode-error" className="text-xs text-error mt-1" role="alert">
                      {errors.postalCode}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700">Country</label>
                  <input
                    type="text"
                    value={form.country}
                    onChange={(e) => updateField('country', sanitizeAlphaInput(e.target.value).slice(0, MAX_GENERAL_TEXT_LENGTH))}
                    placeholder="Enter country name"
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${errors.country ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                    aria-invalid={!!errors.country}
                    aria-describedby={errors.country ? 'country-error' : undefined}
                  />
                  {errors.country && (
                    <p id="country-error" className="text-xs text-error mt-1" role="alert">
                      {errors.country}
                    </p>
                  )}
                </div>
              </div>

              {/* Lead Information Section */}
              <div className="my-6 border-t border-neutral-200"></div>
              <h3 className="text-md font-semibold text-neutral-900 mb-4 flex items-center">
                <i className="fas fa-briefcase text-primary mr-2"></i>
                Lead Information
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                <div>
                  <label className="block text-sm font-medium text-neutral-700">Lead Source<span className="text-error"> *</span></label>
                  <select
                    value={form.leadSource}
                    onChange={(e) => updateField('leadSource', e.target.value)}
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors cursor-pointer ${errors.leadSource ? 'border-error focus:ring-error/20' : ''}`}
                    aria-invalid={!!errors.leadSource}
                    aria-describedby={errors.leadSource ? 'leadsource-error' : undefined}
                    required
                  >
                    <option value="">Select Lead Source...</option>
                    {leadSourceOptions.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                  {errors.leadSource && (
                    <p id="leadsource-error" className="text-xs text-error mt-1" role="alert">
                      {errors.leadSource}
                    </p>
                  )}
                </div>

                <div className="relative">
                  <label className="block text-sm font-medium text-neutral-700">Industry</label>
                  <select
                    value={form.industry}
                    onChange={(e) => updateField('industry', e.target.value)}
                    className="mt-1 w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors cursor-pointer"
                  >
                    {industryOptions.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-neutral-700">Priority</label>
                  <select
                    value={form.priority}
                    onChange={(e) => updateField('priority', e.target.value)}
                    className="mt-1 w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors cursor-pointer"
                  >
                    {priorityOptions.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Additional Information Section */}
              <div className="my-6 border-t border-neutral-200"></div>
              <h3 className="text-md font-semibold text-neutral-900 mb-4 flex items-center">
                <i className="fas fa-info-circle text-primary mr-2"></i>
                Additional Information
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                {/* <div>
                <label className="block text-sm font-medium text-neutral-700">Activity Time</label>
                <input
                  type="datetime-local"
                  value={form.activityTime}
                  onChange={(e) => updateField('activityTime', e.target.value)}
                  placeholder="Select date and time"
                  className="mt-1 w-full px-4 py-2.5 rounded-lg border border-neutral-300 bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors"
                />
              </div> */}

                <div>
                  <label className="block text-sm font-medium text-neutral-700">Date of Birth</label>
                  <input
                    type="date"
                    value={form.dateOfBirth}
                    onChange={(e) => updateField('dateOfBirth', e.target.value)}
                    max={maxDateOfBirth}
                    className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-colors ${errors.dateOfBirth ? 'border-error focus:ring-error/20' : 'border-neutral-300'}`}
                    aria-invalid={!!errors.dateOfBirth}
                    aria-describedby={errors.dateOfBirth ? 'dob-error' : undefined}
                  />
                  {errors.dateOfBirth && (
                    <p id="dob-error" className="text-xs text-error mt-1" role="alert">
                      {errors.dateOfBirth}
                    </p>
                  )}
                </div>
              </div>

              {/* Description Section */}
              <div className="my-6 border-t border-neutral-200"></div>
              <h3 className="text-md font-semibold text-neutral-900 mb-4 flex items-center">
                <i className="fas fa-align-left text-primary mr-2"></i>
                Description
              </h3>
              <div className="mb-6">
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Description
                </label>
                <textarea
                  id="description"
                  value={form.description}
                  onChange={(e) => updateField('description', e.target.value)}
                  rows={4}
                  placeholder="Enter additional notes or details about the lead... (Minimum 20 characters)"
                  maxLength={MAX_GENERAL_TEXT_LENGTH}
                  className={`mt-1 w-full px-4 py-2.5 rounded-lg border bg-white text-neutral-900 placeholder-neutral-400 focus:outline-none focus:ring-2 transition-colors resize-y ${errors.description ? 'border-error focus:ring-error/20 focus:border-error' : 'border-neutral-300 focus:ring-primary/20 focus:border-primary'}`}
                  aria-invalid={!!errors.description}
                  aria-describedby={errors.description ? 'description-error' : undefined}
                />
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span className="text-neutral-500">
                    Character count: <span className={`font-semibold ${countCharacters(form.description) < 20 ? 'text-error' :
                      'text-neutral-700'
                      }`}>
                      {countCharacters(form.description)}
                    </span>
                  </span>
                  {countCharacters(form.description) < 20 && countCharacters(form.description) > 0 && !errors.description && (
                    <span className="text-error text-xs font-medium">Minimum 20 characters required</span>
                  )}
                </div>
                {errors.description && (
                  <p id="description-error" className="text-xs text-error mt-1" role="alert">
                    {errors.description}
                  </p>
                )}
              </div>

              <div className="mt-6 flex items-center gap-3">
                <button
                  type="submit"
                  disabled={isSubmitting || profileLoading || phoneDuplicate !== null || emailDuplicate !== null || checkingPhoneDuplicate || checkingEmailDuplicate}
                  className="bg-error text-white px-4 py-2 rounded hover:bg-error-dark transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? 'Saving...' : 'Save Lead'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (hasAnyInput) {
                      void attemptNavigation('/leads')
                    } else {
                      handleFormReset()
                      navigate('/leads')
                    }
                  }}
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded border bg-white hover:bg-neutral-50 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default LeadForm;
