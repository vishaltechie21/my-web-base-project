import React, { useState, useRef, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
  TouchableWithoutFeedback,
} from "react-native";
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from "@expo/vector-icons";
import { validators, ValidatorName } from "./validators";
import { useTheme } from "../../context/ThemeContext";

/* ================= TYPES ================= */

export type InputType =
  | "text"
  | "email"
  | "phone"
  | "whatsapp"
  | "number"
  | "password"
  | "confirmPassword"
  | "otp"
  | "select"
  | "file"
  | "pan"
  | "aadhaar"
  | "gst"
  | "date"
  | "city"
  | "state"
  | "pincode"
  | "bankAccount"
  | "ifsc"
  | "currentAddress";

type Props = {
  label: string;
  value?: string;
  onChange?: (val: string) => void;
  type?: InputType;
  rules?: ValidatorName[];
  maxLength?: number;

  /* confirm password support */
  compareWith?: string;
  compareLabel?: string;

  /* External error control */
  error?: string;
};

/* ================= META ================= */

const META: Record<
  InputType,
  { icon: keyof typeof Ionicons.glyphMap; placeholder: string }
> = {
  text: { icon: "person-outline", placeholder: "Enter full name" },
  email: { icon: "mail-outline", placeholder: "Enter email address" },
  phone: { icon: "call-outline", placeholder: "Enter mobile number" },
  whatsapp: { icon: "logo-whatsapp", placeholder: "Enter WhatsApp number" },
  number: { icon: "keypad-outline", placeholder: "Enter number" },
  password: { icon: "lock-closed-outline", placeholder: "Enter password" },
  confirmPassword: {
    icon: "lock-closed-outline",
    placeholder: "Confirm password",
  },
  otp: { icon: "key-outline", placeholder: "******" },
  select: { icon: "chevron-down-outline", placeholder: "Select option" },
  file: { icon: "cloud-upload-outline", placeholder: "Upload document" },
  pan: { icon: "card-outline", placeholder: "ABCDE1234F" },
  aadhaar: { icon: "finger-print-outline", placeholder: "Enter Aadhaar number" },
  gst: { icon: "document-text-outline", placeholder: "22ABCDE1234F1Z5" },
  date: { icon: "calendar-outline", placeholder: "Select date" },
  city: { icon: "location-outline", placeholder: "City" },
  state: { icon: "map-outline", placeholder: "State" },
  pincode: { icon: "pin-outline", placeholder: "Pincode" },
  bankAccount: { icon: "card-outline", placeholder: "Bank account number" },
  ifsc: { icon: "business-outline", placeholder: "IFSC code" },
  currentAddress: {
    icon: "home-outline",
    placeholder: "Current address",
  },
};

/* ================= COMPONENT ================= */

export default function AppInput({
  label,
  value = "",
  onChange,
  type = "text",
  rules = [],
  maxLength,
  compareWith,
  compareLabel,
  error: paramsError,
}: Props) {
  const { colors, theme } = useTheme();
  const [secure, setSecure] = useState(type === "password" || type === "otp");
  const [focused, setFocused] = useState(false);
  const [internalError, setInternalError] = useState<string>();
  const [warning, setWarning] = useState<string>();
  const [showDatePicker, setShowDatePicker] = useState(false);
  const inputRef = useRef<TextInput>(null);

  const meta = META[type];

  const error = paramsError || internalError;

  /* ================= KEYBOARD ================= */

  const keyboardType =
    type === "email"
      ? "email-address"
      : [
        "phone",
        "whatsapp",
        "number",
        "otp",
        "aadhaar",
        "pincode",
        "bankAccount",
      ].includes(type)
        ? "number-pad"
        : "default";

  /* ================= NORMALIZE ================= */

  const normalize = (val: string) => {
    if (["pan", "gst", "ifsc"].includes(type)) {
      return val.toUpperCase().replace(/[^A-Z0-9]/g, "");
    }
    if (
      [
        "phone",
        "whatsapp",
        "otp",
        "aadhaar",
        "pincode",
        "bankAccount",
        "number",
      ].includes(type)
    ) {
      return val.replace(/[^0-9]/g, "");
    }
    return val;
  };

  /* ================= VALIDATE ================= */

  const validate = (val: string) => {
    for (let rule of rules) {
      const res = validators[rule](val);
      if (res?.error) {
        setInternalError(res.error);
        setWarning(undefined);
        return;
      }
      if (res?.warning) setWarning(res.warning);
    }

    /* confirm password match */
    if (type === "confirmPassword" && compareWith !== undefined) {
      if (val !== compareWith) {
        setInternalError(`${compareLabel || "Password"} does not match`);
        return;
      }
    }

    setInternalError(undefined);
  };

  /* ================= STYLES ================= */
  const styles = useMemo(() => StyleSheet.create({
    wrapper: {
      marginBottom: 20,
    },
    label: {
      fontSize: 13,
      color: colors.subText,
      fontWeight: "500",
    },
    labelRow: {
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        marginBottom: 6,
    },
    charCount: {
        fontSize: 11,
        color: colors.subText,
        opacity: 0.7,
    },
    inputRow: {
      flexDirection: "row",
      alignItems: "center",
      height: 56,
      paddingHorizontal: 16,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 16,
      backgroundColor: theme === 'dark' ? colors.inputBackground || '#1E293B' : colors.white,
    },
    focused: {
      borderColor: colors.primary,
      ...Platform.select({
        ios: {
          shadowColor: colors.primary,
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.15,
          shadowRadius: 6,
        },
        android: {
          elevation: 2,
        },
      }),
    },
    input: {
      flex: 1,
      marginLeft: 12,
      fontSize: 15,
      color: colors.text,
      backgroundColor: 'transparent',
      minHeight: 40,
      paddingVertical: 0,
      textAlignVertical: 'center', // Android
    },
    errorBorder: {
      borderColor: colors.error,
    },
    error: {
      color: colors.error,
      fontSize: 12,
      marginTop: 6,
    },
    warning: {
      color: colors.warning,
      fontSize: 12,
      marginTop: 6,
    },
  }), [colors, theme]);

  return (
    <View style={styles.wrapper}>
      <View style={styles.labelRow}>
        <Text style={styles.label}>{label}</Text>
        {!!maxLength && <Text style={styles.charCount}>{value.length}/{maxLength}</Text>}
      </View>

      <TouchableWithoutFeedback onPress={() => {
        if (type === 'date') {
          setShowDatePicker(true);
        } else {
          inputRef.current?.focus();
        }
      }}>
        <View
          style={[
            styles.inputRow,
            focused && styles.focused,
            error && styles.errorBorder,
          ]}
        >
          <Ionicons
            name={meta.icon}
            size={20}
            color={focused ? colors.primary : colors.subText}
            pointerEvents="none"
          />

          <TextInput
            ref={inputRef}
            value={value}
            onChangeText={(v) => {
              const val = normalize(v);
              onChange?.(val);
              validate(val);
            }}
            onFocus={() => {
              setFocused(true);
            }}
            onBlur={() => {
              setFocused(false);
              setTimeout(() => validate(value), 100);
            }}
            placeholder={meta.placeholder}
            placeholderTextColor={colors.subText || '#999'}
            keyboardType={keyboardType}
            secureTextEntry={type === "otp" ? true : secure}
            maxLength={maxLength}
            autoCapitalize={
              ["pan", "gst", "ifsc"].includes(type)
                ? "characters"
                : "none"
            }
            autoCorrect={false}
            autoComplete="off"
            textContentType="none"
            editable={true}
            selectTextOnFocus={false}
            caretHidden={false}
            {...(Platform.OS === 'android' && {
              cursorColor: colors.primary,
              underlineColorAndroid: 'transparent',
            })}
            {...(Platform.OS === 'ios' && {
              cursorColor: colors.primary,
            })}
            selectionColor={colors.accent || colors.primary}
            style={styles.input}
          />

          {/* PASSWORD EYE TOGGLE */}
          {type === "password" && (
            <TouchableOpacity onPress={() => setSecure(!secure)}>
              <Ionicons
                name={secure ? "eye-off-outline" : "eye-outline"}
                size={20}
                color={colors.info}
              />
            </TouchableOpacity>
          )}
        </View>
      </TouchableWithoutFeedback>

      {/* DATE PICKER */}
      {type === "date" && showDatePicker && (
        <DateTimePicker
          value={value ? new Date(value) : new Date()}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          maximumDate={new Date()} // Prevent future dates
          onChange={(event, selectedDate) => {
            // On Android, the event can be 'dismissed' (when touching outside)
            // or 'set' (when OK is clicked) - for 'set', selectedDate is relevant.
            // On iOS, it changes instantly as user scrolls.
            if (Platform.OS === 'android') {
              setShowDatePicker(false);
            }
            if (selectedDate && event.type !== 'dismissed') {
              const dateString = selectedDate.toISOString().split('T')[0];
              onChange?.(dateString);
              validate(dateString);
            }
          }}
        />
      )
      }

      {!!warning && <Text style={styles.warning}>{warning}</Text>}
      {!!error && <Text style={styles.error}>{error}</Text>}
    </View >
  );
}
