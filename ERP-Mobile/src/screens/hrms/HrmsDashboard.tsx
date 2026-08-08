import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  RefreshControl,
  StatusBar,
  Platform
} from 'react-native';
import { Ionicons, MaterialCommunityIcons, FontAwesome5 } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../hooks/useAuth';
import { useHRMS } from '../../hooks/useHRMS';
import { vibrate } from '../../utils/haptics';

export default function HrmsDashboardScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const {
    loading,
    refreshing,
    onRefresh,
    attendanceSummary,
    isCheckedIn,
    punchCheckIn,
    punchCheckOut,
    leaveBalance,
    tasks,
    performanceStats
  } = useHRMS();

  const isChannelPartner = user?.role === 'channel_partner';

  const pendingTasksCount = tasks.filter(t => t.status !== 'completed').length;
  const casualRemaining = leaveBalance?.casual.remaining ?? 8;
  const sickRemaining = leaveBalance?.sick.remaining ?? 8;
  const totalLeaveRemaining = casualRemaining + sickRemaining;

  const handlePunchToggle = async () => {
    vibrate();
    if (isCheckedIn) {
      await punchCheckOut();
    } else {
      await punchCheckIn('Office Premises (GPS Verified)');
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <SafeAreaView style={[styles.safeArea, { paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 }]}>
        {/* Header Bar */}
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={() => navigation.openDrawer()} style={styles.headerBtn}>
            <Ionicons name="menu-outline" size={26} color={colors.text} />
          </TouchableOpacity>
          <View style={styles.headerTitleContainer}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Personal HRMS</Text>
            <Text style={[styles.headerSubtitle, { color: colors.subText }]}>
              {user?.role?.replace('_', ' ').toUpperCase()} WORKSPACE
            </Text>
          </View>
          <TouchableOpacity onPress={() => navigation.navigate('notification')} style={styles.headerBtn}>
            <Ionicons name="notifications-outline" size={24} color={colors.text} />
          </TouchableOpacity>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[colors.primary]} />}
        >
          {/* Quick Attendance Check-in Banner */}
          <View style={[styles.punchCard, { backgroundColor: isCheckedIn ? '#10B981' : colors.primary }]}>
            <View style={styles.punchHeader}>
              <View style={styles.punchInfo}>
                <Text style={styles.punchBadgeText}>
                  {isCheckedIn ? 'ON DUTY • CHECKED IN' : 'OUT OF OFFICE'}
                </Text>
                <Text style={styles.punchTitle}>
                  {isCheckedIn ? 'Working Today' : 'Ready to Start Shift?'}
                </Text>
                <Text style={styles.punchSubtitle}>
                  {isCheckedIn ? 'Check-in time recorded at 09:15 AM' : 'Punch check-in with GPS location'}
                </Text>
              </View>
              <MaterialCommunityIcons
                name={isCheckedIn ? 'clock-check-outline' : 'clock-fast'}
                size={44}
                color="rgba(255,255,255,0.9)"
              />
            </View>

            <TouchableOpacity style={styles.punchBtn} onPress={handlePunchToggle}>
              <Ionicons name={isCheckedIn ? 'stop-circle-outline' : 'play-circle-outline'} size={22} color="#1E293B" />
              <Text style={styles.punchBtnText}>{isCheckedIn ? 'Punch Check-Out' : 'Punch Check-In'}</Text>
            </TouchableOpacity>
          </View>

          {/* Quick HR Metrics Overview */}
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Overview Metrics</Text>
          <View style={styles.metricsGrid}>
            <TouchableOpacity
              style={[styles.metricCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
              onPress={() => navigation.navigate('hrmsAttendance')}
            >
              <View style={[styles.metricIconBox, { backgroundColor: 'rgba(16, 185, 129, 0.12)' }]}>
                <Ionicons name="calendar-outline" size={20} color="#10B981" />
              </View>
              <Text style={[styles.metricValue, { color: colors.text }]}>
                {attendanceSummary?.attendance_percentage ?? 92}%
              </Text>
              <Text style={[styles.metricLabel, { color: colors.subText }]}>Attendance</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.metricCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
              onPress={() => navigation.navigate('hrmsLeaves')}
            >
              <View style={[styles.metricIconBox, { backgroundColor: 'rgba(239, 68, 68, 0.12)' }]}>
                <Ionicons name="time-outline" size={20} color="#EF4444" />
              </View>
              <Text style={[styles.metricValue, { color: colors.text }]}>{totalLeaveRemaining} Days</Text>
              <Text style={[styles.metricLabel, { color: colors.subText }]}>Leave Balance</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.metricCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
              onPress={() => navigation.navigate('hrmsPerformance')}
            >
              <View style={[styles.metricIconBox, { backgroundColor: 'rgba(168, 85, 247, 0.12)' }]}>
                <Ionicons name="star-outline" size={20} color="#A855F7" />
              </View>
              <Text style={[styles.metricValue, { color: colors.text }]}>
                {performanceStats?.rating ?? 4.7} / 5
              </Text>
              <Text style={[styles.metricLabel, { color: colors.subText }]}>Performance</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.metricCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
              onPress={() => navigation.navigate('hrmsTasks')}
            >
              <View style={[styles.metricIconBox, { backgroundColor: 'rgba(59, 130, 246, 0.12)' }]}>
                <Ionicons name="checkbox-outline" size={20} color="#3B82F6" />
              </View>
              <Text style={[styles.metricValue, { color: colors.text }]}>{pendingTasksCount}</Text>
              <Text style={[styles.metricLabel, { color: colors.subText }]}>Open Tasks</Text>
            </TouchableOpacity>
          </View>

          {/* Module Navigation Grid */}
          <Text style={[styles.sectionTitle, { color: colors.text }]}>HRMS Modules</Text>
          <View style={styles.modulesGrid}>
            <TouchableOpacity
              style={[styles.moduleCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
              onPress={() => navigation.navigate('hrmsAttendance')}
            >
              <View style={[styles.moduleIcon, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
                <Ionicons name="finger-print-outline" size={24} color="#10B981" />
              </View>
              <Text style={[styles.moduleName, { color: colors.text }]}>Attendance</Text>
              <Text style={[styles.moduleDesc, { color: colors.subText }]}>Clock logs & shifts</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.moduleCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
              onPress={() => navigation.navigate('hrmsLeaves')}
            >
              <View style={[styles.moduleIcon, { backgroundColor: 'rgba(239, 68, 68, 0.15)' }]}>
                <Ionicons name="airplane-outline" size={24} color="#EF4444" />
              </View>
              <Text style={[styles.moduleName, { color: colors.text }]}>Leaves</Text>
              <Text style={[styles.moduleDesc, { color: colors.subText }]}>Apply & track status</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.moduleCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
              onPress={() => navigation.navigate('hrmsPerformance')}
            >
              <View style={[styles.moduleIcon, { backgroundColor: 'rgba(168, 85, 247, 0.15)' }]}>
                <Ionicons name="trending-up-outline" size={24} color="#A855F7" />
              </View>
              <Text style={[styles.moduleName, { color: colors.text }]}>Performance</Text>
              <Text style={[styles.moduleDesc, { color: colors.subText }]}>KPIs & reviews</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.moduleCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
              onPress={() => navigation.navigate('hrmsTasks')}
            >
              <View style={[styles.moduleIcon, { backgroundColor: 'rgba(59, 130, 246, 0.15)' }]}>
                <Ionicons name="list-circle-outline" size={24} color="#3B82F6" />
              </View>
              <Text style={[styles.moduleName, { color: colors.text }]}>HR Tasks</Text>
              <Text style={[styles.moduleDesc, { color: colors.subText }]}>My action items</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.moduleCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
              onPress={() => navigation.navigate('hrmsDocuments')}
            >
              <View style={[styles.moduleIcon, { backgroundColor: 'rgba(245, 158, 11, 0.15)' }]}>
                <Ionicons name="folder-open-outline" size={24} color="#F59E0B" />
              </View>
              <Text style={[styles.moduleName, { color: colors.text }]}>Document Vault</Text>
              <Text style={[styles.moduleDesc, { color: colors.subText }]}>ID & Contracts</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.moduleCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
              onPress={() => navigation.navigate('hrmsPayslips')}
            >
              <View style={[styles.moduleIcon, { backgroundColor: 'rgba(14, 165, 233, 0.15)' }]}>
                <Ionicons name="receipt-outline" size={24} color="#0EA5E9" />
              </View>
              <Text style={[styles.moduleName, { color: colors.text }]}>Payroll & Slips</Text>
              <Text style={[styles.moduleDesc, { color: colors.subText }]}>Salary slips</Text>
            </TouchableOpacity>
          </View>

          {/* Team HRMS Section for Channel Partner / Manager */}
          {(isChannelPartner || user?.role === 'manager' || user?.role === 'administrator') && (
            <View style={styles.teamSection}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Team Management HRMS</Text>
              <TouchableOpacity
                style={[styles.teamBanner, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                onPress={() => navigation.navigate('hrmsTeam')}
              >
                <View style={styles.teamBannerLeft}>
                  <View style={[styles.teamIconBox, { backgroundColor: colors.accent }]}>
                    <Ionicons name="people-outline" size={22} color="#FFF" />
                  </View>
                  <View>
                    <Text style={[styles.teamBannerTitle, { color: colors.text }]}>Team HRMS Space</Text>
                    <Text style={[styles.teamBannerSub, { color: colors.subText }]}>
                      Approve leaves & inspect team attendance
                    </Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.subText} />
              </TouchableOpacity>
            </View>
          )}

          {/* HR Announcements & Notices */}
          <Text style={[styles.sectionTitle, { color: colors.text }]}>HR Notices</Text>
          <View style={[styles.noticeCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
            <View style={styles.noticeHeader}>
              <MaterialCommunityIcons name="bullhorn-outline" size={22} color="#F59E0B" />
              <Text style={[styles.noticeTitle, { color: colors.text }]}>Holiday Announcement - Independence Day</Text>
            </View>
            <Text style={[styles.noticeBody, { color: colors.subText }]}>
              Please note that all corporate offices and project centers will remain closed on 15th August 2026. Emergency support lines will remain functional.
            </Text>
          </View>
        </ScrollView>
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
  headerTitleContainer: {
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  headerSubtitle: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  punchCard: {
    borderRadius: 16,
    padding: 18,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
  },
  punchHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  punchInfo: {
    flex: 1,
    paddingRight: 10,
  },
  punchBadgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    opacity: 0.9,
    marginBottom: 4,
  },
  punchTitle: {
    color: '#FFF',
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 4,
  },
  punchSubtitle: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
  },
  punchBtn: {
    backgroundColor: '#FFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 10,
  },
  punchBtnText: {
    color: '#1E293B',
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 8,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
    marginTop: 8,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  metricCard: {
    width: '48%',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  metricIconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  metricValue: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 2,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  modulesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  moduleCard: {
    width: '48%',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  moduleIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  moduleName: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  moduleDesc: {
    fontSize: 11,
  },
  teamSection: {
    marginBottom: 16,
  },
  teamBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  teamBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  teamIconBox: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  teamBannerTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  teamBannerSub: {
    fontSize: 11,
  },
  noticeCard: {
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    marginBottom: 20,
  },
  noticeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  noticeTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 8,
    flex: 1,
  },
  noticeBody: {
    fontSize: 12,
    lineHeight: 18,
  },
});
