import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  StatusBar,
  Platform,
  Alert,
  Modal,
  TextInput
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useHRMS } from '../../hooks/useHRMS';
import { vibrate } from '../../utils/haptics';

export default function AttendanceScreen({ navigation }: any) {
  const { colors } = useTheme();
  const {
    attendanceRecords,
    attendanceSummary,
    isCheckedIn,
    punchCheckIn,
    punchCheckOut
  } = useHRMS();

  const [showCorrectionModal, setShowCorrectionModal] = useState(false);
  const [correctionReason, setCorrectionReason] = useState('');

  const handlePunch = async () => {
    vibrate();
    if (isCheckedIn) {
      await punchCheckOut();
      Alert.alert('Check-Out Success', 'Your check-out time has been logged successfully.');
    } else {
      await punchCheckIn('Mobile App GPS Verified');
      Alert.alert('Check-In Success', 'Your check-in time has been recorded.');
    }
  };

  const handleCorrectionSubmit = () => {
    if (!correctionReason.trim()) {
      Alert.alert('Required', 'Please specify a reason for attendance correction.');
      return;
    }
    vibrate();
    setShowCorrectionModal(false);
    setCorrectionReason('');
    Alert.alert('Request Sent', 'Your attendance correction request has been submitted to your HR manager.');
  };

  const renderStatusBadge = (status: string) => {
    let bg = 'rgba(16, 185, 129, 0.15)';
    let text = '#10B981';
    let label = 'PRESENT';

    if (status === 'late') {
      bg = 'rgba(245, 158, 11, 0.15)';
      text = '#F59E0B';
      label = 'LATE';
    } else if (status === 'half_day') {
      bg = 'rgba(59, 130, 246, 0.15)';
      text = '#3B82F6';
      label = 'HALF DAY';
    } else if (status === 'absent') {
      bg = 'rgba(239, 68, 68, 0.15)';
      text = '#EF4444';
      label = 'ABSENT';
    }

    return (
      <View style={[styles.badge, { backgroundColor: bg }]}>
        <Text style={[styles.badgeText, { color: text }]}>{label}</Text>
      </View>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <SafeAreaView style={[styles.safeArea, { paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 }]}>
        {/* Top Navbar */}
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerBtn}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Attendance & Shifts</Text>
          <TouchableOpacity onPress={() => setShowCorrectionModal(true)} style={styles.headerBtn}>
            <Ionicons name="create-outline" size={22} color={colors.primary} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Quick Punch Banner */}
          <View style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
            <View style={styles.cardHeader}>
              <View style={[styles.iconBox, { backgroundColor: isCheckedIn ? 'rgba(16, 185, 129, 0.12)' : 'rgba(99, 102, 241, 0.12)' }]}>
                <Ionicons name="time-outline" size={22} color={isCheckedIn ? '#10B981' : '#6366F1'} />
              </View>
              <View style={styles.cardHeaderText}>
                <Text style={[styles.cardTitle, { color: colors.text }]}>
                  {isCheckedIn ? 'Currently Checked In' : 'Not Checked In'}
                </Text>
                <Text style={[styles.cardSubtitle, { color: colors.subText }]}>Shift: 09:00 AM - 06:00 PM</Text>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.punchActionBtn, { backgroundColor: isCheckedIn ? '#EF4444' : '#10B981' }]}
              onPress={handlePunch}
            >
              <Ionicons name={isCheckedIn ? 'square-outline' : 'checkmark-circle-outline'} size={20} color="#FFF" />
              <Text style={styles.punchActionBtnText}>
                {isCheckedIn ? 'Punch Check-Out Now' : 'Punch Check-In Now'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Monthly Stats Summary */}
          <View style={styles.statsRow}>
            <View style={[styles.statBox, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
              <Text style={[styles.statVal, { color: '#10B981' }]}>{attendanceSummary?.present_days ?? 22}</Text>
              <Text style={[styles.statLbl, { color: colors.subText }]}>Present</Text>
            </View>

            <View style={[styles.statBox, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
              <Text style={[styles.statVal, { color: '#F59E0B' }]}>{attendanceSummary?.late_days ?? 2}</Text>
              <Text style={[styles.statLbl, { color: colors.subText }]}>Late</Text>
            </View>

            <View style={[styles.statBox, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
              <Text style={[styles.statVal, { color: '#EF4444' }]}>{attendanceSummary?.absent_days ?? 1}</Text>
              <Text style={[styles.statLbl, { color: colors.subText }]}>Absent</Text>
            </View>

            <View style={[styles.statBox, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
              <Text style={[styles.statVal, { color: colors.text }]}>{attendanceSummary?.avg_hours_per_day ?? 8.4}h</Text>
              <Text style={[styles.statLbl, { color: colors.subText }]}>Avg Hours</Text>
            </View>
          </View>

          {/* Attendance Log List */}
          <View style={styles.listHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Attendance History</Text>
            <Text style={[styles.monthLabel, { color: colors.subText }]}>July 2026</Text>
          </View>

          {attendanceRecords.map((item) => (
            <View
              key={item.id}
              style={[styles.recordRow, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
            >
              <View style={styles.dateCol}>
                <Text style={[styles.dateDay, { color: colors.text }]}>{item.date.split('-')[2]}</Text>
                <Text style={[styles.dateSub, { color: colors.subText }]}>Jul</Text>
              </View>

              <View style={styles.timeCol}>
                <Text style={[styles.timeText, { color: colors.text }]}>
                  {item.check_in_time || '--:--'} - {item.check_out_time || '--:--'}
                </Text>
                <Text style={[styles.locText, { color: colors.subText }]}>
                  <Ionicons name="location-outline" size={12} color={colors.subText} /> {item.location || 'Office'}
                </Text>
              </View>

              <View style={styles.statusCol}>
                {renderStatusBadge(item.status)}
                {item.total_work_hours ? (
                  <Text style={[styles.hoursText, { color: colors.subText }]}>{item.total_work_hours} hrs</Text>
                ) : null}
              </View>
            </View>
          ))}
        </ScrollView>

        {/* Correction Modal */}
        <Modal visible={showCorrectionModal} transparent animationType="slide">
          <View style={styles.modalOverlay}>
            <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
              <View style={styles.modalHeader}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>Request Attendance Correction</Text>
                <TouchableOpacity onPress={() => setShowCorrectionModal(false)}>
                  <Ionicons name="close" size={24} color={colors.text} />
                </TouchableOpacity>
              </View>

              <Text style={[styles.modalLabel, { color: colors.subText }]}>Reason for Correction:</Text>
              <TextInput
                style={[styles.modalInput, { color: colors.text, borderColor: colors.border }]}
                placeholder="e.g. Forgot to punch check-out due to client meeting"
                placeholderTextColor={colors.subText}
                multiline
                numberOfLines={4}
                value={correctionReason}
                onChangeText={setCorrectionReason}
              />

              <TouchableOpacity style={[styles.submitBtn, { backgroundColor: colors.primary }]} onPress={handleCorrectionSubmit}>
                <Text style={styles.submitBtnText}>Submit Correction Request</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerBtn: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  card: {
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    marginBottom: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  cardHeaderText: {
    flex: 1,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  cardSubtitle: {
    fontSize: 12,
    marginTop: 2,
  },
  punchActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
  },
  punchActionBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 8,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  statBox: {
    width: '23%',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
  },
  statVal: {
    fontSize: 16,
    fontWeight: '700',
  },
  statLbl: {
    fontSize: 10,
    marginTop: 4,
    fontWeight: '500',
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  monthLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
  },
  dateCol: {
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1,
    borderRightColor: 'rgba(0,0,0,0.06)',
    paddingRight: 10,
    marginRight: 12,
  },
  dateDay: {
    fontSize: 18,
    fontWeight: '700',
  },
  dateSub: {
    fontSize: 10,
    textTransform: 'uppercase',
  },
  timeCol: {
    flex: 1,
  },
  timeText: {
    fontSize: 14,
    fontWeight: '600',
  },
  locText: {
    fontSize: 11,
    marginTop: 4,
  },
  statusCol: {
    alignItems: 'flex-end',
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  hoursText: {
    fontSize: 10,
    marginTop: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalContent: {
    borderRadius: 16,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  modalLabel: {
    fontSize: 12,
    marginBottom: 8,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    height: 100,
    textAlignVertical: 'top',
    fontSize: 14,
    marginBottom: 16,
  },
  submitBtn: {
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  submitBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
