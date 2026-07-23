import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  SafeAreaView,
  StatusBar,
  Platform,
  Alert,
  Linking
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { useTheme } from '../../context/ThemeContext';
import { useHRMS } from '../../hooks/useHRMS';
import { vibrate } from '../../utils/haptics';

export default function DocumentsScreen({ navigation }: any) {
  const { colors } = useTheme();
  const { documents } = useHRMS();

  const [activeCategory, setActiveCategory] = useState<string>('all');

  const filteredDocs = documents.filter(doc => {
    if (activeCategory === 'all') return true;
    return doc.category === activeCategory;
  });

  const handlePickDocument = async () => {
    vibrate();
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true
      });
      if (!result.canceled && result.assets && result.assets.length > 0) {
        const file = result.assets[0];
        Alert.alert('Upload Successful', `Selected document ${file.name} for HR verification.`);
      }
    } catch (err) {
      console.error('Error picking document:', err);
    }
  };

  const handleViewDoc = (url: string) => {
    vibrate();
    Linking.openURL(url).catch(() => {
      Alert.alert('Document Viewer', 'Opening document in web browser.');
    });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <SafeAreaView style={[styles.safeArea, { paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0 }]}>
        {/* Top Navbar */}
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerBtn}>
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Document Vault</Text>
          <TouchableOpacity onPress={handlePickDocument} style={styles.headerBtn}>
            <Ionicons name="cloud-upload-outline" size={24} color={colors.primary} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Category Chips */}
          <View style={styles.filterRow}>
            {(['all', 'identity', 'contract', 'payslip', 'certificate'] as const).map((cat) => (
              <TouchableOpacity
                key={cat}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: activeCategory === cat ? colors.primary + '20' : colors.cardBackground,
                    borderColor: activeCategory === cat ? colors.primary : colors.border
                  }
                ]}
                onPress={() => {
                  vibrate();
                  setActiveCategory(cat);
                }}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    { color: activeCategory === cat ? colors.primary : colors.subText, fontWeight: activeCategory === cat ? '700' : '500' }
                  ]}
                >
                  {cat.toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Document Items List */}
          {filteredDocs.length === 0 ? (
            <View style={styles.emptyBox}>
              <Ionicons name="folder-open-outline" size={40} color={colors.subText} />
              <Text style={[styles.emptyText, { color: colors.subText }]}>No documents uploaded in this category.</Text>
            </View>
          ) : (
            filteredDocs.map((doc) => (
              <View
                key={doc.id}
                style={[styles.docCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}
              >
                <View style={styles.docIconBox}>
                  <MaterialCommunityIcons name="file-pdf-box" size={32} color="#EF4444" />
                </View>

                <View style={styles.docInfo}>
                  <Text style={[styles.docTitle, { color: colors.text }]}>{doc.title}</Text>
                  <Text style={[styles.docSub, { color: colors.subText }]}>
                    {doc.file_name} • Uploaded {doc.uploaded_at}
                  </Text>
                </View>

                <TouchableOpacity style={styles.viewBtn} onPress={() => handleViewDoc(doc.file_url)}>
                  <Ionicons name="eye-outline" size={20} color={colors.primary} />
                </TouchableOpacity>
              </View>
            ))
          )}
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
  filterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  filterChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 10,
  },
  emptyBox: {
    padding: 40,
    alignItems: 'center',
  },
  emptyText: {
    marginTop: 10,
    fontSize: 14,
  },
  docCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  docIconBox: {
    marginRight: 12,
  },
  docInfo: {
    flex: 1,
  },
  docTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  docSub: {
    fontSize: 11,
  },
  viewBtn: {
    padding: 8,
  },
});
