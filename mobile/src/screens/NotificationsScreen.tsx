import React, { useEffect, useState } from 'react';
import { View, StyleSheet, FlatList, RefreshControl } from 'react-native';
import { Text, List, Avatar, Divider, useTheme, ActivityIndicator } from 'react-native-paper';
import apiClient from '../api/client';

const NotificationsScreen = () => {
  const [notifications, setNotifications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const theme = useTheme();

  const fetchNotifications = async () => {
    try {
      const response = await apiClient.get('/notifications');
      setNotifications(response.data.data);
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchNotifications();
  };

  const markAsRead = async (id: number) => {
    try {
      await apiClient.post(`/notifications/mark-read/${id}`);
      setNotifications(prev => 
        prev.map(n => n.id === id ? { ...n, read: true } : n)
      );
    } catch (error) {
      console.error('Failed to mark as read:', error);
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'lead_created': return 'account-plus';
      case 'lead_assigned': return 'account-arrow-right';
      case 'status_change': return 'update';
      default: return 'bell';
    }
  };

  const renderItem = ({ item }: { item: any }) => (
    <List.Item
      title={item.title}
      description={item.body}
      titleStyle={[styles.title, !item.read && styles.unreadTitle]}
      descriptionStyle={styles.description}
      left={props => (
        <Avatar.Icon 
          {...props} 
          size={40} 
          icon={getIcon(item.type)} 
          style={{ backgroundColor: !item.read ? theme.colors.primary + '20' : '#f0f0f0' }}
          color={!item.read ? theme.colors.primary : '#999'}
        />
      )}
      right={props => !item.read && <View style={[styles.unreadDot, { backgroundColor: theme.colors.error }]} />}
      onPress={() => markAsRead(item.id)}
      style={[styles.item, !item.read && styles.unreadItem]}
    />
  );

  return (
    <View style={styles.container}>
      {loading && !refreshing ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" />
        </View>
      ) : (
        <FlatList
          data={notifications}
          renderItem={renderItem}
          keyExtractor={(item) => item.id.toString()}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ItemSeparatorComponent={Divider}
          ListEmptyComponent={
            <View style={styles.center}>
              <Text variant="bodyLarge" style={{ color: '#999' }}>No notifications yet</Text>
            </View>
          }
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  item: {
    paddingVertical: 12,
  },
  unreadItem: {
    backgroundColor: '#f8f9ff',
  },
  title: {
    fontSize: 16,
  },
  unreadTitle: {
    fontWeight: 'bold',
  },
  description: {
    marginTop: 4,
  },
  unreadDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    alignSelf: 'center',
    marginRight: 8,
  },
});

export default NotificationsScreen;
