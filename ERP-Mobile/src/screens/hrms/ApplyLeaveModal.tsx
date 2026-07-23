import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TextInput,
  ScrollView,
  Alert,
  Switch
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { vibrate } from '../../utils/haptics';
import type { LeaveType } from '../../types/hrms';

interface ApplyLeaveModalProps {
  visible: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    isHalfDay?: boolean;
    reason: string;
  }) => Promise<any>;
}

export default function ApplyLeaveModal({ visible, onClose, onSubmit }: ApplyLeaveModalProps) {
  const { colors } = useTheme();

  const [leaveType, setLeaveType] = useState<LeaveType>('casual');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!reason.trim()) {
      Alert.alert('Validation Error', 'Please enter a valid reason for your leave application.');
      return;
    }
    vibrate();
    setSubmitting(true);
    try {
      await onSubmit({
        leaveType,
        startDate,
        endDate,
        isHalfDay,
        reason: reason.trim()
      });
      Alert.alert('Leave Applied', 'Your leave request has been submitted successfully for approval.');
      onClose();
      setReason('');
    } catch (e) {
      Alert.alert('Error', 'Failed to submit leave request. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const leaveOptions: { type: LeaveType; label: string }[] = [
    { type: 'casual', label: 'Casual Leave (CL)' },
    { type: 'sick', label: 'Sick Leave (SL)' },
    { type: 'earned', label: 'Earned Leave (EL)' },
    { type: 'unpaid', label: 'Unpaid Leave (LWP)' }
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.container, { backgroundColor: colors.cardBackground }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.text }]}>Apply for Leave</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color={colors.text} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Leave Type Selector */}
            <Text style={[styles.label, { color: colors.subText }]}>Select Leave Type</Text>
            <View style={styles.typeGrid}>
              {leaveOptions.map((opt) => {
                const isSelected = leaveType === opt.type;
                return (
                  <TouchableOpacity
                    key={opt.type}
                    style={[
                      styles.typeBtn,
                      {
                        backgroundColor: isSelected ? colors.primary + '15' : colors.background,
                        borderColor: isSelected ? colors.primary : colors.border
                      }
                    ]}
                    onPress={() => {
                      vibrate();
                      setLeaveType(opt.type);
                    }}
                  >
                    <Text
                      style={[
                        styles.typeText,
                        { color: isSelected ? colors.primary : colors.text, fontWeight: isSelected ? '700' : '500' }
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Date Range Inputs */}
            <View style={styles.dateRow}>
              <View style={styles.dateCol}>
                <Text style={[styles.label, { color: colors.subText }]}>From Date (YYYY-MM-DD)</Text>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                  value={startDate}
                  onChangeText={setStartDate}
                />
              </View>

              <View style={styles.dateCol}>
                <Text style={[styles.label, { color: colors.subText }]}>To Date (YYYY-MM-DD)</Text>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                  value={endDate}
                  onChangeText={setEndDate}
                />
              </View>
            </View>

            {/* Half Day Toggle */}
            <View style={styles.toggleRow}>
              <Text style={[styles.toggleLabel, { color: colors.text }]}>Apply as Half Day</Text>
              <Switch
                value={isHalfDay}
                onValueChange={(val) => {
                  vibrate();
                  setIsHalfDay(val);
                }}
                trackColor={{ false: '#D1D1D6', true: colors.primary }}
              />
            </View>

            {/* Reason Input */}
            <Text style={[styles.label, { color: colors.subText }]}>Reason for Leave</Text>
            <TextInput
              style={[styles.textArea, { color: colors.text, borderColor: colors.border }]}
              placeholder="State reason clearly..."
              placeholderTextColor={colors.subText}
              multiline
              numberOfLines={4}
              value={reason}
              onChangeText={setReason}
            />

            <TouchableOpacity
              style={[styles.submitBtn, { backgroundColor: colors.primary }, submitting && { opacity: 0.7 }]}
              onPress={handleSubmit}
              disabled={submitting}
            >
              <Text style={styles.submitBtnText}>{submitting ? 'Submitting...' : 'Submit Application'}</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  container: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: '85%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 8,
    marginTop: 4,
  },
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  typeBtn: {
    width: '48%',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 10,
    alignItems: 'center',
  },
  typeText: {
    fontSize: 12,
  },
  dateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  dateCol: {
    width: '48%',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    fontSize: 13,
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    marginBottom: 12,
  },
  toggleLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  textArea: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    height: 90,
    textAlignVertical: 'top',
    fontSize: 13,
    marginBottom: 18,
  },
  submitBtn: {
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 10,
  },
  submitBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
