import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    Modal,
    TouchableOpacity,
    TextInput,
    Platform,
    ScrollView
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTheme } from '../../context/ThemeContext';

type TaskType = 'Call' | 'Meeting' | 'Email' | null;

interface CreateTaskModalProps {
    visible: boolean;
    onClose: () => void;
}

export default function CreateTaskModal({ visible, onClose }: CreateTaskModalProps) {
    const { theme, colors } = useTheme();
    const [selectedType, setSelectedType] = useState<TaskType>(null);

    // Form State
    const [subject, setSubject] = useState('');
    const [priority, setPriority] = useState('Normal');
    const [showPriorityPicker, setShowPriorityPicker] = useState(false);
    const [date, setDate] = useState(new Date());
    const [datePickerVisible, setDatePickerVisible] = useState(false);
    const [time, setTime] = useState(new Date());
    const [timePickerVisible, setTimePickerVisible] = useState(false);
    const [description, setDescription] = useState('');

    const resetForm = () => {
        setSubject('');
        setPriority('Normal');
        setDate(new Date());
        setTime(new Date());
        setDescription('');
        setSelectedType(null);
    };

    const handleClose = () => {
        resetForm();
        onClose();
    };

    const handleTypeSelect = (type: TaskType) => {
        setSelectedType(type);
    };

    const handleCreateTask = () => {
        // Implement task creation logic here
        console.log('Task Created:', {
            type: selectedType,
            subject,
            priority,
            date,
            time,
            description
        });
        handleClose();
    };

    const formatDate = (date: Date) => {
        return date.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' }).replace(/\//g, '-');
    };

    const formatTime = (time: Date) => {
        return time.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
    };

    const renderSelectionView = () => (
        <View style={styles.selectionContainer}>
            <TouchableOpacity
                style={[styles.typeCard, { backgroundColor: colors.info }]}
                onPress={() => handleTypeSelect('Call')}
            >
                <View style={[styles.iconCircle, { backgroundColor: colors.white }]}>
                    <Ionicons name="call" size={24} color={colors.info} />
                </View>
                <Text style={[styles.cardTitle, { color: colors.white }]}>Call Task</Text>
                <Text style={[styles.cardSubtitle, { color: colors.white + 'CC' }]}>Schedule a meeting with date and time</Text>
            </TouchableOpacity>

            <TouchableOpacity
                style={[styles.typeCard, { backgroundColor: colors.success }]}
                onPress={() => handleTypeSelect('Meeting')}
            >
                <View style={[styles.iconCircle, { backgroundColor: colors.white }]}>
                    <Ionicons name="calendar" size={24} color={colors.success} />
                </View>
                <Text style={[styles.cardTitle, { color: colors.white }]}>Meeting Task</Text>
                <Text style={[styles.cardSubtitle, { color: colors.white + 'CC' }]}>Schedule a meeting with date and time</Text>
            </TouchableOpacity>

            <TouchableOpacity
                style={[styles.typeCard, { backgroundColor: colors.primary }]}
                onPress={() => handleTypeSelect('Email')}
            >
                <View style={[styles.iconCircle, { paddingLeft: 2, backgroundColor: colors.white }]}>
                    <MaterialCommunityIcons name="at" size={24} color={colors.primary} />
                </View>
                <Text style={[styles.cardTitle, { color: colors.white }]}>Email Task</Text>
                <Text style={[styles.cardSubtitle, { color: colors.white + 'CC' }]}>Schedule a meeting with date and time</Text>
            </TouchableOpacity>
        </View>
    );

    const renderFormView = () => (
        <ScrollView style={styles.formContainer} contentContainerStyle={{ paddingBottom: 20 }}>
            <View style={styles.formHeader}>
                <TouchableOpacity onPress={() => setSelectedType(null)} style={styles.backButton}>
                    <Ionicons name="chevron-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <View>
                    <Text style={[styles.formTitle, { color: colors.text }]}>{selectedType} Task Information</Text>
                    <Text style={[styles.formSubtitle, { color: colors.subText }]}>Fill in the task details</Text>
                </View>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            {/* Task Subject */}
            <View style={styles.inputGroup}>
                <Text style={[styles.label, { color: colors.text }]}>Task Subject <Text style={styles.required}>*</Text></Text>
                <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                    placeholder="Enter task name"
                    placeholderTextColor={colors.subText}
                    value={subject}
                    onChangeText={setSubject}
                />
            </View>

            {/* Task Type */}
            <View style={styles.inputGroup}>
                <Text style={[styles.label, { color: colors.text }]}>Task Type</Text>
                <View style={[styles.input, { borderColor: colors.border, backgroundColor: colors.background, justifyContent: 'center' }]}>
                    <Text style={{ color: colors.text }}>{selectedType}</Text>
                </View>
            </View>

            {/* Task Priority */}
            <View style={styles.inputGroup}>
                <Text style={[styles.label, { color: colors.text }]}>Task Priority</Text>
                <TouchableOpacity
                    style={[styles.input, { borderColor: colors.border, backgroundColor: colors.background, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}
                    onPress={() => setShowPriorityPicker(true)}
                >
                    <Text style={{ color: colors.text }}>{priority}</Text>
                    <Ionicons name="chevron-down" size={20} color={colors.subText} />
                </TouchableOpacity>
            </View>

            {/* Priority Picker Modal */}
            <Modal
                transparent={true}
                visible={showPriorityPicker}
                animationType="fade"
                onRequestClose={() => setShowPriorityPicker(false)}
            >
                <TouchableOpacity
                    style={styles.pickerOverlay}
                    activeOpacity={1}
                    onPress={() => setShowPriorityPicker(false)}
                >
                    <View style={[styles.pickerContent, { backgroundColor: colors.cardBackground, shadowColor: colors.text }]}>
                        {['Low', 'Normal', 'High', 'Urgent'].map((p) => (
                            <TouchableOpacity
                                key={p}
                                style={[styles.pickerItem, { borderBottomColor: colors.border }]}
                                onPress={() => {
                                    setPriority(p);
                                    setShowPriorityPicker(false);
                                }}
                            >
                                <Text style={[styles.pickerText, { color: colors.text }]}>{p}</Text>
                                {priority === p && <Ionicons name="checkmark" size={18} color={colors.primary} />}
                            </TouchableOpacity>
                        ))}
                    </View>
                </TouchableOpacity>
            </Modal>

            {/* Date */}
            <View style={styles.inputGroup}>
                <Text style={[styles.label, { color: colors.text }]}>Date</Text>
                <TouchableOpacity
                    style={[styles.input, { borderColor: colors.border, backgroundColor: colors.background, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}
                    onPress={() => setDatePickerVisible(true)}
                >
                    <Text style={{ color: colors.text }}>{formatDate(date)}</Text>
                    <Ionicons name="calendar-outline" size={20} color={colors.subText} />
                </TouchableOpacity>
                {datePickerVisible && (
                    <DateTimePicker
                        value={date}
                        mode="date"
                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                        onChange={(event, selectedDate) => {
                            setDatePickerVisible(false);
                            if (selectedDate) setDate(selectedDate);
                        }}
                    />
                )}
            </View>

            {/* Time */}
            <View style={styles.inputGroup}>
                <Text style={[styles.label, { color: colors.text }]}>Time</Text>
                <TouchableOpacity
                    style={[styles.input, { borderColor: colors.border, backgroundColor: colors.background, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}
                    onPress={() => setTimePickerVisible(true)}
                >
                    <Text style={{ color: colors.text }}>{formatTime(time)}</Text>
                    <Ionicons name="time-outline" size={20} color={colors.subText} />
                </TouchableOpacity>
                {timePickerVisible && (
                    <DateTimePicker
                        value={time}
                        mode="time"
                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                        onChange={(event, selectedTime) => {
                            setTimePickerVisible(false);
                            if (selectedTime) setTime(selectedTime);
                        }}
                    />
                )}
            </View>

            {/* Description */}
            <View style={styles.inputGroup}>
                <Text style={[styles.label, { color: colors.text }]}>Description</Text>
                <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background, height: 100, textAlignVertical: 'top' }]}
                    placeholder="Enter description"
                    placeholderTextColor={colors.subText}
                    multiline
                    numberOfLines={4}
                    value={description}
                    onChangeText={setDescription}
                />
            </View>

            {/* Buttons */}
            <View style={styles.buttonContainer}>
                <TouchableOpacity style={[styles.button, styles.cancelButton, { borderColor: colors.border }]} onPress={handleClose}>
                    <Text style={[styles.buttonText, { color: colors.text }]}>Close Task</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.button, styles.createButton, { backgroundColor: colors.primary, borderColor: colors.primary }]} onPress={handleCreateTask}>
                    <Ionicons name="add" size={18} color={colors.white} style={{ marginRight: 4 }} />
                    <Text style={[styles.buttonText, { color: colors.white }]}>Create Task</Text>
                </TouchableOpacity>
            </View>

            <View style={{ height: 40 }} />
        </ScrollView>
    );

    return (
        <Modal
            visible={visible}
            transparent={true}
            animationType="slide"
            onRequestClose={handleClose}
        >
            <View style={styles.modalOverlay}>
                <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
                    <View style={[styles.dragHandle, { backgroundColor: theme === 'dark' ? '#334155' : '#E2E8F0' }]} />
                    {selectedType ? renderFormView() : renderSelectionView()}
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
        paddingHorizontal: 20,
        paddingTop: 10,
        maxHeight: '90%',
        minHeight: '50%',
        width: '100%',
    },
    dragHandle: {
        width: 40,
        height: 5,
        borderRadius: 2.5,
        alignSelf: 'center',
        marginBottom: 20,
    },
    selectionContainer: {
        gap: 16,
        paddingBottom: 40,
    },
    typeCard: {
        borderRadius: 12,
        padding: 24,
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconCircle: {
        width: 50,
        height: 50,
        borderRadius: 25,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
    },
    cardTitle: {
        fontSize: 16,
        fontWeight: 'bold',
        marginBottom: 4,
    },
    cardSubtitle: {
        fontSize: 12,
    },
    formContainer: {
        flex: 1,
    },
    formHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 16,
    },
    backButton: {
        marginRight: 12,
        padding: 4,
    },
    formTitle: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    formSubtitle: {
        fontSize: 12,
    },
    divider: {
        height: 1,
        marginBottom: 20,
    },
    inputGroup: {
        marginBottom: 16,
    },
    label: {
        fontSize: 14,
        fontWeight: '600',
        marginBottom: 8,
    },
    required: {
        color: 'red',
    },
    input: {
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 12,
        fontSize: 14,
    },
    buttonContainer: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 10,
    },
    button: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 14,
        borderRadius: 30, // Pill shape
        borderWidth: 1,
    },
    cancelButton: {
        backgroundColor: 'transparent',
    },
    createButton: {
    },
    buttonText: {
        fontWeight: '600',
        fontSize: 14,
    },
    pickerOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    pickerContent: {
        width: '80%',
        borderRadius: 12,
        padding: 8,
        elevation: 5,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3.84,
    },
    pickerItem: {
        paddingVertical: 12,
        paddingHorizontal: 16,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottomWidth: 1,
    },
    pickerText: {
        fontSize: 16,
    },
});
