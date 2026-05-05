import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    TextInput,
    Platform,
    ScrollView,
    Modal,
    SafeAreaView,
    StatusBar
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTheme } from '../context/ThemeContext';

type TaskType = 'Call' | 'Meeting' | 'Email' | null;

type Props = {
    navigation: any;
    route: any;
};

export default function CreateTaskScreen({ navigation, route }: Props) {
    const { theme, colors } = useTheme();
    // Pre-select type if passed in params, or none
    const initialType = route.params?.type as TaskType || null;
    const [selectedType, setSelectedType] = useState<TaskType>(initialType);

    // Form State
    const [subject, setSubject] = useState('');
    const [priority, setPriority] = useState('Normal');
    const [showPriorityPicker, setShowPriorityPicker] = useState(false);
    const [date, setDate] = useState(new Date());
    const [datePickerVisible, setDatePickerVisible] = useState(false);
    const [time, setTime] = useState(new Date());
    const [timePickerVisible, setTimePickerVisible] = useState(false);
    const [description, setDescription] = useState('');
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});

    const handleClose = () => {
        navigation.goBack();
    };

    const handleTypeSelect = (type: TaskType) => {
        setSelectedType(type);
    };

    const handleCreateTask = () => {
        const errors: Record<string, string> = {};
        if (!subject.trim()) errors.subject = 'Subject is required';
        
        setFormErrors(errors);
        if (Object.keys(errors).length > 0) return;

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
        <ScrollView contentContainerStyle={styles.selectionContainer}>
            <Text style={[styles.pageTitle, { color: colors.text }]}>Create New Task</Text>
            <Text style={[styles.pageSubtitle, { color: colors.subText }]}>Select the type of task you want to create</Text>

            <View style={{ height: 20 }} />

            <TouchableOpacity
                style={[styles.typeCard, { backgroundColor: '#0284C7' }]}
                onPress={() => handleTypeSelect('Call')}
            >
                <View style={styles.iconCircle}>
                    <Ionicons name="call" size={24} color="#0284C7" />
                </View>
                <Text style={styles.cardTitle}>Call Task</Text>
                <Text style={styles.cardSubtitle}>Schedule a meeting with date and time</Text>
            </TouchableOpacity>

            <TouchableOpacity
                style={[styles.typeCard, { backgroundColor: '#059669' }]}
                onPress={() => handleTypeSelect('Meeting')}
            >
                <View style={styles.iconCircle}>
                    <Ionicons name="calendar" size={24} color="#059669" />
                </View>
                <Text style={styles.cardTitle}>Meeting Task</Text>
                <Text style={styles.cardSubtitle}>Schedule a meeting with date and time</Text>
            </TouchableOpacity>

            <TouchableOpacity
                style={[styles.typeCard, { backgroundColor: '#2563EB' }]}
                onPress={() => handleTypeSelect('Email')}
            >
                <View style={[styles.iconCircle, { paddingLeft: 2 }]}>
                    <MaterialCommunityIcons name="at" size={24} color="#2563EB" />
                </View>
                <Text style={styles.cardTitle}>Email Task</Text>
                <Text style={styles.cardSubtitle}>Schedule a meeting with date and time</Text>
            </TouchableOpacity>
        </ScrollView>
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
                <View style={styles.labelRow}>
                    <Text style={[styles.label, { color: colors.text }]}>Task Subject <Text style={styles.required}>*</Text></Text>
                    <Text style={styles.charCount}>{subject.length}/50</Text>
                </View>
                <TextInput
                    style={[
                        styles.input, 
                        { borderColor: formErrors.subject ? '#EF4444' : colors.border, color: colors.text, backgroundColor: colors.background },
                        formErrors.subject && { borderWidth: 1.5 }
                    ]}
                    placeholder="Enter task name"
                    placeholderTextColor={colors.subText}
                    value={subject}
                    onChangeText={(val) => {
                        setSubject(val);
                        if (formErrors.subject) setFormErrors(prev => {
                            const next = { ...prev };
                            delete next.subject;
                            return next;
                        });
                    }}
                    maxLength={50}
                />
                {formErrors.subject && <Text style={styles.errorText}>{formErrors.subject}</Text>}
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
                                {priority === p && <Ionicons name="checkmark" size={18} color={theme === 'dark' ? '#38BDF8' : '#0056D2'} />}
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
                <View style={styles.labelRow}>
                    <Text style={[styles.label, { color: colors.text }]}>Description</Text>
                    <Text style={styles.charCount}>{description.length}/500</Text>
                </View>
                <TextInput
                    style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background, height: 100, textAlignVertical: 'top' }]}
                    placeholder="Enter description"
                    placeholderTextColor={colors.subText}
                    multiline
                    numberOfLines={4}
                    value={description}
                    onChangeText={setDescription}
                    maxLength={500}
                />
            </View>

            {/* Buttons */}
            <View style={styles.buttonContainer}>
                <TouchableOpacity style={[styles.button, styles.cancelButton, { borderColor: colors.border }]} onPress={handleClose}>
                    <Text style={[styles.buttonText, { color: colors.text }]}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.button, styles.createButton, { backgroundColor: colors.primary, borderColor: colors.primary, borderWidth: 1 }]} onPress={handleCreateTask}>
                    <Ionicons name="add" size={18} color="#fff" style={{ marginRight: 4 }} />
                    <Text style={[styles.buttonText, { color: '#fff' }]}>Create Task</Text>
                </TouchableOpacity>
            </View>

            <View style={{ height: 40 }} />
        </ScrollView>
    );

    return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} backgroundColor={colors.headerBackground} />

            {/* Header */}
            <View style={[styles.header, { backgroundColor: colors.headerBackground, borderBottomColor: colors.border }]}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerBackButton}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Task Management</Text>
            </View>

            <View style={styles.content}>
                {selectedType ? renderFormView() : renderSelectionView()}
            </View>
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
        padding: 16,
        borderBottomWidth: 1,
    },
    headerBackButton: {
        marginRight: 16,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    content: {
        flex: 1,
        padding: 20,
    },
    selectionContainer: {
        gap: 16,
        paddingBottom: 40,
    },
    pageTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        marginBottom: 4,
    },
    pageSubtitle: {
        fontSize: 14,
        marginBottom: 10,
    },
    typeCard: {
        borderRadius: 12,
        padding: 24,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 8,
    },
    iconCircle: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: '#fff',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 12,
    },
    cardTitle: {
        color: '#fff',
        fontSize: 16,
        fontWeight: 'bold',
        marginBottom: 4,
    },
    cardSubtitle: {
        color: 'rgba(255, 255, 255, 0.8)',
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
    },
    labelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    charCount: {
        fontSize: 11,
        color: '#9CA3AF',
    },
    errorText: {
        color: '#EF4444',
        fontSize: 12,
        marginTop: 4,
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
        borderWidth: 1,
    },
    createButton: {
        // backgroundColor set via inline style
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
