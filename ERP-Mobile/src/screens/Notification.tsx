import React from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    SafeAreaView,
    Platform,
    StatusBar,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons, Octicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

interface NotificationItemProps {
    icon: React.ReactNode;
    title: string;
    description: string;
    time: string;
}

const NotificationItem = ({ icon, title, description, time }: NotificationItemProps) => {
    const { colors } = useTheme();
    return (
        <View style={[styles.notificationItem, { backgroundColor: colors.cardBackground }]}>
            <View style={styles.iconContainer}>
                {icon}
            </View>
            <View style={styles.contentContainer}>
                <View style={styles.headerRow}>
                    <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
                    <Text style={[styles.time, { color: colors.subText }]}>{time}</Text>
                </View>
                <Text style={[styles.description, { color: colors.subText }]}>{description}</Text>
            </View>
        </View>
    );
};

type Props = {
    navigation: any;
};

export default function NotificationScreen({ navigation }: Props) {
    const { theme, colors } = useTheme();

    return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} backgroundColor={colors.headerBackground} />
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                {/* Header */}
                <View style={[styles.header, { backgroundColor: colors.headerBackground, borderBottomColor: colors.border }]}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerButton}>
                        <Ionicons name="chevron-back" size={24} color={colors.text} />
                    </TouchableOpacity>
                    <Text style={[styles.headerTitle, { color: colors.text }]}>Notification</Text>
                    <View style={{ width: 32 }} />
                </View>

                {/* Today Section */}
                <Text style={[styles.sectionHeader, { color: colors.text }]}>Today</Text>
                <NotificationItem
                    icon={<MaterialCommunityIcons name="calendar-check-outline" size={22} color={colors.primary} />}
                    title="Tour Booked Successfully"
                    description="Lorem Ipsum is simply dummy text of the printing and typesetting industry. Lorem Ipsum has been the industry&apos;s standard."
                    time="1hr"
                />
                <NotificationItem
                    icon={<MaterialCommunityIcons name="decagram-outline" size={22} color={colors.primary} />}
                    title="Exclusive Offers Inside"
                    description="Lorem Ipsum is simply dummy text of the printing and typesetting industry. Lorem Ipsum has been the industry&apos;s standard."
                    time="1hr"
                />
                <NotificationItem
                    icon={<Octicons name="star" size={22} color={colors.primary} />}
                    title="Property Review Request"
                    description="Lorem Ipsum is simply dummy text of the printing and typesetting industry. Lorem Ipsum has been the industry&apos;s standard."
                    time="1hr"
                />

                {/* Yesterday Section */}
                <Text style={[styles.sectionHeader, { marginTop: 20, color: colors.text }]}>Yesterday</Text>
                <NotificationItem
                    icon={<MaterialCommunityIcons name="calendar-check-outline" size={22} color={colors.primary} />}
                    title="Tour Booked Successfully"
                    description="Lorem Ipsum is simply dummy text of the printing and typesetting industry. Lorem Ipsum has been the industry&apos;s standard."
                    time="1hr"
                />
                <NotificationItem
                    icon={<MaterialCommunityIcons name="decagram-outline" size={22} color={colors.primary} />}
                    title="Exclusive Offers Inside"
                    description="Lorem Ipsum is simply dummy text of the printing and typesetting industry. Lorem Ipsum has been the industry&apos;s standard."
                    time="1hr"
                />
                {/* Decorative circle for style matching design */}
                <View style={[styles.decorativeCircle, { backgroundColor: colors.primary, opacity: 0.2 }]} />
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingBottom: 40,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 16,
        marginBottom: 10,
        borderBottomWidth: 1,
        borderBottomColor: 'transparent', // Default transparent until styled
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
    },
    headerButton: {
        padding: 4,
    },
    sectionHeader: {
        fontSize: 16,
        fontWeight: '700',
        marginBottom: 16,
    },
    notificationItem: {
        flexDirection: 'row',
        borderRadius: 12,
        padding: 16,
        marginBottom: 12,
    },
    iconContainer: {
        marginRight: 12,
        justifyContent: 'flex-start',
        paddingTop: 2,
    },
    contentContainer: {
        flex: 1,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 4,
    },
    title: {
        fontSize: 15,
        fontWeight: '700',
        flex: 1,
        marginRight: 8,
    },
    time: {
        fontSize: 12,
    },
    description: {
        fontSize: 13,
        lineHeight: 18,
    },
    decorativeCircle: {
        position: 'absolute',
        bottom: -20,
        left: -20,
        width: 60,
        height: 60,
        borderRadius: 30,
    }
});
