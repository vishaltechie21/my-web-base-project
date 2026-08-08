import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  StatusBar,
  Platform
} from 'react-native';
import { Ionicons, FontAwesome } from '@expo/vector-icons';
import { useTheme } from '../../context/ThemeContext';
import { useHRMS } from '../../hooks/useHRMS';

export default function PerformanceScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { performanceStats } = useHRMS();

  const rating = performanceStats?.rating ?? 4.7;
  const kpis = performanceStats?.kpis || [];

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <SafeAreaView style={[styles.safeArea, { paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 }]}>
        {/* Top Navbar */}
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerBtn}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>My Performance & KPIs</Text>
          <View style={{ width: 24 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Overall Rating Card */}
          <View style={[styles.ratingCard, { backgroundColor: colors.primary }]}>
            <Text style={styles.ratingPeriod}>CYCLE: {performanceStats?.review_period || 'Q2 2026'}</Text>
            <View style={styles.ratingScoreRow}>
              <Text style={styles.ratingScore}>{rating}</Text>
              <Text style={styles.ratingMax}> / 5.0</Text>
            </View>

            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <FontAwesome
                  key={star}
                  name={star <= Math.floor(rating) ? 'star' : star - rating < 1 ? 'star-half-o' : 'star-o'}
                  size={20}
                  color="#FBBF24"
                  style={{ marginRight: 4 }}
                />
              ))}
            </View>
            <Text style={styles.ratingBadge}>EXCEEDS EXPECTATIONS</Text>
          </View>

          {/* KPI Targets Breakdown */}
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Key Performance Indicators (KPIs)</Text>
          {kpis.map((kpi, idx) => {
            const percent = Math.min(100, Math.round((kpi.achieved / kpi.target) * 100));
            return (
              <View
                key={idx}
                style={[styles.kpiCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
              >
                <View style={styles.kpiHeader}>
                  <Text style={[styles.kpiTitle, { color: colors.text }]}>{kpi.title}</Text>
                  <Text style={[styles.kpiVal, { color: colors.primary }]}>
                    {kpi.achieved} / {kpi.target} {kpi.unit}
                  </Text>
                </View>

                {/* Progress Bar */}
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressBar,
                      { width: `${percent}%`, backgroundColor: percent >= 100 ? '#10B981' : colors.primary }
                    ]}
                  />
                </View>

                <View style={styles.kpiFooter}>
                  <Text style={[styles.kpiPercent, { color: colors.subText }]}>{percent}% Completed</Text>
                  <Text style={[styles.kpiStatus, { color: percent >= 100 ? '#10B981' : colors.subText }]}>
                    {percent >= 100 ? 'Target Achieved 🎉' : 'In Progress'}
                  </Text>
                </View>
              </View>
            );
          })}

          {/* Supervisor / Manager Feedback */}
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Manager Review Feedback</Text>
          <View style={[styles.feedbackCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
            <View style={styles.feedbackHeader}>
              <Ionicons name="chatbubbles-outline" size={20} color={colors.primary} />
              <Text style={[styles.feedbackTitle, { color: colors.text }]}>Supervisor Comments</Text>
            </View>
            <Text style={[styles.feedbackBody, { color: colors.subText }]}>
              {performanceStats?.manager_feedback ||
                'Consistently meets lead conversion targets and maintains great responsiveness with prospective property buyers.'}
            </Text>
          </View>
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
  ratingCard: {
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
  },
  ratingPeriod: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    opacity: 0.8,
    marginBottom: 8,
  },
  ratingScoreRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  ratingScore: {
    color: '#FFF',
    fontSize: 42,
    fontWeight: '800',
  },
  ratingMax: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 18,
    fontWeight: '600',
  },
  starsRow: {
    flexDirection: 'row',
    marginVertical: 10,
  },
  ratingBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    color: '#FFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 12,
  },
  kpiCard: {
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    marginBottom: 12,
  },
  kpiHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  kpiTitle: {
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
  },
  kpiVal: {
    fontSize: 13,
    fontWeight: '700',
  },
  progressTrack: {
    height: 8,
    backgroundColor: 'rgba(0,0,0,0.06)',
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressBar: {
    height: '100%',
    borderRadius: 4,
  },
  kpiFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  kpiPercent: {
    fontSize: 11,
  },
  kpiStatus: {
    fontSize: 11,
    fontWeight: '600',
  },
  feedbackCard: {
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    marginBottom: 20,
  },
  feedbackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  feedbackTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginLeft: 8,
  },
  feedbackBody: {
    fontSize: 12,
    lineHeight: 18,
  },
});
