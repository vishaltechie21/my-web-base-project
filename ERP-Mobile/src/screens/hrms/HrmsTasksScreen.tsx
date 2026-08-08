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

export default function HrmsTasksScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { tasks, updateTask } = useHRMS();

  const [activeFilter, setActiveFilter] = useState<'all' | 'pending' | 'in_progress' | 'completed'>('all');

  const filteredTasks = tasks.filter(t => {
    if (activeFilter === 'all') return true;
    return t.status === activeFilter;
  });

  const handleStatusChange = async (taskId: string, newStatus: 'pending' | 'in_progress' | 'completed') => {
    vibrate();
    await updateTask(taskId, newStatus);
    Alert.alert('Task Updated', `Task status changed to ${newStatus.replace('_', ' ')}.`);
  };

  const renderPriorityBadge = (priority: string) => {
    let color = '#3B82F6';
    let bg = 'rgba(59, 130, 246, 0.15)';

    if (priority === 'urgent' || priority === 'high') {
      color = '#EF4444';
      bg = 'rgba(239, 68, 68, 0.15)';
    } else if (priority === 'medium') {
      color = '#F59E0B';
      bg = 'rgba(245, 158, 11, 0.15)';
    }

    return (
      <View style={[styles.priorityBadge, { backgroundColor: bg }]}>
        <Text style={[styles.priorityText, { color }]}>{priority.toUpperCase()}</Text>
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
          <Text style={[styles.headerTitle, { color: colors.text }]}>HRMS Tasks</Text>
          <View style={{ width: 24 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Status Filter Chips */}
          <View style={styles.filterRow}>
            {(['all', 'pending', 'in_progress', 'completed'] as const).map((filter) => (
              <TouchableOpacity
                key={filter}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: activeFilter === filter ? colors.primary + '20' : colors.cardBackground,
                    borderColor: activeFilter === filter ? colors.primary : colors.border
                  }
                ]}
                onPress={() => {
                  vibrate();
                  setActiveFilter(filter);
                }}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: activeFilter === filter ? colors.primary : colors.subText, fontWeight: activeFilter === filter ? '700' : '500' }
                  ]}
                >
                  {filter.replace('_', ' ').toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Task Items */}
          {filteredTasks.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="checkbox-outline" size={40} color={colors.subText} />
              <Text style={[styles.emptyText, { color: colors.subText }]}>No HRMS tasks in this view.</Text>
            </View>
          ) : (
            filteredTasks.map((task) => (
              <View
                key={task.id}
                style={[styles.taskCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
              >
                <View style={styles.taskHeader}>
                  <Text style={[styles.taskTitle, { color: colors.text }]}>{task.title}</Text>
                  {renderPriorityBadge(task.priority)}
                </View>

                <Text style={[styles.taskDesc, { color: colors.subText }]}>{task.description}</Text>

                <View style={styles.taskFooter}>
                  <View style={styles.dueRow}>
                    <Ionicons name="calendar-outline" size={14} color={colors.subText} />
                    <Text style={[styles.dueText, { color: colors.subText }]}>Due: {task.due_date}</Text>
                  </View>

                  <View style={styles.actionsGroup}>
                    {task.status !== 'in_progress' && task.status !== 'completed' && (
                      <TouchableOpacity
                        style={[styles.statusBtn, { backgroundColor: 'rgba(59, 130, 246, 0.15)' }]}
                        onPress={() => handleStatusChange(task.id, 'in_progress')}
                      >
                        <Text style={[styles.statusBtnText, { color: '#3B82F6' }]}>Start</Text>
                      </TouchableOpacity>
                    )}

                    {task.status !== 'completed' && (
                      <TouchableOpacity
                        style={[styles.statusBtn, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}
                        onPress={() => handleStatusChange(task.id, 'completed')}
                      >
                        <Text style={[styles.statusBtnText, { color: '#10B981' }]}>Complete</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              </View>
            ))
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
  filterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  filterChip: {
    paddingHorizontal: 10,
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
  taskCard: {
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    marginBottom: 12,
  },
  taskHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  taskTitle: {
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
    paddingRight: 8,
  },
  priorityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  priorityText: {
    fontSize: 10,
    fontWeight: '800',
  },
  taskDesc: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 12,
  },
  taskFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
    paddingTop: 10,
  },
  dueRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dueText: {
    fontSize: 11,
    marginLeft: 4,
  },
  actionsGroup: {
    flexDirection: 'row',
    gap: 8,
  },
  statusBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  statusBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
