import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  StatusBar,
  Platform,
  Alert
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useHRMS } from '../../hooks/useHRMS';
import { vibrate } from '../../utils/haptics';

export default function PayslipsScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { payslips } = useHRMS();

  const latestSlip = payslips[0];

  const handleDownloadSlip = (month: string, year: number) => {
    vibrate();
    Alert.alert('Payslip Downloaded', `Salary slip for ${month} ${year} has been downloaded to your device.`);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <SafeAreaView style={[styles.safeArea, { paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 }]}>
        {/* Top Navbar */}
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerBtn}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Payroll & Payslips</Text>
          <View style={{ width: 24 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Latest Salary Overview Banner */}
          {latestSlip && (
            <View style={[styles.summaryCard, { backgroundColor: colors.primary }]}>
              <Text style={styles.summaryMonth}>CURRENT PAYROLL • {latestSlip.month.toUpperCase()} {latestSlip.year}</Text>
              <Text style={styles.summaryAmount}>₹{latestSlip.net_salary.toLocaleString('en-IN')}</Text>
              <Text style={styles.summarySub}>Net Disbursed Amount</Text>

              <View style={styles.divider} />

              <View style={styles.breakdownRow}>
                <View style={styles.breakdownItem}>
                  <Text style={styles.breakdownLbl}>Basic Pay</Text>
                  <Text style={styles.breakdownVal}>₹{latestSlip.basic_salary.toLocaleString('en-IN')}</Text>
                </View>

                <View style={styles.breakdownItem}>
                  <Text style={styles.breakdownLbl}>Allowances</Text>
                  <Text style={styles.breakdownVal}>₹{latestSlip.allowances.toLocaleString('en-IN')}</Text>
                </View>

                <View style={styles.breakdownItem}>
                  <Text style={styles.breakdownLbl}>Deductions (TDS/PF)</Text>
                  <Text style={styles.breakdownVal}>-₹{latestSlip.deductions.toLocaleString('en-IN')}</Text>
                </View>
              </View>
            </View>
          )}

          {/* Payslip History List */}
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Salary Slip History</Text>
          {payslips.map((slip) => (
            <View
              key={slip.id}
              style={[styles.slipCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
            >
              <View style={styles.slipIconBox}>
                <MaterialCommunityIcons name="file-document-outline" size={28} color={colors.primary} />
              </View>

              <View style={styles.slipInfo}>
                <Text style={[styles.slipMonth, { color: colors.text }]}>
                  {slip.month} {slip.year} Payslip
                </Text>
                <Text style={[styles.slipAmount, { color: colors.subText }]}>
                  Net Salary: ₹{slip.net_salary.toLocaleString('en-IN')}
                </Text>
              </View>

              <TouchableOpacity
                style={[styles.downloadBtn, { backgroundColor: colors.primary + '15' }]}
                onPress={() => handleDownloadSlip(slip.month, slip.year)}
              >
                <Ionicons name="download-outline" size={18} color={colors.primary} />
                <Text style={[styles.downloadBtnText, { color: colors.primary }]}>PDF</Text>
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerBtn: {
    padding: 4,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  summaryCard: {
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
  },
  summaryMonth: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    opacity: 0.8,
    marginBottom: 6,
  },
  summaryAmount: {
    color: '#FFF',
    fontSize: 32,
    fontWeight: '800',
  },
  summarySub: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.2)',
    marginVertical: 14,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  breakdownItem: {},
  breakdownLbl: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 10,
    fontWeight: '600',
  },
  breakdownVal: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },
  slipCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  slipIconBox: {
    marginRight: 12,
  },
  slipInfo: {
    flex: 1,
  },
  slipMonth: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  slipAmount: {
    fontSize: 12,
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  downloadBtnText: {
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 4,
  },
});
