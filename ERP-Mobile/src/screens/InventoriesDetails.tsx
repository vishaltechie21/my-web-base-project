import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/src/hooks/useAuth';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    SafeAreaView,
    Platform,
    StatusBar,
    ScrollView,
    ActivityIndicator,
    LayoutAnimation,
    UIManager,
    Modal,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons, MaterialIcons } from '@expo/vector-icons';
import { ProjectService } from '@/src/services/projectService';
import type { ProjectWithPlots, Plot, PlotStatus } from '@/src/types/project';
import { vibrate } from '@/src/utils/haptics';
import { useTheme } from '../context/ThemeContext';

// Enable LayoutAnimation for Android
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

type Props = {
    navigation: any;
    route: any;
};

export default function InventriesDetailsScreen({ navigation, route }: Props) {
    const { user } = useAuth();
    const { theme, colors } = useTheme();
    const { projectId, title } = route.params || {};
    const [project, setProject] = useState<ProjectWithPlots | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [expandedBlocks, setExpandedBlocks] = useState<Record<string, boolean>>({});
    const [selectedPlot, setSelectedPlot] = useState<Plot | null>(null);
    const [showPlotModal, setShowPlotModal] = useState(false);

    const loadProjectDetails = useCallback(async () => {
        try {
            setLoading(true);
            setError(null);
            const data = await ProjectService.getProjectWithPlots(projectId);
            setProject(data);
        } catch (err) {
            console.error('Error loading project details:', err);
            setError('Failed to load inventory details');
        } finally {
            setLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        if (projectId) {
            loadProjectDetails();
        }
    }, [projectId, loadProjectDetails]);

    const getStatusCounts = () => {
        if (!project) return {
            empty: 0,
            available: 0,
            hold: 0,
            strongHold: 0,
            sold: 0,
            registry: 0
        };

        const counts = {
            empty: 0,
            available: 0,
            hold: 0,
            strongHold: 0,
            sold: 0,
            registry: 0,
        };

        project.plots.forEach((plot: Plot) => {
            if (plot.status === 'available') {
                counts.available++;
            } else if (plot.status === 'sold') {
                counts.sold++;
            } else if (plot.status === 'hold') {
                counts.hold++;
            } else if (plot.status === 'strong_hold') {
                counts.strongHold++;
            } else if (plot.status === 'registry') {
                counts.registry++;
            }
        });

        const totalPlots = project.number_of_plots || 0;
        const actualPlots = project.plots.length;
        counts.empty = totalPlots - actualPlots;

        return counts;
    };

    const statusCounts = getStatusCounts();

    const toggleBlockExpanded = (blockId: string) => {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
        setExpandedBlocks(prev => ({
            ...prev,
            [blockId]: !prev[blockId]
        }));
    };

    const STATUS_THEME = {
        available: { solid: '#4CAF50', label: 'Available' },
        hold: { solid: '#FF9800', label: 'Hold' },
        strong_hold: { solid: '#9C27B0', label: 'Strong Hold' },
        sold: { solid: '#E53935', label: 'Sold' },
        registry: { solid: '#03A9F4', label: 'Registry' },
        empty: { solid: theme === 'dark' ? '#64748B' : '#9E9E9E', label: 'Empty' },
    };

    const getStatusColor = (status: PlotStatus): string => {
        return STATUS_THEME[status]?.solid || STATUS_THEME.empty.solid;
    };

    const getStatusLabel = (status: PlotStatus): string => {
        switch (status) {
            case 'available': return 'AVL';
            case 'sold': return 'SLD';
            case 'hold': return 'HLD';
            case 'strong_hold': return 'S.HLD';
            case 'registry': return 'REG';
            default: return '?';
        }
    };

    // Check if status should be blurred (sold, registry, strong_hold)
    const shouldBlurPlot = (status: PlotStatus): boolean => {
        return status === 'sold' || status === 'registry' || status === 'strong_hold';
    };

    const renderContent = () => {
        if (loading) {
            return (
                <View style={styles.centerContainer}>
                    <ActivityIndicator size="large" color={colors.primary} />
                    <Text style={[styles.loadingText, { color: colors.subText }]}>Loading inventory details...</Text>
                </View>
            );
        }

        if (error || !project) {
            return (
                <View style={styles.centerContainer}>
                    <Ionicons name="alert-circle-outline" size={48} color={theme === 'dark' ? '#EF4444' : '#DC2626'} />
                    <Text style={[styles.errorText, { color: theme === 'dark' ? '#EF4444' : '#DC2626' }]}>{error || 'Project not found'}</Text>
                    <TouchableOpacity style={[styles.retryButton, { backgroundColor: colors.primary }]} onPress={loadProjectDetails}>
                        <Text style={styles.retryButtonText}>Retry</Text>
                    </TouchableOpacity>
                </View>
            );
        }

        return (
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Project Info Card */}
                <View style={[styles.infoCard, { backgroundColor: colors.cardBackground, shadowColor: theme === 'dark' ? '#000' : '#000' }]}>
                    <View style={styles.infoHeader}>
                        <View style={[styles.iconContainer, { backgroundColor: colors.primary }]}>
                            <MaterialIcons name="business" size={24} color="#fff" />
                        </View>
                        <View style={styles.infoHeaderText}>
                            <Text style={[styles.projectName, { color: colors.text }]}>{project.name}</Text>
                            {project.description && (
                                <Text style={[styles.projectDescription, { color: colors.subText }]}>{project.description}</Text>
                            )}
                        </View>
                    </View>

                    <View style={styles.infoDetails}>
                        <View style={styles.infoRow}>
                            <Ionicons name="location-outline" size={16} color={colors.subText} style={styles.infoIcon} />
                            <Text style={[styles.infoText, { color: colors.text }]}>{project.address}</Text>
                        </View>
                        <View style={styles.infoRow}>
                            <MaterialIcons name="grid-on" size={16} color={colors.subText} style={styles.infoIcon} />
                            <Text style={[styles.infoText, { color: colors.text }]}>{project.number_of_plots} total plots</Text>
                        </View>
                        {project.blocks.length > 0 && (
                            <View style={styles.infoRow}>
                                <MaterialIcons name="view-module" size={16} color={colors.subText} style={styles.infoIcon} />
                                <Text style={[styles.infoText, { color: colors.text }]}>{project.blocks.length} blocks</Text>
                            </View>
                        )}
                    </View>
                </View>

                {/* Status Summary */}
                <View style={styles.section}>
                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Inventory Status</Text>
                    <View style={styles.statusGrid}>
                        <View style={[styles.statusCard, { backgroundColor: STATUS_THEME.available.solid }]}>
                            <Text style={[styles.statusValue, { color: '#fff' }]}>{statusCounts.available}</Text>
                            <Text style={[styles.statusLabel, { color: 'rgba(255,255,255,0.95)' }]}>Available</Text>
                        </View>
                        <View style={[styles.statusCard, { backgroundColor: STATUS_THEME.hold.solid }]}>
                            <Text style={[styles.statusValue, { color: '#fff' }]}>{statusCounts.hold}</Text>
                            <Text style={[styles.statusLabel, { color: 'rgba(255,255,255,0.95)' }]}>Hold</Text>
                        </View>
                        <View style={[styles.statusCard, { backgroundColor: STATUS_THEME.strong_hold.solid }]}>
                            <Text style={[styles.statusValue, { color: '#fff' }]}>{statusCounts.strongHold}</Text>
                            <Text style={[styles.statusLabel, { color: 'rgba(255,255,255,0.95)' }]}>Strong Hold</Text>
                        </View>
                        <View style={[styles.statusCard, { backgroundColor: STATUS_THEME.sold.solid }]}>
                            <Text style={[styles.statusValue, { color: '#fff' }]}>{statusCounts.sold}</Text>
                            <Text style={[styles.statusLabel, { color: 'rgba(255,255,255,0.95)' }]}>Sold</Text>
                        </View>
                        <View style={[styles.statusCard, { backgroundColor: STATUS_THEME.registry.solid }]}>
                            <Text style={[styles.statusValue, { color: '#fff' }]}>{statusCounts.registry}</Text>
                            <Text style={[styles.statusLabel, { color: 'rgba(255,255,255,0.95)' }]}>Registry</Text>
                        </View>
                        <View style={[styles.statusCard, { backgroundColor: STATUS_THEME.empty.solid }]}>
                            <Text style={[styles.statusValue, { color: '#fff' }]}>{statusCounts.empty}</Text>
                            <Text style={[styles.statusLabel, { color: 'rgba(255,255,255,0.95)' }]}>Empty</Text>
                        </View>
                    </View>
                </View>

                {/* Blocks Section with Collapsible Grid */}
                {project.blocks.length > 0 && (
                    <View style={styles.section}>
                        <Text style={[styles.sectionTitle, { color: colors.text }]}>Blocks</Text>
                        {[...project.blocks].sort((a, b) => a.name.localeCompare(b.name)).map((block) => {
                            const isExpanded = expandedBlocks[block.id];
                            const blockPlots = project.plots.filter(p => p.block_id === block.id);
                            const gridRows = block.grid_rows;
                            const gridCols = block.grid_cols;

                            const gridArray: (Plot | null)[][] = Array(gridRows).fill(null).map(() => Array(gridCols).fill(null));
                            blockPlots.forEach((plot) => {
                                const row = plot.grid_row;
                                const col = plot.grid_col;
                                if (row >= 0 && row < gridRows && col >= 0 && col < gridCols) {
                                    gridArray[row][col] = plot;
                                }
                            });

                            const nonEmptyRows = gridArray.filter(row => row.some(cell => cell !== null));

                            return (
                                <View key={block.id} style={[styles.blockCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                                    <TouchableOpacity
                                        style={styles.blockHeader}
                                        onPress={() => {
                                            vibrate();
                                            toggleBlockExpanded(block.id);
                                        }}
                                        activeOpacity={0.7}
                                    >
                                        <View style={styles.blockHeaderLeft}>
                                            <Text style={[styles.blockName, { color: colors.text }]}>{block.name}</Text>
                                            <Text style={[styles.blockInfo, { color: colors.subText }]}>
                                                Grid: {block.grid_rows} × {block.grid_cols}
                                            </Text>
                                        </View>
                                        <View style={styles.blockHeaderRight}>
                                            <View style={[styles.blockBadge, { backgroundColor: theme === 'dark' ? colors.background : '#F1F5F9' }]}>
                                                <Text style={[styles.blockBadgeText, { color: colors.primary }]}>{block.number_of_plots} plots</Text>
                                            </View>
                                            <Ionicons
                                                name={isExpanded ? "chevron-up" : "chevron-down"}
                                                size={20}
                                                color={colors.primary}
                                                style={{ marginLeft: 8 }}
                                            />
                                        </View>
                                    </TouchableOpacity>

                                    {isExpanded && (
                                        <View style={[styles.plotGridWrapper, { borderTopColor: colors.border }]}>
                                            <ScrollView
                                                horizontal
                                                showsHorizontalScrollIndicator={true}
                                                contentContainerStyle={styles.plotGridScrollContent}
                                            >
                                                <View style={styles.plotGridInner}>
                                                    {nonEmptyRows.map((row, rowIndex) => {
                                                        const plotsInRow = row.filter(cell => cell !== null) as Plot[];

                                                        return (
                                                            <View key={rowIndex} style={styles.plotGridRow}>
                                                                {plotsInRow.map((plot) => {
                                                                    const isBlurred = shouldBlurPlot(plot.status);
                                                                    return (
                                                                        <TouchableOpacity
                                                                            key={plot.id}
                                                                            style={[
                                                                                styles.plotItem,
                                                                                { backgroundColor: getStatusColor(plot.status) }
                                                                            ]}
                                                                            onPress={() => {
                                                                                vibrate();
                                                                                const isRestrictedUser = user?.role === 'channel_partner' || user?.role === 'independent_agent';
                                                                                if (isRestrictedUser && plot.status !== 'available' && plot.status !== 'hold') {
                                                                                    return;
                                                                                }
                                                                                setSelectedPlot(plot);
                                                                                setShowPlotModal(true);
                                                                            }}
                                                                            activeOpacity={0.7}
                                                                        >
                                                                            <Text style={styles.plotNumber}>
                                                                                {plot.plot_number}
                                                                            </Text>
                                                                            <Text style={styles.plotStatusText}>
                                                                                {getStatusLabel(plot.status)}
                                                                            </Text>
                                                                            
                                                                            {/* Blur overlay for Sold, Registry, and Strong Hold */}
                                                                            {isBlurred && (
                                                                                <BlurView 
                                                                                    intensity={Platform.OS === 'ios' ? 20 : 15}
                                                                                    style={styles.plotBlurOverlay}
                                                                                    tint="default"
                                                                                />
                                                                            )}
                                                                        </TouchableOpacity>
                                                                    );
                                                                })}
                                                            </View>
                                                        );
                                                    })}
                                                </View>
                                            </ScrollView>
                                        </View>
                                    )}
                                </View>
                            );
                        })}
                    </View>
                )}
            </ScrollView>
        );
    };

    const renderPlotModal = () => (
        <Modal
            visible={showPlotModal}
            transparent={true}
            animationType="fade"
            onRequestClose={() => setShowPlotModal(false)}
        >
            <View style={styles.modalOverlay}>
                <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
                    {selectedPlot && (
                        <>
                            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                                <Text style={[styles.modalTitle, { color: colors.text }]}>Unit: {selectedPlot.plot_number}</Text>
                                <TouchableOpacity
                                    onPress={() => setShowPlotModal(false)}
                                    style={styles.modalCloseButton}
                                >
                                    <Ionicons name="close" size={24} color={colors.text} />
                                </TouchableOpacity>
                            </View>

                            <View style={styles.modalBody}>
                                <View style={styles.modalRow}>
                                    <Text style={[styles.modalLabel, { color: colors.text }]}>Status:</Text>
                                    <View style={[styles.modalStatusBadge, { backgroundColor: getStatusColor(selectedPlot.status) }]}>
                                        <Text style={styles.modalStatusText}>
                                            {selectedPlot.status.replace('_', ' ').toUpperCase()}
                                        </Text>
                                    </View>
                                </View>

                                {selectedPlot.unit_location && (
                                    <View style={styles.modalRow}>
                                        <Text style={[styles.modalLabel, { color: colors.text }]}>Location:</Text>
                                        <Text style={[styles.modalValue, { color: colors.subText }]}>{selectedPlot.unit_location}</Text>
                                    </View>
                                )}

                                {selectedPlot.unit_description && (
                                    <View style={styles.modalRow}>
                                        <Text style={[styles.modalLabel, { color: colors.text }]}>Description:</Text>
                                        <Text style={[styles.modalValue, { color: colors.subText }]}>{selectedPlot.unit_description}</Text>
                                    </View>
                                )}

                                {selectedPlot.plot_size && (
                                    <View style={styles.modalRow}>
                                        <Text style={[styles.modalLabel, { color: colors.text }]}>Size:</Text>
                                        <Text style={[styles.modalValue, { color: colors.subText }]}>{selectedPlot.plot_size} sq yd</Text>
                                    </View>
                                )}

                                {(selectedPlot.width && selectedPlot.length) && (
                                    <View style={styles.modalRow}>
                                        <Text style={[styles.modalLabel, { color: colors.text }]}>Dimensions:</Text>
                                        <Text style={[styles.modalValue, { color: colors.subText }]}>
                                            {selectedPlot.width} FT × {selectedPlot.length} FT
                                        </Text>
                                    </View>
                                )}

                                {selectedPlot.price && !(
                                    (user?.role === 'channel_partner' || user?.role === 'independent_agent') &&
                                    selectedPlot.status === 'hold'
                                ) && (
                                        <View style={styles.modalRow}>
                                            <Text style={[styles.modalLabel, { color: colors.text }]}>Price:</Text>
                                            <Text style={[styles.modalValue, { color: colors.subText }]}>₹{selectedPlot.price.toLocaleString()}</Text>
                                        </View>
                                    )}

                                {selectedPlot.sold_to && (
                                    <View style={styles.modalRow}>
                                        <Text style={[styles.modalLabel, { color: colors.text }]}>Sold To:</Text>
                                        <Text style={[styles.modalValue, { color: colors.subText }]}>{selectedPlot.sold_to}</Text>
                                    </View>
                                )}

                                {selectedPlot.sold_by && (
                                    <View style={styles.modalRow}>
                                        <Text style={[styles.modalLabel, { color: colors.text }]}>Sold By:</Text>
                                        <Text style={[styles.modalValue, { color: colors.subText }]}>{selectedPlot.sold_by}</Text>
                                    </View>
                                )}

                                {(selectedPlot.status === 'sold' || selectedPlot.status === 'registry') && (
                                    <View style={styles.modalNote}>
                                        <Ionicons name="information-circle" size={16} color={theme === 'dark' ? '#EF4444' : '#E53935'} />
                                        <Text style={[styles.modalNoteText, { color: theme === 'dark' ? '#EF4444' : '#E53935' }]}>
                                            This unit is {selectedPlot.status} and cannot be edited
                                        </Text>
                                    </View>
                                )}
                            </View>

                            <TouchableOpacity
                                style={[styles.modalButton, { backgroundColor: colors.primary }]}
                                onPress={() => setShowPlotModal(false)}
                            >
                                <Text style={styles.modalButtonText}>Close</Text>
                            </TouchableOpacity>
                        </>
                    )}
                </View>
            </View>
        </Modal>
    );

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
                <Text style={[styles.headerTitle, { color: colors.text }]}>{title || 'Inventory Details'}</Text>
                <View style={styles.placeholderRight} />
            </View>

            {/* Content */}
            <View style={[styles.content, { backgroundColor: colors.background }]}>
                {renderContent()}
            </View>

            {/* Decorative Circle */}
            <View style={[styles.decorativeCircle, { backgroundColor: theme === 'dark' ? '#38BDF8' : '#0056D2', opacity: 0.1 }]} />

            {renderPlotModal()}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 16,
        borderBottomWidth: 1,
    },
    backButton: {
        padding: 4,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        textAlign: 'center',
    },
    placeholderRight: {
        width: 32,
    },
    content: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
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
        textAlign: 'center',
    },
    retryButton: {
        marginTop: 16,
        paddingHorizontal: 24,
        paddingVertical: 12,
        borderRadius: 8,
    },
    retryButtonText: {
        color: '#fff',
        fontSize: 14,
        fontWeight: '600',
    },
    infoCard: {
        borderRadius: 12,
        padding: 16,
        marginBottom: 16,
        ...Platform.select({
            ios: {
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
    infoHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: 16,
    },
    infoHeaderText: {
        flex: 1,
        marginLeft: 12,
    },
    projectName: {
        fontSize: 18,
        fontWeight: '700',
        marginBottom: 4,
    },
    projectDescription: {
        fontSize: 14,
    },
    infoDetails: {
        gap: 8,
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    infoIcon: {
        marginRight: 8,
        width: 16,
    },
    infoText: {
        fontSize: 14,
        flex: 1,
    },
    iconContainer: {
        width: 48,
        height: 48,
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
    },
    section: {
        marginBottom: 24,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '700',
        marginBottom: 12,
    },
    statusGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
    },
    statusCard: {
        flex: 1,
        minWidth: '45%',
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
    },
    statusValue: {
        fontSize: 24,
        fontWeight: '700',
        marginBottom: 4,
    },
    statusLabel: {
        fontSize: 13,
        fontWeight: '500',
    },
    blockCard: {
        borderRadius: 8,
        padding: 12,
        marginBottom: 8,
        borderWidth: 1,
    },
    blockHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    blockHeaderLeft: {
        flex: 1,
    },
    blockHeaderRight: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    blockName: {
        fontSize: 15,
        fontWeight: '600',
        marginBottom: 2,
    },
    blockBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
    },
    blockBadgeText: {
        fontSize: 12,
        fontWeight: '600',
    },
    blockInfo: {
        fontSize: 12,
    },
    plotGridWrapper: {
        marginTop: 12,
        paddingTop: 12,
        borderTopWidth: 1,
    },
    plotGridScrollContent: {
        paddingRight: 16,
    },
    plotGridInner: {
        alignSelf: 'flex-start',
    },
    plotGridRow: {
        flexDirection: 'row',
        marginBottom: 4,
    },
    plotItem: {
        width: 36,
        height: 36,
        borderRadius: 4,
        padding: 2,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 4,
        overflow: 'hidden',
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.15,
                shadowRadius: 1,
            },
            android: {
                elevation: 1,
            },
        }),
    },
    plotBlurOverlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        borderRadius: 4,
    },
    plotNumber: {
        fontSize: 10,
        fontWeight: '700',
        color: '#fff',
        marginBottom: 1,
    },
    plotStatusText: {
        fontSize: 5,
        fontWeight: '600',
        color: '#fff',
        textAlign: 'center',
    },
    decorativeCircle: {
        position: 'absolute',
        bottom: -20,
        left: -20,
        width: 80,
        height: 80,
        borderRadius: 40,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalContent: {
        borderRadius: 16,
        width: '100%',
        maxWidth: 400,
        ...Platform.select({
            ios: {
                shadowColor: '#000',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.3,
                shadowRadius: 8,
            },
            android: {
                elevation: 8,
            },
        }),
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 20,
        borderBottomWidth: 1,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: '700',
    },
    modalCloseButton: {
        padding: 4,
    },
    modalBody: {
        padding: 20,
        gap: 16,
    },
    modalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 16,
    },
    modalLabel: {
        fontSize: 15,
        fontWeight: '500',
        flex: 1,
    },
    modalValue: {
        fontSize: 15,
        fontWeight: '600',
        flex: 2,
        textAlign: 'right',
    },
    modalStatusBadge: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
    },
    modalStatusText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#fff',
    },
    modalButton: {
        margin: 20,
        marginTop: 0,
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
    },
    modalButtonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
    modalNote: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 8,
    },
    modalNoteText: {
        fontSize: 12,
        flex: 1,
    },
});
