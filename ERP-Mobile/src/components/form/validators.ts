/* ================= TYPES ================= */

export type ValidatorResult = {
  error?: string;
  warning?: string;
};

export type ValidatorName =
  | "required"
  | "name"
  | "email"
  | "phone"
  | "whatsapp"
  | "number"
  | "password"
  | "confirmPassword"
  | "otp"
  | "pan"
  | "aadhaar"
  | "gst"
  | "pincode"
  | "bankAccount"
  | "ifsc"
  | "currentAddress"
  | "date"
  | "title";

/* ================= VALIDATORS ================= */

export const validators: Record<
  ValidatorName,
  (value: string) => ValidatorResult
> = {
  /* ===== REQUIRED ===== */
  required: (value) => {
    if (!value || value.trim() === "") {
      return { error: "This field is required" };
    }
    return {};
  },

  /* ===== NAME ===== */
  name: (value) => {
    if (!value) return {};
    if (value.length > 30) {
      return { error: "Name cannot exceed 30 characters" };
    }
    if (!/^[A-Za-z\s]+$/.test(value)) {
      return { error: "Name can contain only letters" };
    }
    return {};
  },

  /* ===== TITLE ===== */
  title: (value) => {
    if (!value) return {};
    if (value.length > 50) {
      return { error: "Title cannot exceed 50 characters" };
    }
    if (!/^[A-Za-z\s]+$/.test(value)) {
      return { error: "Title can contain only letters" };
    }
    return {};
  },

  /* ===== DATE ===== */
  date: (value) => {
    if (!value) return {};
    const date = new Date(value);
    const today = new Date();
    // Reset time for comparison
    today.setHours(0, 0, 0, 0);
    date.setHours(0, 0, 0, 0);

    if (isNaN(date.getTime())) {
      return { error: "Invalid date" };
    }
    if (date > today) {
      return { error: "Date cannot be in the future" };
    }
    return {};
  },

  /* ===== EMAIL ===== */
  email: (value) => {
    if (!value) return {};
    if (value.length > 70) {
      return { error: "Email cannot exceed 70 characters" };
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      return { error: "Enter a valid email address" };
    }
    return {};
  },

  /* ===== PHONE ===== */
  phone: (value) => {
    if (!value) return {};
    if (!/^[0-9]{10}$/.test(value)) {
      return { error: "Enter a valid 10 digit mobile number" };
    }
    return {};
  },

  /* ===== WHATSAPP ===== */
  whatsapp: (value) => {
    if (!value) return {};
    if (!/^[0-9]{10}$/.test(value)) {
      return { error: "Enter a valid 10 digit WhatsApp number" };
    }
    return {};
  },

  /* ===== NUMBER ONLY ===== */
  number: (value) => {
    if (!value) return {};
    if (!/^\d+$/.test(value)) {
      return { error: "Only numbers are allowed" };
    }
    return {};
  },

  /* ===== STRONG PASSWORD ===== */
  password: (value) => {
    if (!value) return {};

    if (value.length < 8) {
      return { error: "Password must be at least 8 characters" };
    }

    if (!/[A-Z]/.test(value)) {
      return { error: "Add at least one uppercase letter" };
    }

    if (!/[a-z]/.test(value)) {
      return { error: "Add at least one lowercase letter" };
    }

    if (!/[0-9]/.test(value)) {
      return { error: "Add at least one number" };
    }

    if (!/[!@#$%^&*(),.?\":{}|<>]/.test(value)) {
      return { error: "Add at least one special character" };
    }

    if (/(1234|abcd|password|qwerty)/i.test(value)) {
      return { warning: "Avoid common password patterns" };
    }

    return {};
  },

  /* ===== CONFIRM PASSWORD ===== */
  confirmPassword: (value) => {
    if (!value) return {};

    if (value.length < 8) {
      return {
        error: "Confirm password must be at least 8 characters",
      };
    }

    return {};
  },

  /* ===== OTP ===== */
  otp: (value) => {
    if (!value) return {};
    if (!/^\d{4,6}$/.test(value)) {
      return { error: "Enter a valid OTP" };
    }
    return {};
  },

  /* ===== PAN ===== */
  // pan: (value) => {
  //   if (!value) return {};
  //   if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(value)) {
  //     return { error: "Invalid PAN format (ABCDE1234F)" };
  //   }
  //   return {};
  // },

pan: (value) => {
  if (!value) {
    return { error: "PAN is required" };
  }

  const pan = value.toUpperCase();

  if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
    return { error: "Invalid PAN format (ABCDE1234F)" };
  }

  return {};
},

  /* ===== AADHAAR ===== */
  // aadhaar: (value) => {
  //   if (!value) return {};
  //   if (!/^[0-9]{12}$/.test(value)) {
  //     return { error: "Aadhaar must be 12 digits" };
  //   }
  //   return {};
  // },
  
aadhaar: (value) => {
  if (!value) {
    return { error: "Aadhaar is required" };
  }

  const aadhaar = value.replace(/\s+/g, "");

  if (!/^[0-9]{12}$/.test(aadhaar)) {
    return { error: "Aadhaar must be a 12-digit number" };
  }

  return {};
},

  /* ===== GST ===== */
  gst: (value) => {
    if (!value) return {};
    if (
      !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(
        value
      )
    ) {
      return { error: "Invalid GST format" };
    }
    return {};
  },

  /* ===== PINCODE ===== */
  pincode: (value) => {
    if (!value) return {};
    if (!/^[0-9]{6}$/.test(value)) {
      return { error: "Pincode must be 6 digits" };
    }
    return {};
  },

  /* ===== BANK ACCOUNT ===== */
  bankAccount: (value) => {
    if (!value) return {};
    if (!/^[0-9]{9,18}$/.test(value)) {
      return {
        error: "Account number must be 9–18 digits",
      };
    }
    return {};
  },

  /* ===== IFSC ===== */
  ifsc: (value) => {
    if (!value) return {};
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(value)) {
      return { error: "Invalid IFSC code" };
    }
    return {};
  },

  /* ===== CURRENT ADDRESS ===== */
  currentAddress: (value) => {
    if (!value) return {};
    if (value.length < 5) {
      return { error: "Address is too short" };
    }
    if (value.length > 300) {
      return { error: "Address cannot exceed 300 characters" };
    }
    return {};
  },
};
