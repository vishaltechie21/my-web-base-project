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
import { useHRMS } from '../../hooks/useHRMS';
import { vibrate } from '../../utils/haptics';

export default function TeamHrmsScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { teamLeaveRequests, reviewTeamLeave } = useHRMS();

  const [activeTab, setActiveTab] = useState<'roster' | 'leave_approvals'>('roster');

  const mockTeamMembers = [
    { id: 'tm-1', name: 'Rahul Sharma', role: 'Sales Agent', status: 'present', checkIn: '09:15 AM' },
    { id: 'tm-2', name: 'Priya Singh', role: 'Channel Partner Agent', status: 'present', checkIn: '09:05 AM' },
    { id: 'tm-3', name: 'Amit Verma', role: 'Field Agent', status: 'on_leave', checkIn: '-' },
    { id: 'tm-4', name: 'Sneha Patel', role: 'Property Consultant', status: 'late', checkIn: '09:45 AM' }
  ];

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

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <SafeAreaView style={[styles.safeArea, { paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 }]}>
        {/* Top Navbar */}
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerBtn}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Team HRMS Space</Text>
          <View style={{ width: 24 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Summary Row */}
          <View style={styles.summaryRow}>
            <View style={[styles.summaryBox, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
              <Text style={[styles.summaryNum, { color: colors.text }]}>4</Text>
              <Text style={[styles.summaryLbl, { color: colors.subText }]}>Team Members</Text>
            </View>

            <View style={[styles.summaryBox, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
              <Text style={[styles.summaryNum, { color: '#10B981' }]}>3</Text>
              <Text style={[styles.summaryLbl, { color: colors.subText }]}>Present Today</Text>
            </View>

            <View style={[styles.summaryBox, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
              <Text style={[styles.summaryNum, { color: '#F59E0B' }]}>{teamLeaveRequests.length}</Text>
              <Text style={[styles.summaryLbl, { color: colors.subText }]}>Pending Leaves</Text>
            </View>
          </View>

          {/* Toggle Tab Bar */}
          <View style={[styles.tabBar, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'roster' && { backgroundColor: colors.primary }]}
              onPress={() => {
                vibrate();
                setActiveTab('roster');
              }}
            >
              <Text style={[styles.tabText, { color: activeTab === 'roster' ? '#FFF' : colors.text }]}>
                Team Roster
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.tabBtn, activeTab === 'leave_approvals' && { backgroundColor: colors.primary }]}
              onPress={() => {
                vibrate();
                setActiveTab('leave_approvals');
              }}
            >
              <Text style={[styles.tabText, { color: activeTab === 'leave_approvals' ? '#FFF' : colors.text }]}>
                Pending Approvals ({teamLeaveRequests.length})
              </Text>
            </TouchableOpacity>
          </View>

          {/* Roster Tab Content */}
          {activeTab === 'roster' && (
            <View>
              {mockTeamMembers.map((member) => (
                <View
                  key={member.id}
                  style={[styles.memberCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                >
                  <View style={[styles.avatarBox, { backgroundColor: colors.primary + '20' }]}>
                    <Ionicons name="person-outline" size={20} color={colors.primary} />
                  </View>

                  <View style={styles.memberInfo}>
                    <Text style={[styles.memberName, { color: colors.text }]}>{member.name}</Text>
                    <Text style={[styles.memberRole, { color: colors.subText }]}>{member.role}</Text>
                  </View>

                  <View style={styles.statusCol}>
                    <View
                      style={[
                        styles.statusBadge,
                        {
                          backgroundColor:
                            member.status === 'present'
                              ? 'rgba(16, 185, 129, 0.15)'
                              : member.status === 'late'
                              ? 'rgba(245, 158, 11, 0.15)'
                              : 'rgba(239, 68, 68, 0.15)'
                        }
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusText,
                          {
                            color:
                              member.status === 'present'
                                ? '#10B981'
                                : member.status === 'late'
                                ? '#F59E0B'
                                : '#EF4444'
                          }
                        ]}
                      >
                        {member.status.replace('_', ' ').toUpperCase()}
                      </Text>
                    </View>
                    <Text style={[styles.checkInText, { color: colors.subText }]}>In: {member.checkIn}</Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {/* Pending Approvals Tab Content */}
          {activeTab === 'leave_approvals' && (
            <View>
              {teamLeaveRequests.length === 0 ? (
                <View style={styles.emptyBox}>
                  <Ionicons name="checkmark-done-circle-outline" size={40} color={colors.subText} />
                  <Text style={[styles.emptyText, { color: colors.subText }]}>All team leave requests reviewed!</Text>
                </View>
              ) : (
                teamLeaveRequests.map((req) => (
                  <View
                    key={req.id}
                    style={[styles.leaveCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
                  >
                    <View style={styles.leaveHeader}>
                      <View>
                        <Text style={[styles.applicantName, { color: colors.text }]}>{req.user_name || 'Team Member'}</Text>
                        <Text style={[styles.leaveType, { color: colors.primary }]}>{req.leave_type.toUpperCase()} LEAVE</Text>
                      </View>
                      <Text style={[styles.datesText, { color: colors.subText }]}>
                        {req.start_date} to {req.end_date}
                      </Text>
                    </View>

                    <Text style={[styles.reasonText, { color: colors.subText }]}>Reason: {req.reason}</Text>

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
                  </View>
                ))
              )}
            </View>
          )}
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
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  summaryBox: {
    width: '31%',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
  },
  summaryNum: {
    fontSize: 18,
    fontWeight: '700',
  },
  summaryLbl: {
    fontSize: 10,
    marginTop: 4,
    fontWeight: '500',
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
    fontSize: 12,
    fontWeight: '700',
  },
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 10,
  },
  avatarBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  memberInfo: {
    flex: 1,
  },
  memberName: {
    fontSize: 14,
    fontWeight: '700',
  },
  memberRole: {
    fontSize: 11,
    marginTop: 2,
  },
  statusCol: {
    alignItems: 'flex-end',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  checkInText: {
    fontSize: 10,
    marginTop: 4,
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
    marginBottom: 8,
  },
  applicantName: {
    fontSize: 15,
    fontWeight: '700',
  },
  leaveType: {
    fontSize: 11,
    fontWeight: '800',
    marginTop: 2,
  },
  datesText: {
    fontSize: 12,
    fontWeight: '600',
  },
  reasonText: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 12,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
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
});
