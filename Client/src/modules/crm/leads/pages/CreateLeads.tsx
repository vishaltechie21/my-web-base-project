import React, {
  useMemo,
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";
import { useNavigate, type NavigateOptions, type To } from "react-router-dom";
import { useProfile } from "@shared/hooks/useProfile";
import { usePermissions } from "@core/auth/permissions-context";
import { API_BASE_URL, getAuthHeaders } from "@core/http/api";
import type { Database } from "@shared/types/db";
import { sendNewLeadNotification } from "@shared/utils/notifications";
import { createAutoTimelineEvent } from "@crm/activities/utils/timelineUtils";
import Swal from "sweetalert2";
import { useUnsavedChangesPrompt } from "@shared/hooks/useUnsavedChangesPrompt";
import { useNavigationGuard } from "@shared/hooks/useNavigationGuard";
import { useFormContext } from "@shared/hooks/useFormContext";
import { useActivityLog } from "@shared/hooks/useActivityLog";
import {
  sanitizeAlphabeticInput,
  validateNameInput,
  validateInputLength,
  validateTitleInput,
  validateCompanyInput,
  sanitizeTitleInput,
  MAX_NAME_LENGTH,
  MAX_EMAIL_LENGTH,
  MAX_COMPANY_LENGTH,
  MAX_ADDRESS_LENGTH,
  MAX_GENERAL_TEXT_LENGTH,
  MAX_TITLE_LENGTH,
} from "@shared/utils/inputSanitizers";
import { shouldAutoAssignLeadToCreator } from "@shared/utils/crmAccess";
import { FormField, Input, Select, Textarea, PageHeader, EntryForm } from '@shared/components/ui'
import { FormActions } from '@shared/components/ui/FormActions';
import { EntrySection, EntryGrid } from '@shared/components/workbench';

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

type LeadInsert = Database["public"]["Tables"]["leads"]["Insert"];

const defaultState: LeadFormState = {
  id: "",
  title: "",
  firstName: "",
  lastName: "",
  fullName: "",
  company: "",
  street: "",
  city: "",
  state: "",
  postalCode: "",
  country: "",
  fax: "",
  phone: "",
  activityTime: "",
  dateOfBirth: "",
  email: "",
  priority: "Normal",
  webPage: "",
  salutation: "",
  leadSource: "Manual Entry",
  status: "Not Contacted",
  industry: "",
  skypeId: "",
  secondaryEmail: "",
  twitter: "",
  mobile: "",
  website: "",
  description: "",
};

/**
 * LeadForm component for creating new leads in the CRM system.
 * Handles form validation, data submission, and error states.
 */
const LeadForm: React.FC = () => {
  const navigate = useNavigate();
  const { data: me, loading: profileLoading } = useProfile();
  const { hasPermission } = usePermissions();
  const { setIsFormActive, setFormType, setHasUserInteracted } =
    useFormContext();
  const { logActivity } = useActivityLog();
  const [form, setForm] = useState<LeadFormState>(defaultState);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formSubmitted, setFormSubmitted] = useState(false);
  const pendingNavigationRef = useRef<{
    to: To | number;
    options?: NavigateOptions;
  } | null>(null);
  const maxDateOfBirth = useMemo(
    () => new Date().toISOString().split("T")[0],
    [],
  );

  const leadSourceOptions = useMemo(() => ["Manual Entry"], []);

  // Only allow default statuses (Not Contacted, Contacted) when creating new leads
  // Other statuses can be changed later from lead profile

  const industryOptions = useMemo(
    () => [
      "",
      "Apparel",
      "Banking",
      "Biotechnology",
      "Consulting",
      "Education",
      "Electronics",
      "Energy",
      "Engineering",
      "Entertainment",
      "Finance",
      "Food & Beverage",
      "Government",
      "Healthcare",
      "Hospitality",
      "Insurance",
      "Legal",
      "Manufacturing",
      "Media",
      "Not For Profit",
      "Recreation",
      "Retail",
      "Shipping",
      "Technology",
      "Telecommunications",
      "Transportation",
      "Utilities",
      "Other",
    ],
    [],
  );

  const priorityOptions = useMemo(() => ["Normal", "High", "Urgent"], []);

  const releaseAndNavigate = useCallback(
    (target: To | number, options?: NavigateOptions) => {
      setIsFormActive(false);
      setHasUserInteracted(false);
      if (typeof target === "number") {
        navigate(target);
      } else {
        navigate(target, options);
      }
    },
    [navigate, setIsFormActive, setHasUserInteracted],
  );

  const { attemptNavigation } = useNavigationGuard(
    "Please save or cancel the lead before navigating away.",
  );

  // Initialize form context for create form
  useEffect(() => {
    setFormType("create");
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
      priority: "Normal",
      status: "Not Contacted",
    };

    return Object.entries(form).some(([key, value]) => {
      // Skip default dropdown values
      if (key === "priority" && value === defaultDropdownValues.priority)
        return false;
      if (key === "status" && value === defaultDropdownValues.status)
        return false;

      // Check if value is non-empty
      if (value === null || value === undefined) return false;
      if (typeof value === "string" && value.trim().length > 0) return true;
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
      setForm((prev) => ({ ...prev, fullName: "" }));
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
  const sanitizeNameInput = (value: string): string =>
    sanitizeAlphabeticInput(value);

  /**
   * Sanitize alpha-only inputs (city/state/country)
   */
  const sanitizeAlphaInput = (value: string): string =>
    value.replace(/[^A-Za-z\s]/g, "");

  /**
   * Sanitize alphanumeric inputs (street)
   */
  const sanitizeAlphaNumericInput = (value: string): string =>
    value.replace(/[^A-Za-z0-9\s,./#-]/g, "");

  /**
   * Sanitize postal code input to digits (exactly 6 digits when valid)
   */
  const sanitizePostalCodeInput = (value: string): string =>
    value.replace(/\D/g, "").slice(0, 6);

  /**
   * Sanitize fax input to digits (max 15 digits)
   */
  const sanitizeFaxInput = (value: string): string =>
    value.replace(/\D/g, "").slice(0, 15);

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

    if (key === "firstName" || key === "lastName") {
      const msg = validateNameInput(value);
      setErrors((prev) => {
        const next = { ...prev };
        if (msg) next[key] = msg;
        else delete next[key];
        return next;
      });
    } else {
      setErrors((prev) => {
        const next = { ...prev };
        switch (key) {
          case "email": {
            const len = validateInputLength(value, "email");
            if (len) {
              next[key] = len;
              break;
            }
            const v = value.trim();
            if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))
              next[key] = "Please enter a valid email address";
            else delete next[key];
            break;
          }
          case "secondaryEmail": {
            const len = validateInputLength(value, "email");
            if (len) {
              next[key] = len;
              break;
            }
            const v = value.trim();
            if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))
              next[key] = "Please enter a valid secondary email";
            else delete next[key];
            break;
          }
          case "company": {
            const msg = validateCompanyInput(value);
            if (msg) next[key] = msg;
            else delete next[key];
            break;
          }
          case "title": {
            const msg = validateTitleInput(value, value, MAX_TITLE_LENGTH);
            if (msg) next[key] = msg;
            else delete next[key];
            break;
          }
          case "street": {
            const msg = validateInputLength(value, "address");
            if (msg) next[key] = msg;
            else if (value.trim() && !/[A-Za-z]/.test(value.trim()))
              next[key] = "Street must include alphabetic characters";
            else delete next[key];
            break;
          }
          case "city": {
            const msg = validateInputLength(value, "text");
            if (msg) next[key] = msg;
            else if (value.trim() && !/^[A-Za-z\s]+$/.test(value.trim()))
              next[key] = "City can contain only alphabets and spaces";
            else delete next[key];
            break;
          }
          case "state": {
            const msg = validateInputLength(value, "text");
            if (msg) next[key] = msg;
            else if (value.trim() && !/^[A-Za-z\s]+$/.test(value.trim()))
              next[key] = "State can contain only alphabets and spaces";
            else delete next[key];
            break;
          }
          case "country": {
            const msg = validateInputLength(value, "text");
            if (msg) next[key] = msg;
            else if (value.trim() && !/^[A-Za-z\s]+$/.test(value.trim()))
              next[key] = "Country can contain only alphabets and spaces";
            else delete next[key];
            break;
          }
          case "postalCode": {
            const v = value.trim();
            if (v && v.length !== 6)
              next[key] = "Postal code must be exactly 6 digits";
            else delete next[key];
            break;
          }
          case "website":
          case "webPage": {
            const len = validateInputLength(value, "text");
            if (len) {
              next[key] = len;
              break;
            }
            const v = value.trim();
            if (
              v &&
              !/^(https?:\/\/)?([A-Za-z0-9.-]+\.[A-Za-z]{2,})(\/\S*)?$/.test(v)
            )
              next[key] = "Please enter a valid URL";
            else delete next[key];
            break;
          }
          case "fax": {
            const digits = value.replace(/\D/g, "");
            if (digits && (digits.length < 6 || digits.length > 15))
              next[key] = "Fax number must be between 6 and 15 digits";
            else delete next[key];
            break;
          }
          case "twitter": {
            const len = validateInputLength(value, "text", 15);
            if (len) next[key] = len;
            else {
              const v = value.trim();
              if (v && !/^@?[A-Za-z0-9_]{1,15}$/.test(v))
                next[key] =
                  "Twitter username can contain letters, numbers, and underscores (max 15 characters)";
              else delete next[key];
            }
            break;
          }
          case "phone": {
            const v = value.trim();
            if (!v) next[key] = "Phone number is required";
            else {
              const digits = v.replace(/\D/g, "");
              if (v.startsWith("+91")) {
                if (digits.length !== 12)
                  next[key] =
                    "Mobile number must be exactly 10 digits after +91 (e.g., +919876543210)";
                else delete next[key];
              } else if (digits.length < 10 || digits.length > 13)
                next[key] = "Mobile number must be between 10 and 13 digits";
              else delete next[key];
            }
            break;
          }
          case "mobile": {
            const v = value.trim();
            const digits = v.replace(/\D/g, "");
            if (v && digits.length > 2) {
              if (v.startsWith("+91")) {
                const d = digits.length - 2;
                if (d !== 10)
                  next[key] =
                    "Alternate number must be exactly 10 digits after +91";
                else delete next[key];
              } else if (digits.length !== 10)
                next[key] = "Alternate number must be exactly 10 digits";
              else delete next[key];
            } else delete next[key];
            break;
          }
          case "description": {
            const len = validateInputLength(value, "text");
            if (len) next[key] = len;
            else if (value && value.length < 20)
              next[key] =
                `Description must contain at least 20 characters. Current character count: ${value.length}`;
            else delete next[key];
            break;
          }
          default: {
            delete next[key];
          }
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
    const digitsOnly = value.replace(/\D/g, "");

    // Limit to 10 digits maximum (for Indian phone numbers)
    const limitedDigits = digitsOnly.substring(0, 10);

    // Always prepend +91 to the digits before updating state, otherwise leave empty
    const phoneValue = limitedDigits ? "+91" + limitedDigits : "";

    updateField("phone", phoneValue);
  };

  /**
   * Handles alternate mobile number input - only 10 digits (without +91 prefix which is fixed in UI)
   */
  const handleMobileChange = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const value = e.target.value;

    // Extract only digits from the input (reject any alphabets or special characters)
    const digitsOnly = value.replace(/\D/g, "");

    // Limit to 10 digits maximum (excluding the +91 prefix which is fixed)
    const limitedDigits = digitsOnly.substring(0, 10);

    // Always prepend +91 to the digits before updating state, otherwise leave empty
    const mobileValue = limitedDigits ? "+91" + limitedDigits : "";

    updateField("mobile", mobileValue);
  };

  /**
   * Handles WhatsApp number input - only digits (without +91 prefix which is fixed in UI)
   */
  const handleWhatsAppChange = (
    e: React.ChangeEvent<HTMLInputElement>,
  ): void => {
    const value = e.target.value;

    // Extract only digits from the input
    const digitsOnly = value.replace(/\D/g, "");

    // Limit to 10 digits maximum (for Indian WhatsApp numbers)
    const limitedDigits = digitsOnly.substring(0, 10);

    // Always prepend +91 to the digits before updating state
    const whatsappValue = limitedDigits ? "+91" + limitedDigits : "";

    updateField("skypeId", whatsappValue);
  };

  /**
   * Checks for duplicate phone when user leaves the phone field
   */
  const handlePhoneBlur = async (): Promise<void> => {
    return;
  };

  /**
   * Checks for duplicate email when user leaves the email field
   * NOTE: Email duplicate checking is disabled - this function now does nothing
   */
  const handleEmailBlur = async (): Promise<void> => {
    return;
  };

  /**
   * Validates the form data and sets error messages
   * @returns true if form is valid, false otherwise
   */
  const validate = (): boolean => {
    const newErrors: FormErrors = {};

    if (!form.firstName.trim()) {
      newErrors.firstName = "First name is required";
    }

    // Require Lead Source to be selected
    if (!form.leadSource.trim()) {
      newErrors.leadSource = "Lead Source is required";
    }

    // Email format validation (if provided)
    if (form.email.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(form.email.trim())) {
        newErrors.email = "Please enter a valid email address";
      }
    }

    // Phone number is required
    const phoneValue = form.phone.trim();
    if (!phoneValue) {
      newErrors.phone = "Phone number is required";
    } else {
      // Mobile validation (phone field): require exactly 12 digits for +91 (country code + 10 digit number)
      const phoneDigits = phoneValue.replace(/\D/g, ""); // Remove non-digits
      // If phone starts with +91, ensure it has exactly 12 digits total (91 country code + 10 digit number)
      if (phoneValue.startsWith("+91")) {
        if (phoneDigits.length !== 12) {
          newErrors.phone =
            "Mobile number must be exactly 10 digits after +91 (e.g., +919876543210)";
        }
      } else if (phoneDigits.length < 10 || phoneDigits.length > 13) {
        newErrors.phone = "Mobile number must be between 10 and 13 digits";
      }
    }

    // Alternate Number validation (mobile field): optional, but if provided, must be valid
    // Only validate if mobile has more than just the '+91' prefix (i.e., user has entered digits)
    const mobileValue = form.mobile.trim();
    const mobileDigits = mobileValue.replace(/\D/g, ""); // Remove non-digits
    // Check if mobile has actual digits beyond the country code (more than 2 digits means user entered a number)
    if (mobileValue && mobileDigits.length > 2) {
      // If mobile starts with +91, ensure it has exactly 12 digits total (91 country code + 10 digits)
      if (mobileValue.startsWith("+91")) {
        const digitsAfterPrefix = mobileDigits.length - 2; // Subtract 91 from total
        if (digitsAfterPrefix !== 10) {
          newErrors.mobile =
            "Alternate number must be exactly 10 digits after +91";
        }
      } else if (mobileDigits.length !== 10) {
        newErrors.mobile = "Alternate number must be exactly 10 digits";
      }
    }

    const streetValue = form.street.trim();
    if (streetValue) {
      if (!/[A-Za-z]/.test(streetValue)) {
        newErrors.street = "Street must include alphabetic characters";
      }
    }

    if (form.city.trim() && !/^[A-Za-z\s]+$/.test(form.city.trim())) {
      newErrors.city = "City can contain only alphabets and spaces";
    }

    if (form.state.trim() && !/^[A-Za-z\s]+$/.test(form.state.trim())) {
      newErrors.state = "State can contain only alphabets and spaces";
    }

    if (form.country.trim() && !/^[A-Za-z\s]+$/.test(form.country.trim())) {
      newErrors.country = "Country can contain only alphabets and spaces";
    }

    const postalValue = form.postalCode.trim();
    if (postalValue && postalValue.length !== 6) {
      newErrors.postalCode = "Postal code must be exactly 6 digits";
    }

    if (form.dateOfBirth) {
      const selectedDate = new Date(form.dateOfBirth);
      const today = new Date();
      if (selectedDate > today) {
        newErrors.dateOfBirth = "Date of birth cannot be in the future";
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
        const formElement = document.getElementById("lead-form");
        if (formElement) {
          formElement.scrollIntoView({ behavior: "smooth", block: "start" });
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
    setFormSubmitted(false);
    setIsFormActive(false);
    setHasUserInteracted(false);
  };

  useUnsavedChangesPrompt({
    active: hasAnyInput && !isSubmitting && !formSubmitted,
    message: "You have unsaved changes. What would you like to do?",
    confirmText: "Save Lead",
    denyText: "Discard Changes",
    cancelText: "Cancel",
    icon: "warning",
    onConfirm: async (to, options) => {
      pendingNavigationRef.current = { to, options };
      const formElement = document.getElementById(
        "lead-form",
      ) as HTMLFormElement | null;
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
      releaseAndNavigate("/organization/leads?status=all", options);
      // Return true to signal that navigation was handled, so guard doesn't call window.history.back()
      return true;
    },
    beforeUnload: true,
  });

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

    // Early return if user context is missing
    if (!me?.id) {
      setErrors({
        company:
          "Please log in to create leads. Your session may have expired.",
      });
      await Swal.fire({
        title: "Session Expired",
        text: "Please log in to create leads. Your session may have expired.",
        icon: "error",
        confirmButtonText: "OK",
      });
      return;
    }

    // For administrators, organization_id can be null
    // For other roles, organization_id is required
    if (me.role !== "administrator" && !me.organization_id) {
      setErrors({
        company:
          "Your account is not associated with an organization. Please contact your administrator.",
      });
      await Swal.fire({
        title: "Organization Required",
        text: "Your account is not associated with an organization. Please contact your administrator.",
        icon: "error",
        confirmButtonText: "OK",
      });
      return;
    }

    setIsSubmitting(true);
    setErrors({});

    try {
      const organizationId =
        me.role === "organization" ? me.id : me.organization_id;

      const payload: LeadInsert = {
        id: form.id || `zcrm_${Date.now()}`,
        title: form.title || null,
        first_name: form.firstName || null,
        last_name: form.lastName || null,
        full_name:
          form.fullName ||
          (form.lastName
            ? `${form.firstName} ${form.lastName}`.trim()
            : form.firstName.trim()) ||
          null,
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
        priority:
          (form.priority as Database["public"]["Enums"]["crm_lead_priority"]) ||
          "Normal",
        private: false,
        web_page: form.webPage || null,
        email_opt_out: false,
        salutation: form.salutation || null,
        lead_source: form.leadSource || null,
        status: form.status || "Not Contacted",
        industry: form.industry || null,
        skype_id: form.skypeId || null,
        secondary_email: form.secondaryEmail || null,
        twitter: form.twitter || null,
        mobile: form.mobile || null,
        website: form.website || null,
        description: form.description || null,
        organization_id: organizationId || null,
        assigned_to:
          shouldAutoAssignLeadToCreator(hasPermission, me) && me ? me.id : null,
      };

      const headers = getAuthHeaders();

      // Verify we have a valid auth token before making the request
      if (!headers["Authorization"]) {
        setIsSubmitting(false);
        setErrors({
          company: "Your session has expired. Please log in again.",
        });
        await Swal.fire({
          title: "Session Expired",
          text: "Your authentication token is missing. Please log in again.",
          icon: "error",
          confirmButtonText: "OK",
        });
        return;
      }

      // Convert payload to expected backend structure
      const backendPayload = {
        name: payload.full_name || payload.first_name,
        ...payload,
      };

      const createResponse = await fetch(`${API_BASE_URL}/api/leads`, {
        method: "POST",
        headers,
        body: JSON.stringify(backendPayload),
      });

      const responseData = await createResponse.json();

      if (!createResponse.ok || !responseData.success) {
        const errorMsg = responseData.error || "Failed to create lead";
        console.error("Error creating lead:", errorMsg);
        setIsSubmitting(false);
        setErrors({ company: errorMsg });

        // If server indicates the lead already exists and is assigned,
        // show a friendly warning telling the user to contact their organization.
        if (/already assigned/i.test(errorMsg)) {
          await Swal.fire({
            title: "Already Assigned",
            text: "This lead is already assigned to another agent. Please contact your organization for assistance.",
            icon: "warning",
            confirmButtonText: "OK",
          });
          return;
        }

        // Generic error fallback
        await Swal.fire({
          title: "Error Creating Lead",
          text: errorMsg,
          icon: "error",
          confirmButtonText: "OK",
        });
        return;
      }

      const insertedLead = responseData.lead;

      if (!insertedLead) {
        setIsSubmitting(false);
        setErrors({
          company:
            "Lead was created but no data was returned. Please refresh the page.",
        });
        await Swal.fire({
          title: "Warning",
          text: "Lead was created but no data was returned. Please refresh the page.",
          icon: "warning",
          confirmButtonText: "OK",
        });
        return;
      }

      // Success: reset form and clear errors immediately for instant feedback
      setForm(defaultState);
      setErrors({});
      setFormSubmitted(true); // Mark form as submitted to prevent navigation blocking
      setIsFormActive(false);
      setHasUserInteracted(false);

      // Reset submitting state immediately
      setIsSubmitting(false);

      // Show success popup and then redirect
      await Swal.fire({
        title: "Success!",
        text: "Lead saved successfully",
        icon: "success",
        timer: 2000,
        showConfirmButton: false,
      });

      // Log activity for Audit Trail
      if (typeof logActivity === "function") {
        const leadName =
          insertedLead.full_name ||
          `${insertedLead.first_name || ""} ${insertedLead.last_name || ""}`.trim() ||
          "Unknown Lead";
        logActivity("lead_created", "action", {
          lead_id: insertedLead.id,
          lead_name: leadName,
          company: insertedLead.company,
        });
      }

      const pendingNavigation = pendingNavigationRef.current;
      if (pendingNavigation) {
        pendingNavigationRef.current = null;
        releaseAndNavigate(pendingNavigation.to, pendingNavigation.options);
      } else {
        releaseAndNavigate("/leads?status=all");
      }

      // Send notification and create timeline event asynchronously in background (non-blocking)
      if (insertedLead && me) {
        const orgId = me.role === "organization" ? me.id : me.organization_id;
        if (orgId) {
          const leadName =
            insertedLead.full_name ||
            `${insertedLead.first_name || ""} ${insertedLead.last_name || ""}`.trim() ||
            "Unknown Lead";

          // Send notification asynchronously without blocking
          sendNewLeadNotification({
            leadId: insertedLead.id,
            leadName: leadName,
            leadSource: insertedLead.lead_source || "Manual Entry",
            organizationId: orgId,
            organizationName: me.role === "organization" ? me.name : undefined,
            leadEmail: insertedLead.email,
            leadPhone: insertedLead.phone,
            leadCompany: insertedLead.company,
            createdByUserId: me.id,
            createdByUserName: me.name,
          }).catch((notificationError) => {
            console.error(
              "Error sending new lead notification:",
              notificationError,
            );
            // Don't show error to user - lead creation was successful
          });

          // Create timeline event asynchronously without blocking
          Promise.resolve()
            .then(async () => {
              try {
                const isAutoAssigned =
                  insertedLead.assigned_to === me.id &&
                  shouldAutoAssignLeadToCreator(hasPermission, me);
                const assignmentNote = isAutoAssigned
                  ? ` and automatically assigned to ${me.name}`
                  : "";
                await createAutoTimelineEvent({
                  leadId: insertedLead.id,
                  eventType: "assignment",
                  eventSubtype: insertedLead.assigned_to
                    ? "lead_assigned"
                    : undefined,
                  title: insertedLead.assigned_to
                    ? "Lead Created & Assigned"
                    : "Lead Created",
                  description: `New lead "${leadName}" was created${assignmentNote}${insertedLead.lead_source ? ` via ${insertedLead.lead_source}` : ""}`,
                  metadata: {
                    created_by: me.name,
                    assigned_to: insertedLead.assigned_to || null,
                    auto_assigned: isAutoAssigned,
                    lead_source: insertedLead.lead_source || "Manual Entry",
                    company: insertedLead.company || null,
                    email: insertedLead.email || null,
                    phone: insertedLead.phone || null,
                  },
                });
              } catch (timelineError) {
                console.error(
                  "Error creating timeline event for new lead:",
                  timelineError,
                );
                // Don't block lead creation if timeline event fails
              }
            })
            .catch((timelineError) => {
              console.error("Error in timeline event promise:", timelineError);
            });
        }
      }
    } catch (error) {
      // Handle unexpected errors
      console.error("Unexpected error creating lead:", error);
      const errorMessage =
        error instanceof Error ? error.message : "An unexpected error occurred";
      setIsSubmitting(false);
      setErrors({ company: errorMessage });

      await Swal.fire({
        title: "Error",
        text: errorMessage,
        icon: "error",
        confirmButtonText: "OK",
      });
    }
  };

  const handleCancel = () => {
    if (hasAnyInput) {
      void attemptNavigation("/leads");
    } else {
      handleFormReset();
      navigate("/leads");
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-2.5 p-3 sm:p-4">
      <PageHeader
        title="Create Lead"
        subtitle="Add a new lead to your CRM system"
        icon="fas fa-user-plus"
        onBack={() => void attemptNavigation("/leads?status=all")}
      />

      <EntryForm
        id="lead-form"
        onSubmit={handleSubmit}
        onCancel={handleCancel}
        aria-label="Create lead"
        noValidate
      >
        <EntrySection title="Basic Details" icon="fas fa-address-card">
          <EntryGrid columns={3}>
            <FormField label="Title" error={errors.title}>
              <Input
                value={form.title}
                onChange={(e) => {
                  const original = e.target.value;
                  const sanitized = sanitizeTitleInput(original);
                  updateField("title", sanitized);
                  const msg = validateTitleInput(
                    sanitized,
                    original,
                    MAX_TITLE_LENGTH,
                  );
                  setErrors((prev) => {
                    const next = { ...prev };
                    if (msg) next.title = msg;
                    else delete next.title;
                    return next;
                  });
                }}
                placeholder="e.g., CEO, Director, Manager"
                maxLength={MAX_TITLE_LENGTH}
                invalid={!!errors.title}
              />
            </FormField>

            <FormField label="Company" htmlFor="company" error={errors.company}>
              <Input
                id="company"
                value={form.company}
                onChange={(e) => {
                  const original = e.target.value;
                  const truncated = original.slice(0, MAX_COMPANY_LENGTH);
                  updateField("company", truncated);
                  const msg = validateCompanyInput(truncated, original);
                  setErrors((prev) => {
                    const next = { ...prev };
                    if (msg) next.company = msg;
                    else delete next.company;
                    return next;
                  });
                }}
                placeholder="Enter company name"
                maxLength={MAX_COMPANY_LENGTH}
                invalid={!!errors.company}
              />
            </FormField>
            <FormField label="Salutation">
              <Select
                value={form.salutation}
                onChange={(e) =>
                  updateField("salutation", e.target.value)
                }
              >
                <option value=""></option>
                <option>Mr.</option>
                <option>Ms.</option>
                <option>Mrs.</option>
                <option>Dr.</option>
              </Select>
            </FormField>
            <FormField
              label="First Name"
              required
              error={errors.firstName}
            >
              <Input
                value={form.firstName}
                onChange={(e) => {
                  const original = e.target.value;
                  const sanitized = sanitizeNameInput(original);
                  updateField("firstName", sanitized);
                  const nameError = validateNameInput(
                    sanitized,
                    original,
                  );
                  setErrors((prev) => {
                    const next = { ...prev };
                    if (nameError) next.firstName = nameError;
                    else delete next.firstName;
                    return next;
                  });
                }}
                maxLength={MAX_NAME_LENGTH}
                placeholder="Enter first name"
                required
                invalid={!!errors.firstName}
              />
            </FormField>

            <FormField label="Last Name" error={errors.lastName}>
              <Input
                value={form.lastName}
                onChange={(e) => {
                  const original = e.target.value;
                  const sanitized = sanitizeNameInput(original);
                  updateField("lastName", sanitized);
                  const nameError = validateNameInput(
                    sanitized,
                    original,
                  );
                  setErrors((prev) => {
                    const next = { ...prev };
                    if (nameError) next.lastName = nameError;
                    else delete next.lastName;
                    return next;
                  });
                }}
                maxLength={MAX_NAME_LENGTH}
                placeholder="Enter last name"
                invalid={Boolean(errors.lastName)}
              />
            </FormField>

            <FormField label="Full Name">
              <Input
                value={form.fullName}
                readOnly
                disabled
                placeholder="Auto-generated from first + last name"
              />
            </FormField>

            <FormField label="Date of Birth" error={errors.dateOfBirth}>
              <Input
                type="date"
                value={form.dateOfBirth}
                onChange={(e) => updateField("dateOfBirth", e.target.value)}
                max={maxDateOfBirth}
                invalid={!!errors.dateOfBirth}
              />
            </FormField>
          </EntryGrid>
        </EntrySection>

        <EntrySection title="Contact Information" icon="fas fa-phone">
          <EntryGrid columns={3}>
            <FormField label="Email" error={errors.email}>
              <Input
                type="email"
                value={form.email}
                onChange={(e) =>
                  updateField(
                    "email",
                    e.target.value.slice(0, MAX_EMAIL_LENGTH),
                  )
                }
                onBlur={handleEmailBlur}
                maxLength={MAX_EMAIL_LENGTH}
                placeholder="e.g., john.doe@example.com"
                invalid={Boolean(errors.email)}
              />
            </FormField>

            <FormField label="Mobile" required error={errors.phone}>
              <Input
                type="tel"
                value={
                  form.phone.startsWith("+91")
                    ? form.phone.substring(3)
                    : form.phone.replace(/\D/g, "")
                }
                onChange={handlePhoneChange}
                onBlur={handlePhoneBlur}
                maxLength={10}
                placeholder="9876543210"
                invalid={Boolean(errors.phone)}
                prefix="+91"
              />
            </FormField>

            <FormField label="Alternate Number" error={errors.mobile}>
              <Input
                type="tel"
                value={
                  form.mobile.startsWith("+91")
                    ? form.mobile.substring(3)
                    : form.mobile.replace(/\D/g, "")
                }
                onChange={handleMobileChange}
                maxLength={10}
                placeholder="Enter mobile number"
                invalid={Boolean(errors.mobile)}
                prefix="+91"
              />
            </FormField>

            <FormField label="Fax">
              <Input
                type="tel"
                value={form.fax}
                onChange={(e) =>
                  updateField("fax", sanitizeFaxInput(e.target.value))
                }
                placeholder="e.g., +1234567890"
                maxLength={15}
              />
            </FormField>

            <FormField label="Secondary Email" error={errors.secondaryEmail}>
              <Input
                type="email"
                value={form.secondaryEmail}
                onChange={(e) =>
                  updateField(
                    "secondaryEmail",
                    e.target.value.slice(0, MAX_EMAIL_LENGTH),
                  )
                }
                placeholder="e.g., alternate@example.com"
                maxLength={MAX_EMAIL_LENGTH}
                invalid={!!errors.secondaryEmail}
              />
            </FormField>

            <FormField label="WhatsApp No.">
              <Input
                type="tel"
                value={
                  form.skypeId.startsWith("+91")
                    ? form.skypeId.substring(3)
                    : form.skypeId.replace(/\D/g, "")
                }
                onChange={handleWhatsAppChange}
                maxLength={10}
                placeholder="9876543210"
                prefix="+91"
              />
            </FormField>

            <FormField label="Twitter">
              <Input
                value={form.twitter}
                onChange={(e) =>
                  updateField("twitter", e.target.value.slice(0, 15))
                }
                placeholder="@username"
                maxLength={15}
                invalid={!!errors.twitter}
              />
            </FormField>
          </EntryGrid>
        </EntrySection>

        <EntrySection title="Address Information" icon="fas fa-map-marker-alt">
          <EntryGrid columns={3}>
            <FormField
              label="Street"
              error={errors.street}
              className="md:col-span-full"
            >
              <Input
                value={form.street}
                onChange={(e) =>
                  updateField(
                    "street",
                    sanitizeAlphaNumericInput(e.target.value).slice(
                      0,
                      MAX_ADDRESS_LENGTH,
                    ),
                  )
                }
                placeholder="Enter street address"
                maxLength={MAX_ADDRESS_LENGTH}
                invalid={!!errors.street}
              />
            </FormField>

            <FormField label="City" error={errors.city}>
              <Input
                value={form.city}
                onChange={(e) =>
                  updateField(
                    "city",
                    sanitizeAlphaInput(e.target.value).slice(
                      0,
                      MAX_GENERAL_TEXT_LENGTH,
                    ),
                  )
                }
                placeholder="Enter city name"
                invalid={!!errors.city}
              />
            </FormField>

            <FormField label="State" error={errors.state}>
              <Input
                value={form.state}
                onChange={(e) =>
                  updateField(
                    "state",
                    sanitizeAlphaInput(e.target.value).slice(
                      0,
                      MAX_GENERAL_TEXT_LENGTH,
                    ),
                  )
                }
                placeholder="Enter state or province"
                invalid={!!errors.state}
              />
            </FormField>

            <FormField label="Postal Code" error={errors.postalCode}>
              <Input
                value={form.postalCode}
                onChange={(e) =>
                  updateField(
                    "postalCode",
                    sanitizePostalCodeInput(e.target.value),
                  )
                }
                placeholder="Enter postal/zip code"
                invalid={!!errors.postalCode}
              />
            </FormField>

            <FormField label="Country" error={errors.country}>
              <Input
                value={form.country}
                onChange={(e) =>
                  updateField(
                    "country",
                    sanitizeAlphaInput(e.target.value).slice(
                      0,
                      MAX_GENERAL_TEXT_LENGTH,
                    ),
                  )
                }
                placeholder="Enter country name"
                invalid={!!errors.country}
              />
            </FormField>
          </EntryGrid>
        </EntrySection>

        <EntrySection title="Lead Information" icon="fas fa-briefcase">
          <EntryGrid columns={3}>
            <FormField label="Lead Source" required error={errors.leadSource}>
              <Select
                value={form.leadSource}
                onChange={(e) => updateField("leadSource", e.target.value)}
                required
                invalid={!!errors.leadSource}
              >
                <option value="">Select Lead Source...</option>
                {leadSourceOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Industry" className="relative">
              <Select
                value={form.industry}
                onChange={(e) => updateField("industry", e.target.value)}
              >
                {industryOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Priority">
              <Select
                value={form.priority}
                onChange={(e) => updateField("priority", e.target.value)}
              >
                {priorityOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Select>
            </FormField>
          </EntryGrid>
        </EntrySection>

        <EntrySection title="Description" icon="fas fa-align-left">
          <div className="space-y-2 px-3 py-2">
            <FormField label="Description" htmlFor="description" error={errors.description}>
              <Textarea
                id="description"
                value={form.description}
                onChange={(e) => updateField("description", e.target.value)}
                rows={3}
                placeholder="Enter additional notes or details about the lead... (Minimum 20 characters)"
                maxLength={MAX_GENERAL_TEXT_LENGTH}
                invalid={!!errors.description}
              />
              <div className="mt-0.5 flex items-center justify-between text-[11px]">
                <span className="text-neutral-500">
                  Character count:{" "}
                  <span
                    className={`font-semibold ${
                      countCharacters(form.description) < 20
                        ? "text-error"
                        : "text-neutral-700"
                    }`}
                  >
                    {countCharacters(form.description)}
                  </span>
                </span>
                {countCharacters(form.description) < 20 &&
                  countCharacters(form.description) > 0 &&
                  !errors.description && (
                    <span className="text-error font-medium">
                      Minimum 20 characters required
                    </span>
                  )}
              </div>
            </FormField>
          </div>
        </EntrySection>

        <FormActions
          formId="lead-form"
          submitLabel="Save Lead"
          onCancel={handleCancel}
          saving={isSubmitting}
          disabled={profileLoading}
        />
      </EntryForm>
    </div>
  );
};

export default LeadForm;
