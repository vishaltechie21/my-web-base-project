import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, RefreshControl, Dimensions } from 'react-native';
import { Text, Surface, Card, Avatar, useTheme, ActivityIndicator } from 'react-native-paper';
import { useAuthStore } from '../store/useAuthStore';
import apiClient from '../api/client';

const DashboardScreen = () => {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { user } = useAuthStore();
  const theme = useTheme();

  const fetchStats = async () => {
    try {
      setLoading(true);
      // Determine endpoint based on role
      let endpoint = '/hrms/dashboard/agent';
      if (user?.role === 'organization') endpoint = '/hrms/dashboard/org';
      else if (user?.role === 'manager') endpoint = '/hrms/dashboard/manager';
      
      const response = await apiClient.get(endpoint);
      setStats(response.data.data);
    } catch (error) {
      console.error('Failed to fetch stats:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [user?.role]);

  const onRefresh = () => {
    setRefreshing(true);
    fetchStats();
  };

  const StatCard = ({ title, value, icon, color }: any) => (
    <Card style={styles.card}>
      <Card.Content style={styles.cardContent}>
        <View style={[styles.iconContainer, { backgroundColor: color + '20' }]}>
          <Avatar.Icon size={40} icon={icon} color={color} style={{ backgroundColor: 'transparent' }} />
        </View>
        <View style={styles.cardText}>
          <Text variant="labelLarge" style={styles.statLabel}>{title}</Text>
          <Text variant="headlineSmall" style={styles.statValue}>{value || 0}</Text>
        </View>
      </Card.Content>
    </Card>
  );

  if (loading && !refreshing) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <ScrollView 
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.header}>
        <Text variant="headlineSmall" style={styles.userName}>Hello, {user?.name}!</Text>
        <Text variant="bodyMedium" style={styles.dateText}>{new Date().toLocaleDateString()}</Text>
      </View>

      <View style={styles.statsGrid}>
        {user?.role === 'agent' ? (
          <>
            <StatCard title="Total Leads" value={stats?.leadsCount} icon="account-group" color={theme.colors.primary} />
            <StatCard title="Open Deals" value={stats?.tasksCount} icon="briefcase-clock" color={theme.colors.secondary} />
            <StatCard title="Attendance" value={stats?.attendance?.status} icon="calendar-check" color="#4caf50" />
            <StatCard title="Monthly Rank" value={stats?.ranking || '#--'} icon="medal" color="#ff9800" />
          </>
        ) : (
          <>
             <StatCard title="Active Agents" value={stats?.activeAgents} icon="account-tie" color={theme.colors.primary} />
             <StatCard title="Present Today" value={stats?.presentToday} icon="account-check" color="#4caf50" />
             <StatCard title="Pending Leads" value={stats?.pendingLeads} icon="alert-circle" color="#f44336" />
             <StatCard title="Revenue (MoM)" value={stats?.revenue} icon="currency-usd" color="#00bcd4" />
          </>
        )}
      </View>

      <View style={styles.sectionHeader}>
        <Text variant="titleMedium">Recent Activities</Text>
      </View>
      
      <Surface style={styles.activitySurface} elevation={1}>
        <View style={styles.emptyState}>
          <Avatar.Icon size={60} icon="chart-timeline-variant" style={{ backgroundColor: '#f0f0f0' }} color="#ccc" />
          <Text variant="bodyLarge" style={styles.emptyText}>No recent activities found.</Text>
        </View>
      </Surface>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fafafa',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    padding: 24,
    paddingBottom: 8,
  },
  userName: {
    fontWeight: 'bold',
  },
  dateText: {
    color: '#666',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: 12,
    justifyContent: 'space-between',
  },
  card: {
    width: (Dimensions.get('window').width / 2) - 18,
    marginVertical: 6,
    borderRadius: 12,
    backgroundColor: '#fff',
  },
  cardContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    padding: 8,
    borderRadius: 10,
    marginRight: 10,
  },
  cardText: {
    flex: 1,
  },
  statLabel: {
    color: '#666',
    fontSize: 12,
  },
  statValue: {
    fontWeight: 'bold',
  },
  sectionHeader: {
    paddingHorizontal: 24,
    marginTop: 16,
    marginBottom: 12,
  },
  activitySurface: {
    marginHorizontal: 16,
    marginBottom: 24,
    borderRadius: 12,
    backgroundColor: '#fff',
    minHeight: 150,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyText: {
    marginTop: 16,
    color: '#999',
  },
});

export default DashboardScreen;
