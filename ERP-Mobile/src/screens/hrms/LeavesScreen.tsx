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
  Alert
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../hooks/useAuth';
import { useHRMS } from '../../hooks/useHRMS';
import ApplyLeaveModal from './ApplyLeaveModal';
import { vibrate } from '../../utils/haptics';

export default function LeavesScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const {
    leaveBalance,
    leaveRequests,
    teamLeaveRequests,
    submitLeave,
    reviewTeamLeave
  } = useHRMS();

  const [activeTab, setActiveTab] = useState<'my_leaves' | 'team_leaves'>('my_leaves');
  const [filterStatus, setFilterStatus] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [showApplyModal, setShowApplyModal] = useState(false);

  const canManageTeam = user?.role === 'channel_partner' || user?.role === 'manager' || user?.role === 'administrator';

  const displayedRequests = (activeTab === 'my_leaves' ? leaveRequests : teamLeaveRequests).filter(req => {
    if (filterStatus === 'all') return true;
    return req.status === filterStatus;
  });

  const handleReview = (leaveId: string, status: 'approved' | 'rejected') => {
    vibrate();
    Alert.alert(
      `${status === 'approved' ? 'Approve' : 'Reject'} Leave`,
      `Are you sure you want to ${status} this leave request?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: status === 'approved' ? 'Approve' : 'Reject',
          style: status === 'approved' ? 'default' : 'destructive',
          onPress: async () => {
            await reviewTeamLeave(leaveId, status);
            Alert.alert('Status Updated', `Leave request has been ${status}.`);
          }
        }
      ]
    );
  };

  const renderStatusBadge = (status: string) => {
    let bg = 'rgba(245, 158, 11, 0.15)';
    let color = '#F59E0B';

    if (status === 'approved') {
      bg = 'rgba(16, 185, 129, 0.15)';
      color = '#10B981';
    } else if (status === 'rejected') {
      bg = 'rgba(239, 68, 68, 0.15)';
      color = '#EF4444';
    }

    return (
      <View style={[styles.statusBadge, { backgroundColor: bg }]}>
        <Text style={[styles.statusText, { color }]}>{status.toUpperCase()}</Text>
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
          <Text style={[styles.headerTitle, { color: colors.text }]}>Leave Management</Text>
          <TouchableOpacity onPress={() => setShowApplyModal(true)} style={styles.headerBtn}>
            <Ionicons name="add-circle-outline" size={24} color={colors.primary} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Leave Balances Carousel / Cards */}
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Available Balances</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.balanceScroll}>
            <View style={[styles.balanceCard, { backgroundColor: 'rgba(59, 130, 246, 0.12)', borderColor: 'rgba(59, 130, 246, 0.3)' }]}>
              <Text style={[styles.balanceType, { color: '#3B82F6' }]}>Casual Leave (CL)</Text>
              <Text style={[styles.balanceNum, { color: colors.text }]}>
                {leaveBalance?.casual.remaining ?? 8} <Text style={styles.balanceSub}>/ {leaveBalance?.casual.total ?? 12} Days</Text>
              </Text>
            </View>

            <View style={[styles.balanceCard, { backgroundColor: 'rgba(239, 68, 68, 0.12)', borderColor: 'rgba(239, 68, 68, 0.3)' }]}>
              <Text style={[styles.balanceType, { color: '#EF4444' }]}>Sick Leave (SL)</Text>
              <Text style={[styles.balanceNum, { color: colors.text }]}>
                {leaveBalance?.sick.remaining ?? 8} <Text style={styles.balanceSub}>/ {leaveBalance?.sick.total ?? 10} Days</Text>
              </Text>
            </View>

            <View style={[styles.balanceCard, { backgroundColor: 'rgba(16, 185, 129, 0.12)', borderColor: 'rgba(16, 185, 129, 0.3)' }]}>
              <Text style={[styles.balanceType, { color: '#10B981' }]}>Earned Leave (EL)</Text>
              <Text style={[styles.balanceNum, { color: colors.text }]}>
                {leaveBalance?.earned.remaining ?? 12} <Text style={styles.balanceSub}>/ {leaveBalance?.earned.total ?? 15} Days</Text>
              </Text>
            </View>
          </ScrollView>

          {/* Toggle Tab Bar (My Leaves / Team Approvals) */}
          {canManageTeam && (
            <View style={[styles.tabBar, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
              <TouchableOpacity
                style={[styles.tabBtn, activeTab === 'my_leaves' && { backgroundColor: colors.primary }]}
                onPress={() => {
                  vibrate();
                  setActiveTab('my_leaves');
                }}
              >
                <Text style={[styles.tabText, { color: activeTab === 'my_leaves' ? '#FFF' : colors.text }]}>
                  My Applications
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.tabBtn, activeTab === 'team_leaves' && { backgroundColor: colors.primary }]}
                onPress={() => {
                  vibrate();
                  setActiveTab('team_leaves');
                }}
              >
                <Text style={[styles.tabText, { color: activeTab === 'team_leaves' ? '#FFF' : colors.text }]}>
                  Team Approvals
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Filter Status Chips */}
          <View style={styles.filterRow}>
            {(['all', 'pending', 'approved', 'rejected'] as const).map((status) => (
              <TouchableOpacity
                key={status}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: filterStatus === status ? colors.primary + '20' : colors.cardBackground,
                    borderColor: filterStatus === status ? colors.primary : colors.border
                  }
                ]}
                onPress={() => {
                  vibrate();
                  setFilterStatus(status);
                }}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: filterStatus === status ? colors.primary : colors.subText, fontWeight: filterStatus === status ? '700' : '500' }
                  ]}
                >
                  {status.toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Leave Application Cards List */}
          {displayedRequests.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="documents-outline" size={40} color={colors.subText} />
              <Text style={[styles.emptyText, { color: colors.subText }]}>No leave applications found.</Text>
            </View>
          ) : (
            displayedRequests.map((req) => (
              <View
                key={req.id}
                style={[styles.leaveCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
              >
                <View style={styles.leaveHeader}>
                  <View>
                    {activeTab === 'team_leaves' && (
                      <Text style={[styles.applicantName, { color: colors.text }]}>{req.user_name || 'Team Member'}</Text>
                    )}
                    <Text style={[styles.leaveType, { color: colors.primary }]}>{req.leave_type.toUpperCase()} LEAVE</Text>
                  </View>
                  {renderStatusBadge(req.status)}
                </View>

                <View style={styles.datesRow}>
                  <Ionicons name="calendar-outline" size={14} color={colors.subText} />
                  <Text style={[styles.datesText, { color: colors.text }]}>
                    {req.start_date} to {req.end_date} {req.is_half_day ? '(Half Day)' : ''}
                  </Text>
                </View>

                <Text style={[styles.reasonText, { color: colors.subText }]}>Reason: {req.reason}</Text>

                {req.reviewer_remarks ? (
                  <Text style={[styles.reviewerText, { color: colors.text }]}>
                    Note: {req.reviewer_remarks}
                  </Text>
                ) : null}

                {/* Team Manager Approval Controls */}
                {activeTab === 'team_leaves' && req.status === 'pending' && (
                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: '#10B981' }]}
                      onPress={() => handleReview(req.id, 'approved')}
                    >
                      <Ionicons name="checkmark-circle-outline" size={16} color="#FFF" />
                      <Text style={styles.actionBtnText}>Approve</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: '#EF4444' }]}
                      onPress={() => handleReview(req.id, 'rejected')}
                    >
                      <Ionicons name="close-circle-outline" size={16} color="#FFF" />
                      <Text style={styles.actionBtnText}>Reject</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            ))
          )}
        </ScrollView>

        {/* Floating Add Leave Button */}
        <TouchableOpacity style={[styles.fab, { backgroundColor: colors.primary }]} onPress={() => setShowApplyModal(true)}>
          <Ionicons name="add" size={28} color="#FFF" />
        </TouchableOpacity>

        {/* Apply Leave Modal */}
        <ApplyLeaveModal
          visible={showApplyModal}
          onClose={() => setShowApplyModal(false)}
          onSubmit={submitLeave}
        />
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
    paddingBottom: 80,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },
  balanceScroll: {
    marginBottom: 18,
  },
  balanceCard: {
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    marginRight: 12,
    width: 170,
  },
  balanceType: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  balanceNum: {
    fontSize: 18,
    fontWeight: '700',
  },
  balanceSub: {
    fontSize: 11,
    fontWeight: '400',
    color: '#64748B',
  },
  tabBar: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 4,
    borderWidth: 1,
    marginBottom: 16,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '700',
  },
  filterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 10,
  },
  emptyBox: {
    padding: 40,
    alignItems: 'center',
  },
  emptyText: {
    marginTop: 10,
    fontSize: 14,
  },
  leaveCard: {
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    marginBottom: 12,
  },
  leaveHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  applicantName: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  leaveType: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '800',
  },
  datesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  datesText: {
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 6,
  },
  reasonText: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 6,
  },
  reviewerText: {
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 4,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 12,
    gap: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  actionBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 4,
  },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 5,
  },
});
