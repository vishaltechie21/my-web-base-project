import React, { useEffect, useState, useCallback } from 'react';
import { View, StyleSheet, FlatList, RefreshControl, Linking } from 'react-native';
import { Text, Searchbar, Card, Avatar, Badge, FAB, useTheme, ActivityIndicator } from 'react-native-paper';
import apiClient from '../api/client';

const DoctorListScreen = () => {
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const theme = useTheme();

  const fetchLeads = async (pageNum = 1, isRefresh = false) => {
    try {
      if (!isRefresh && pageNum === 1) setLoading(true);
      
      const response = await apiClient.get('/crm/leads', {
        params: {
          page: pageNum,
          search: search,
          limit: 20
        }
      });

      const newLeads = response.data.data;
      if (isRefresh || pageNum === 1) {
        setLeads(newLeads);
      } else {
        setLeads((prev) => [...prev, ...newLeads]);
      }
      setTotal(response.data.pagination.total);
    } catch (error) {
      console.error('Failed to fetch leads:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      fetchLeads(1);
    }, 500);

    return () => clearTimeout(delayDebounce);
  }, [search]);

  const onRefresh = () => {
    setRefreshing(true);
    setPage(1);
    fetchLeads(1, true);
  };

  const handleLoadMore = () => {
    if (leads.length < total && !loading) {
      const nextPage = page + 1;
      setPage(nextPage);
      fetchLeads(nextPage);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status?.toLowerCase()) {
      case 'new': return '#2196f3';
      case 'qualified': return '#4caf50';
      case 'lost': return '#f44336';
      case 'won': return '#9c27b0';
      default: return '#999';
    }
  };

  const renderItem = ({ item }: { item: any }) => (
    <Card style={styles.leadCard} onPress={() => {}}>
      <Card.Content style={styles.cardContent}>
        <Avatar.Text 
          size={50} 
          label={item.full_name ? item.full_name.substring(0, 2).toUpperCase() : 'L'} 
          style={styles.avatar}
        />
        <View style={styles.infoContainer}>
          <Text variant="titleMedium" style={styles.name}>{item.full_name || 'No Name'}</Text>
          <Text variant="bodySmall" style={styles.subtext}>{item.phone || 'No Phone'}</Text>
          <Text variant="bodySmall" style={styles.subtext}>{item.lead_source || 'Unknown Source'}</Text>
        </View>
        <View style={styles.rightContainer}>
          <Badge 
            style={[styles.badge, { backgroundColor: getStatusColor(item.status) }]}
          >
            {item.status || 'New'}
          </Badge>
          <Text variant="bodySmall" style={styles.timeText}>
            {item.created_at ? new Date(item.created_at).toLocaleDateString() : ''}
          </Text>
        </View>
      </Card.Content>
    </Card>
  );

  return (
    <View style={styles.container}>
      <Searchbar
        placeholder="Search Doctors/Leads"
        onChangeText={setSearch}
        value={search}
        style={styles.searchBar}
      />
      
      {loading && leads.length === 0 ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" />
        </View>
      ) : (
        <FlatList
          data={leads}
          renderItem={renderItem}
          keyExtractor={(item) => item.id.toString()}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.3}
          ListEmptyComponent={
            <View style={styles.centerContainer}>
              <Text variant="bodyLarge">No results found</Text>
            </View>
          }
          style={styles.list}
          contentContainerStyle={styles.listContent}
        />
      )}

      <FAB
        icon="plus"
        style={styles.fab}
        onPress={() => {}}
        label="Add Lead"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fafafa',
  },
  searchBar: {
    margin: 16,
    elevation: 2,
    borderRadius: 8,
  },
  centerContainer: {
    padding: 40,
    alignItems: 'center',
  },
  list: {
    flex: 1,
  },
  listContent: {
    padding: 16,
    paddingTop: 0,
    paddingBottom: 80,
  },
  leadCard: {
    marginBottom: 12,
    borderRadius: 12,
    backgroundColor: '#fff',
  },
  cardContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    marginRight: 16,
  },
  infoContainer: {
    flex: 1,
  },
  name: {
    fontWeight: 'bold',
  },
  subtext: {
    color: '#666',
    marginTop: 2,
  },
  rightContainer: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 50,
  },
  badge: {
    fontSize: 10,
    paddingHorizontal: 8,
  },
  timeText: {
    color: '#999',
    fontSize: 10,
  },
  fab: {
    position: 'absolute',
    margin: 16,
    right: 0,
    bottom: 0,
    borderRadius: 28,
  },
});

export default DoctorListScreen;
