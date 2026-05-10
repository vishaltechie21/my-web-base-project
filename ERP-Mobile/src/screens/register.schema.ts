import { FormSchema } from "../components/form/useForm";

export const registerSchema: FormSchema = {
  name: {
    initialValue: "",
    rules: ["required", "name"],
  },

  dob: {
    initialValue: "",
    rules: ["required"],
  },

  gender: {
    initialValue: "",
    rules: ["required"],
  },

  phone: {
    initialValue: "",
    rules: ["required", "phone"],
  },

  whatsapp: {
    initialValue: "",
    rules: ["required", "whatsapp"],
  },

  email: {
    initialValue: "",
    rules: ["required", "email"],
  },

  address: {
    initialValue: "",
    rules: ["required", "currentAddress"],
  },

  city: {
    initialValue: "",
    rules: ["required"],
  },

  state: {
    initialValue: "",
    rules: ["required"],
  },

  pincode: {
    initialValue: "",
    rules: ["required", "pincode"],
  },

  panCard: {
    initialValue: "",
    rules: ["required", "pan"],
  },

  aadharCard: {
    initialValue: "",
    rules: ["required", "aadhaar"],
  },

  profilePic: {
    initialValue: "",
    rules: [],
  },

  bankName: {
    initialValue: "",
    rules: [],
  },

  accountNumber: {
    initialValue: "",
    rules: [],
  },

  ifsc: {
    initialValue: "",
    rules: [],
  },

  agentStatus: {
    initialValue: "",
    rules: ["required"],
  },

  password: {
    initialValue: "",
    rules: ["required", "password"],
  },

  confirmPassword: {
    initialValue: "",
    rules: ["required"],
  },
};
