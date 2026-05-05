import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    SafeAreaView,
    Platform,
    StatusBar,
    FlatList,
    ActivityIndicator,
} from 'react-native';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { COLORS } from '@/src/constants/theme';
import { useAuth } from '@/src/hooks/useAuth';
import { ProjectService } from '@/src/services/projectService';
import type { Project } from '@/src/types/project';
import { useTheme } from '../context/ThemeContext';

type Props = {
    navigation: any;
};

export default function InventoriesScreen({ navigation }: Props) {
    const { user } = useAuth();
    const { theme, colors } = useTheme();
    const [projects, setProjects] = useState<Project[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadProjects = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);
            const data = await ProjectService.getProjects(user?.organization_id || '');
            setProjects(data);
        } catch (err) {
            console.error('Error loading projects:', err);
            setError('Failed to load inventories');
        } finally {
            setLoading(false);
        }
    }, [user?.organization_id]);

    useEffect(() => {
        if (user?.organization_id) {
            loadProjects();
        }
    }, [user?.organization_id, loadProjects]);

    const renderContent = () => {
        if (loading) {
            return (
                <View style={styles.centerContainer}>
                    <ActivityIndicator size="large" color={COLORS.primary} />
                    <Text style={[styles.loadingText, { color: colors.subText }]}>Loading inventories...</Text>
                </View>
            );
        }

        if (error) {
            return (
                <View style={styles.centerContainer}>
                    <Ionicons name="alert-circle-outline" size={48} color={COLORS.error} />
                    <Text style={styles.errorText}>{error}</Text>
                    <TouchableOpacity style={styles.retryButton} onPress={loadProjects}>
                        <Text style={styles.retryButtonText}>Retry</Text>
                    </TouchableOpacity>
                </View>
            );
        }

        if (projects.length === 0) {
            return (
                <View style={styles.centerContainer}>
                    <MaterialIcons name="inventory" size={64} color={colors.subText} />
                    <Text style={[styles.emptyText, { color: colors.text }]}>No inventories found</Text>
                    <Text style={[styles.emptySubtext, { color: colors.subText }]}>Check back later or contact your administrator</Text>
                </View>
            );
        }

        return (
            <FlatList
                data={projects}
                keyExtractor={(item) => item.id}
                renderItem={({ item }) => (
                    <TouchableOpacity
                        activeOpacity={0.8}
                        onPress={() => navigation.navigate('inventriesDetails', { projectId: item.id, title: item.name })}
                        style={[styles.card, { backgroundColor: colors.cardBackground, shadowColor: theme === 'dark' ? '#000' : '#000' }]}
                    >
                        <View style={styles.cardHeader}>
                            <View style={[styles.cardIconContainer, { backgroundColor: theme === 'dark' ? colors.iconBackground : COLORS.background }]}>
                                <MaterialIcons name="business" size={20} color={COLORS.primary} />
                            </View>
                            <View style={styles.cardContent}>
                                <Text style={[styles.cardTitle, { color: colors.text }]}>{item.name}</Text>
                                {item.description && (
                                    <Text style={[styles.cardDescription, { color: colors.subText }]} numberOfLines={1}>
                                        {item.description}
                                    </Text>
                                )}
                            </View>
                            <Ionicons name="chevron-forward" size={20} color={colors.subText} />
                        </View>
                        <View style={styles.cardFooter}>
                            <View style={styles.cardInfoItem}>
                                <Ionicons name="location-outline" size={14} color={colors.subText} />
                                <Text style={[styles.cardInfoText, { color: colors.subText }]} numberOfLines={1}>{item.address}</Text>
                            </View>
                            <View style={styles.cardInfoItem}>
                                <MaterialIcons name="grid-on" size={14} color={colors.subText} />
                                <Text style={[styles.cardInfoText, { color: colors.subText }]}>{item.number_of_plots} plots</Text>
                            </View>
                        </View>
                    </TouchableOpacity>
                )}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                refreshing={loading}
                onRefresh={loadProjects}
            />
        );
    };

    return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} backgroundColor={colors.headerBackground} />

            {/* Header */}
            <View style={[styles.header, { backgroundColor: colors.headerBackground, borderBottomColor: colors.border }]}>
                <TouchableOpacity
                    onPress={() => navigation.goBack()}
                    style={styles.backButton}
                >
                    <Ionicons name="chevron-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Inventories</Text>
                <View style={[styles.badgeContainer, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                    <Text style={[styles.badgeText, { color: colors.text }]}>{projects.length}</Text>
                </View>
            </View>

            {/* Content */}
            <View style={styles.content}>
                {renderContent()}
            </View>

            {/* Decorative Circle (Bottom Left) */}
            <View style={styles.decorativeCircle} />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        // backgroundColor set dynamically
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 16,
        borderBottomWidth: 1,
    },
    backButton: {
        padding: 4,
        marginRight: 12,
    },
    headerTitle: {
        flex: 1,
        fontSize: 18,
        fontWeight: '700',
        textAlign: 'center',
        marginRight: 40,
    },
    badgeContainer: {
        width: 24,
        height: 24,
        borderRadius: 12,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
        position: 'absolute',
        right: 16,
    },
    badgeText: {
        fontSize: 12,
        fontWeight: '600',
    },
    content: {
        flex: 1,
    },
    listContent: {
        padding: 16,
    },
    card: {
        borderRadius: 12,
        padding: 16,
        marginBottom: 12,
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.08,
                shadowRadius: 4,
            },
            android: {
                elevation: 3,
            },
            web: {
                boxShadow: '0px 2px 8px rgba(0,0,0,0.08)',
            }
        }),
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
    },
    cardIconContainer: {
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    cardContent: {
        flex: 1,
    },
    cardTitle: {
        fontSize: 16,
        fontWeight: '600',
        marginBottom: 2,
    },
    cardDescription: {
        fontSize: 13,
    },
    cardFooter: {
        gap: 8,
    },
    cardInfoItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    cardInfoText: {
        fontSize: 13,
        flex: 1,
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 32,
    },
    loadingText: {
        marginTop: 12,
        fontSize: 14,
    },
    errorText: {
        marginTop: 12,
        fontSize: 16,
        color: COLORS.error,
        textAlign: 'center',
    },
    retryButton: {
        marginTop: 16,
        paddingHorizontal: 24,
        paddingVertical: 12,
        backgroundColor: COLORS.primary,
        borderRadius: 8,
    },
    retryButtonText: {
        color: COLORS.white,
        fontSize: 14,
        fontWeight: '600',
    },
    emptyText: {
        marginTop: 16,
        fontSize: 18,
        fontWeight: '600',
    },
    emptySubtext: {
        marginTop: 8,
        fontSize: 14,
        textAlign: 'center',
    },
    decorativeCircle: {
        position: 'absolute',
        bottom: -20,
        left: -20,
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: COLORS.accent,
        opacity: 0.8,
    }
});
