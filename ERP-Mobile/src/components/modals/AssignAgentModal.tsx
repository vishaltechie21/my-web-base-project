import React, { useState, useEffect, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    Modal,
    TouchableOpacity,
    FlatList,
    ActivityIndicator,
    Image,
    Alert
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { UserService, AgentListItem } from '../../services/userService';
import { useAuth } from '../../hooks/useAuth';

interface AssignAgentModalProps {
    visible: boolean;
    onClose: () => void;
    onAssign: (agentId: string, agentName: string) => Promise<void>;
}

export default function AssignAgentModal({ visible, onClose, onAssign }: AssignAgentModalProps) {
    const { theme, colors } = useTheme();
    const { user } = useAuth();
    const [agents, setAgents] = useState<AgentListItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
    const [assigning, setAssigning] = useState(false);

    const fetchAgents = useCallback(async () => {
        if (!user) return;
        try {
            setLoading(true);
            const { agents: fetchedAgents } = await UserService.listAgents(user.id, user.role);
            setAgents(fetchedAgents);
        } catch (error) {
            console.error('Error fetching agents:', error);
            Alert.alert('Error', 'Failed to load agents');
        } finally {
            setLoading(false);
        }
    }, [user]);

    useEffect(() => {
        if (visible && user) {
            fetchAgents();
        }
        if (!visible) {
            setSelectedAgentId(null);
        }
    }, [visible, user, fetchAgents]);

    const handleAssign = async () => {
        if (!selectedAgentId) return;
        
        const selectedAgent = agents.find(a => a.id === selectedAgentId);
        if (!selectedAgent) return;

        try {
            setAssigning(true);
            await onAssign(selectedAgentId, selectedAgent.name);
            onClose();
        } catch (error) {
            console.error('Error assigning agent:', error);
            Alert.alert('Error', 'Failed to assign agent');
        } finally {
            setAssigning(false);
        }
    };

    const renderAgentItem = ({ item }: { item: AgentListItem }) => {
        const isSelected = selectedAgentId === item.id;
        const initials = item.name
            .split(' ')
            .map((n) => n[0])
            .join('')
            .toUpperCase()
            .substring(0, 2);

        return (
            <TouchableOpacity
                style={[
                    styles.agentItem,
                    { 
                        backgroundColor: isSelected ? (theme === 'dark' ? '#1e3a8a' : '#eff6ff') : colors.cardBackground,
                        borderColor: isSelected ? colors.primary : colors.border
                    }
                ]}
                onPress={() => setSelectedAgentId(item.id)}
            >
                <View style={[styles.avatar, { backgroundColor: theme === 'dark' ? colors.iconBackground : '#e0f2fe' }]}>
                    {item.profile_image ? (
                        <Image source={{ uri: item.profile_image }} style={styles.avatarImage} />
                    ) : (
                        <Text style={[styles.avatarText, { color: colors.primary }]}>{initials}</Text>
                    )}
                </View>
                
                <View style={styles.agentInfo}>
                    <Text style={[styles.agentName, { color: colors.text }]}>{item.name}</Text>
                    <Text style={[styles.agentEmail, { color: colors.subText }]}>{item.email}</Text>
                </View>

                {isSelected && (
                    <View style={styles.checkIcon}>
                        <Ionicons name="checkmark-circle" size={24} color={colors.primary} />
                    </View>
                )}
            </TouchableOpacity>
        );
    };

    return (
        <Modal
            visible={visible}
            animationType="slide"
            transparent={true}
            onRequestClose={onClose}
        >
            <View style={styles.modalOverlay}>
                <View style={[styles.modalContent, { backgroundColor: colors.background }]}>
                    <View style={[styles.header, { borderBottomColor: colors.border }]}>
                        <Text style={[styles.title, { color: colors.text }]}>Assign to Agent</Text>
                        <TouchableOpacity onPress={onClose} style={styles.closeButton}>
                            <Ionicons name="close" size={24} color={colors.text} />
                        </TouchableOpacity>
                    </View>

                    {loading ? (
                        <View style={styles.centerContainer}>
                            <ActivityIndicator size="large" color={colors.primary} />
                        </View>
                    ) : (
                        <FlatList
                            data={agents}
                            keyExtractor={(item) => item.id}
                            renderItem={renderAgentItem}
                            contentContainerStyle={styles.listContent}
                            ListEmptyComponent={
                                <View style={styles.centerContainer}>
                                    <Text style={[styles.emptyText, { color: colors.subText }]}>No agents found</Text>
                                </View>
                            }
                        />
                    )}

                    <View style={[styles.footer, { borderTopColor: colors.border }]}>
                        <TouchableOpacity 
                            style={[styles.cancelButton, { borderColor: colors.border }]} 
                            onPress={onClose}
                        >
                            <Text style={[styles.cancelText, { color: colors.text }]}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity 
                            style={[
                                styles.assignButton, 
                                { backgroundColor: selectedAgentId ? colors.primary : (theme === 'dark' ? '#334155' : '#CBD5E1') }
                            ]} 
                            onPress={handleAssign}
                            disabled={!selectedAgentId || assigning}
                        >
                            {assigning ? (
                                <ActivityIndicator size="small" color={colors.white} />
                            ) : (
                                <Text style={[styles.assignText, { color: colors.white }]}>Assign</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        maxHeight: '80%',
        minHeight: '50%',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 16,
        borderBottomWidth: 1,
    },
    title: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    closeButton: {
        padding: 4,
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    listContent: {
        padding: 16,
    },
    agentItem: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        marginBottom: 8,
    },
    avatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
        overflow: 'hidden',
    },
    avatarImage: {
        width: 40,
        height: 40,
    },
    avatarText: {
        fontSize: 16,
        fontWeight: 'bold',
    },
    agentInfo: {
        flex: 1,
    },
    agentName: {
        fontSize: 16,
        fontWeight: '600',
        marginBottom: 2,
    },
    agentEmail: {
        fontSize: 12,
    },
    checkIcon: {
        marginLeft: 8,
    },
    emptyText: {
        fontSize: 16,
    },
    footer: {
        flexDirection: 'row',
        padding: 16,
        borderTopWidth: 1,
        gap: 12,
    },
    cancelButton: {
        flex: 1,
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        alignItems: 'center',
    },
    cancelText: {
        fontSize: 16,
        fontWeight: '600',
    },
    assignButton: {
        flex: 1,
        padding: 12,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    assignText: {
        fontSize: 16,
        fontWeight: '600',
    },
});
