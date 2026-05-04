import React, { useCallback, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    SafeAreaView,
    TouchableOpacity,
    FlatList,
    TextInput,
    Image,
    StatusBar,
    ScrollView,
    ActivityIndicator
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { vibrate } from '../utils/haptics';
import { FinancialService, FinancialTransaction } from '../services/financialService';
import { useAuth } from '../hooks/useAuth';

export default function TransactionHistoryScreen({ navigation }: any) {
    const { colors, theme } = useTheme();
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState('All Deals');
    const [searchQuery, setSearchQuery] = useState('');
    const [loading, setLoading] = useState(true);
    const [allTransactions, setAllTransactions] = useState<FinancialTransaction[]>([]);
    const [filteredTransactions, setFilteredTransactions] = useState<FinancialTransaction[]>([]);

    const loadTransactions = useCallback(async () => {
        if (!user?.id) return;
        try {
            setLoading(true);
            const data = await FinancialService.getTransactions(user.id, ['sale', 'rent']);
            setAllTransactions(data);
        } catch (error) {
            console.error('Failed to load transaction history', error);
        } finally {
            setLoading(false);
        }
    }, [user?.id]);

    const filterData = useCallback(() => {
        let filtered = [...allTransactions];
        
        // Filter by tab
        if (activeTab === 'Sold') {
            filtered = filtered.filter(t => t.type === 'sale');
        } else if (activeTab === 'Rented') {
            filtered = filtered.filter(t => t.type === 'rent');
        } else if (activeTab === 'Pending') {
            filtered = filtered.filter(t => t.status === 'pending');
        }

        // Filter by search query
        if (searchQuery.trim()) {
            const query = searchQuery.toLowerCase();
            filtered = filtered.filter(t => 
                t.property?.title?.toLowerCase().includes(query) || 
                t.related_person?.name?.toLowerCase().includes(query) ||
                t.related_person?.full_name?.toLowerCase().includes(query)
            );
        }

        setFilteredTransactions(filtered);
    }, [activeTab, searchQuery, allTransactions]);

    React.useEffect(() => {
        loadTransactions();
    }, [loadTransactions]);

    React.useEffect(() => {
        filterData();
    }, [filterData]);

    const renderTransactionItem = ({ item }: { item: FinancialTransaction }) => (
        <View style={[styles.transactionCard, { backgroundColor: colors.cardBackground }]}>
            <View style={styles.cardHeader}>
                <View style={[styles.iconBox, { backgroundColor: colors.primary + '15' }]}>
                    <MaterialCommunityIcons 
                        name={item.type === 'sale' ? "tag" : "key-variant"} 
                        size={20} 
                        color={colors.primary} 
                    />
                </View>
                <View style={styles.propertyInfo}>
                    <Text style={[styles.propertyTitle, { color: colors.text }]}>{item.property?.title || 'Unknown Property'}</Text>
                    <Text style={[styles.dateText, { color: colors.subText }]}>
                        {new Date(item.transaction_date).toLocaleDateString()} • {item.type === 'sale' ? 'Sold' : 'Rented'}
                    </Text>
                </View>
                <View style={styles.amountInfo}>
                    <Text style={[styles.amountText, { color: colors.primary }]}>₹{item.amount.toLocaleString()}</Text>
                    <View style={[
                        styles.statusBadge, 
                        { backgroundColor: item.status === 'completed' || item.status === 'paid' ? colors.success + '15' : colors.warning + '15' }
                    ]}>
                        <Text style={[
                            styles.statusText, 
                            { color: item.status === 'completed' || item.status === 'paid' ? colors.success : colors.warning }
                        ]}>{item.status.toUpperCase()}</Text>
                    </View>
                </View>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border + '30' }]} />

            <View style={styles.cardFooter}>
                <View style={styles.personInfo}>
                    {item.related_person?.profile_image ? (
                        <Image source={{ uri: item.related_person.profile_image }} style={styles.avatar} />
                    ) : (
                        <View style={[styles.avatar, { backgroundColor: colors.border, justifyContent: 'center', alignItems: 'center' }]}>
                            <Ionicons name="person" size={16} color={colors.subText} />
                        </View>
                    )}
                    <Text style={[styles.personName, { color: colors.text }]}>
                        {item.type === 'sale' ? 'Buyer' : 'Tenant'}: {item.related_person?.name || item.related_person?.full_name || 'Anonymous'}
                    </Text>
                </View>
                <TouchableOpacity onPress={() => vibrate()}>
                    <Text style={[styles.viewDetailsText, { color: colors.primary }]}>View Details</Text>
                </TouchableOpacity>
            </View>
        </View>
    );

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} />

            {/* Header */}
            <View style={[styles.header, { backgroundColor: colors.background }]}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Transaction History</Text>
                <TouchableOpacity style={styles.filterBtn}>
                    <Ionicons name="filter-outline" size={24} color={colors.text} />
                </TouchableOpacity>
            </View>

            {/* Search */}
            <View style={[styles.searchContainer, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                <Ionicons name="search-outline" size={20} color={colors.subText} />
                <TextInput
                    placeholder="Search properties or buyers"
                    style={[styles.searchInput, { color: colors.text }]}
                    placeholderTextColor={colors.subText}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                />
            </View>

            {/* Filter Tabs */}
            <View style={styles.tabsContainer}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsScroll}>
                    {['All Deals', 'Sold', 'Rented', 'Pending'].map((tab) => (
                        <TouchableOpacity 
                            key={tab} 
                            style={[
                                styles.tabItem, 
                                { backgroundColor: activeTab === tab ? colors.primary : colors.cardBackground, borderColor: colors.border }
                            ]}
                            onPress={() => { vibrate(); setActiveTab(tab); }}
                        >
                            <Text style={[
                                styles.tabText, 
                                { color: activeTab === tab ? colors.white : colors.text }
                            ]}>{tab}</Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            </View>

            {loading ? (
                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </View>
            ) : (
                <FlatList
                    data={filteredTransactions}
                    keyExtractor={(item) => item.id}
                    renderItem={renderTransactionItem}
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                    ListHeaderComponent={<Text style={[styles.sectionTitle, { color: colors.text }]}>RECENT TRANSACTIONS</Text>}
                    ListEmptyComponent={
                        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', marginTop: 100 }}>
                            <Ionicons name="swap-horizontal-outline" size={60} color={colors.border} />
                            <Text style={{ color: colors.subText, marginTop: 10 }}>No transactions found</Text>
                        </View>
                    }
                />
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        height: 60,
    },
    backBtn: {
        width: 40,
        height: 40,
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    filterBtn: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginHorizontal: 16,
        marginTop: 10,
        paddingHorizontal: 15,
        height: 50,
        borderRadius: 12,
        borderWidth: 1,
    },
    searchInput: {
        flex: 1,
        marginLeft: 10,
        fontSize: 15,
    },
    tabsContainer: {
        marginTop: 15,
        marginBottom: 10,
    },
    tabsScroll: {
        paddingHorizontal: 16,
        gap: 10,
    },
    tabItem: {
        paddingHorizontal: 20,
        paddingVertical: 10,
        borderRadius: 20,
        borderWidth: 1,
    },
    tabText: {
        fontSize: 14,
        fontWeight: '600',
    },
    listContent: {
        padding: 16,
        paddingBottom: 30,
    },
    sectionTitle: {
        fontSize: 12,
        fontWeight: 'bold',
        letterSpacing: 1,
        marginBottom: 15,
    },
    transactionCard: {
        borderRadius: 16,
        padding: 16,
        marginBottom: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    iconBox: {
        width: 44,
        height: 44,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    propertyInfo: {
        flex: 1,
        marginLeft: 12,
    },
    propertyTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        marginBottom: 4,
    },
    dateText: {
        fontSize: 12,
    },
    amountInfo: {
        alignItems: 'flex-end',
    },
    amountText: {
        fontSize: 16,
        fontWeight: 'bold',
        marginBottom: 4,
    },
    statusBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 6,
    },
    statusText: {
        fontSize: 10,
        fontWeight: 'bold',
    },
    divider: {
        height: 1,
        marginVertical: 16,
    },
    cardFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    personInfo: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatar: {
        width: 32,
        height: 32,
        borderRadius: 16,
        marginRight: 10,
    },
    personName: {
        fontSize: 13,
        fontWeight: '500',
    },
    viewDetailsText: {
        fontSize: 13,
        fontWeight: 'bold',
    }
});
