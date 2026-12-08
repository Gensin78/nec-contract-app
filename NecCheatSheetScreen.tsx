import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  SafeAreaView,
} from 'react-native';

// UPDATE THIS IMPORT to match your existing Supabase client path
// e.g. import { supabase } from '../lib/supabase';
import { supabase } from '../lib/supabase';

type NecClause = {
  id: string;
  slug: string;
  section_number: number;
  section_name: string;
  situation_title: string;
  situation_keywords: string[];
  nec3_clause: string | null;
  nec4_clause: string | null;
  applicable_options: string[];
  pm_action_summary: string;
  key_differences_nec3_vs_nec4: string | null;
  timeframe_label: string | null;
  timeframe_days: number | null;
  has_deemed_acceptance: boolean;
  deemed_acceptance_rule: string | null;
  is_ce_trigger: boolean;
  linked_ce_clause: string | null;
};

type NecOption = {
  id: string;
  option_code: string;
  option_category: string;
  title_nec3: string | null;
  title_nec4: string | null;
  available_in_nec3: boolean;
  available_in_nec4: boolean;
  compatible_main_options: string[];
  summary: string;
  key_clauses: string | null;
};

type NecTerm = {
  id: string;
  nec3_term: string;
  nec4_term: string;
  notes: string | null;
};

type ActiveTab = 'clauses' | 'options' | 'terms';
type ContractVersion = 'NEC3' | 'NEC4';
type QuickFilter = 'all' | 'traps' | 'ce';

export default function NecCheatSheetScreen() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('clauses');
  const [version, setVersion] = useState<ContractVersion>('NEC4');
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [clauses, setClauses] = useState<NecClause[]>([]);
  const [options, setOptions] = useState<NecOption[]>([]);
  const [terms, setTerms] = useState<NecTerm[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedDiffId, setExpandedDiffId] = useState<string | null>(null);

  const fetchClauses = useCallback(async (query: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const trimmed = query.trim();
      if (trimmed.length > 0) {
        const { data, error } = await supabase.rpc('search_nec_clauses', {
          query_text: trimmed,
        });
        if (error) throw error;
        setClauses((data as NecClause[]) || []);
      } else {
        const { data, error } = await supabase
          .from('nec_clauses')
          .select('*')
          .order('section_number', { ascending: true });
        if (error) throw error;
        setClauses((data as NecClause[]) || []);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load NEC clauses.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchSecondaryTabs = useCallback(async () => {
    try {
      const [optRes, termRes] = await Promise.all([
        supabase.from('nec_options').select('*').order('option_code', { ascending: true }),
        supabase.from('nec_terminology_map').select('*'),
      ]);
      if (!optRes.error && optRes.data) setOptions(optRes.data as NecOption[]);
      if (!termRes.error && termRes.data) setTerms(termRes.data as NecTerm[]);
    } catch {
      // Handled gracefully
    }
  }, []);

  useEffect(() => {
    fetchSecondaryTabs();
  }, [fetchSecondaryTabs]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchClauses(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, fetchClauses]);

  const filteredClauses = clauses.filter((item) => {
    if (quickFilter === 'traps') return item.has_deemed_acceptance;
    if (quickFilter === 'ce') return item.is_ce_trigger;
    return true;
  });

  const renderClauseCard = ({ item }: { item: NecClause }) => {
    const activeClauseNum = version === 'NEC3' ? item.nec3_clause : item.nec4_clause;
    const otherClauseNum = version === 'NEC3' ? item.nec4_clause : item.nec3_clause;
    const isDiffExpanded = expandedDiffId === item.id;

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.sectionTag}>
            Sec {item.section_number} · {item.section_name}
          </Text>
          <View style={styles.clauseBadge}>
            <Text style={styles.clauseBadgeText}>
              {version}: {activeClauseNum || 'N/A'}
            </Text>
          </View>
        </View>

        <Text style={styles.cardTitle}>{item.situation_title}</Text>
        <Text style={styles.cardBody}>{item.pm_action_summary}</Text>

        {item.timeframe_label && (
          <View style={styles.metaRow}>
            <Text style={styles.metaLabel}>Timeframe: </Text>
            <Text style={styles.metaValue}>{item.timeframe_label}</Text>
          </View>
        )}

        {item.linked_ce_clause && (
          <View style={styles.cePill}>
            <Text style={styles.cePillText}>CE Trigger: {item.linked_ce_clause}</Text>
          </View>
        )}

        {item.has_deemed_acceptance && item.deemed_acceptance_rule && (
          <View style={styles.trapBox}>
            <Text style={styles.trapTitle}>DEEMED ACCEPTANCE TRAP</Text>
            <Text style={styles.trapBody}>{item.deemed_acceptance_rule}</Text>
          </View>
        )}

        {item.key_differences_nec3_vs_nec4 && (
          <TouchableOpacity
            style={styles.diffToggle}
            onPress={() => setExpandedDiffId(isDiffExpanded ? null : item.id)}
          >
            <Text style={styles.diffToggleText}>
              {isDiffExpanded ? 'Hide' : 'Show'} NEC3 vs NEC4 Difference ({version === 'NEC3' ? 'NEC4' : 'NEC3'}: {otherClauseNum || 'N/A'})
            </Text>
            {isDiffExpanded && (
              <Text style={styles.diffBody}>{item.key_differences_nec3_vs_nec4}</Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderOptionCard = ({ item }: { item: NecOption }) => {
    const title = version === 'NEC3' ? item.title_nec3 : item.title_nec4;
    const available = version === 'NEC3' ? item.available_in_nec3 : item.available_in_nec4;

    return (
      <View style={[styles.card, !available && styles.cardMuted]}>
        <View style={styles.cardHeader}>
          <Text style={styles.sectionTag}>{item.option_category}</Text>
          <View style={styles.clauseBadge}>
            <Text style={styles.clauseBadgeText}>Option {item.option_code}</Text>
          </View>
        </View>
        <Text style={styles.cardTitle}>
          {title || `${item.title_nec4 || item.title_nec3} (Not in ${version})`}
        </Text>
        <Text style={styles.cardBody}>{item.summary}</Text>
        {item.key_clauses && (
          <Text style={styles.metaLabel}>Key Clauses: {item.key_clauses}</Text>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header & Version Toggle */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>NEC PM Cheat Sheet</Text>
        <View style={styles.versionToggle}>
          {(['NEC3', 'NEC4'] as ContractVersion[]).map((v) => (
            <TouchableOpacity
              key={v}
              style={[styles.versionBtn, version === v && styles.versionBtnActive]}
              onPress={() => setVersion(v)}
            >
              <Text style={[styles.versionBtnText, version === v && styles.versionBtnTextActive]}>
                {v}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Main Tabs */}
      <View style={styles.tabRow}>
        {[
          { key: 'clauses', label: 'Clauses' },
          { key: 'options', label: 'Options (A–Z)' },
          { key: 'terms', label: 'NEC3 ↔ NEC4' },
        ].map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.tabBtn, activeTab === t.key && styles.tabBtnActive]}
            onPress={() => setActiveTab(t.key as ActiveTab)}
          >
            <Text style={[styles.tabBtnText, activeTab === t.key && styles.tabBtnTextActive]}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* CLAUSES TAB */}
      {activeTab === 'clauses' && (
        <View style={styles.flexOne}>
          <View style={styles.searchContainer}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search situation or clause (e.g. 61.4, late quote, 25%)..."
              placeholderTextColor="#6B7280"
              value={searchQuery}
              onChangeText={setSearchQuery}
              clearButtonMode="while-editing"
            />
          </View>

          <View style={styles.filterRow}>
            {[
              { key: 'all', label: 'All Clauses' },
              { key: 'traps', label: 'Deemed Acceptance Traps' },
              { key: 'ce', label: 'CE Triggers' },
            ].map((f) => (
              <TouchableOpacity
                key={f.key}
                style={[styles.filterChip, quickFilter === f.key && styles.filterChipActive]}
                onPress={() => setQuickFilter(f.key as QuickFilter)}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    quickFilter === f.key && styles.filterChipTextActive,
                  ]}
                >
                  {f.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {loading ? (
            <ActivityIndicator size="large" color="#1D4ED8" style={{ marginTop: 32 }} />
          ) : errorMsg ? (
            <Text style={styles.errorText}>{errorMsg}</Text>
          ) : (
            <FlatList
              data={filteredClauses}
              keyExtractor={(item) => item.id}
              renderItem={renderClauseCard}
              contentContainerStyle={styles.listContent}
              ListEmptyComponent={
                <Text style={styles.emptyText}>No matching NEC clauses found.</Text>
              }
            />
          )}
        </View>
      )}

      {/* OPTIONS TAB */}
      {activeTab === 'options' && (
        <FlatList
          data={options}
          keyExtractor={(item) => item.id}
          renderItem={renderOptionCard}
          contentContainerStyle={styles.listContent}
        />
      )}

      {/* TERMINOLOGY TAB */}
      {activeTab === 'terms' && (
        <ScrollView contentContainerStyle={styles.listContent}>
          {terms.map((t) => (
            <View key={t.id} style={styles.card}>
              <View style={styles.termRow}>
                <View style={styles.termCol}>
                  <Text style={styles.termLabel}>NEC3</Text>
                  <Text style={styles.termValue}>{t.nec3_term}</Text>
                </View>
                <Text style={styles.termArrow}>→</Text>
                <View style={styles.termCol}>
                  <Text style={styles.termLabel}>NEC4</Text>
                  <Text style={styles.termValue}>{t.nec4_term}</Text>
                </View>
              </View>
              {t.notes && <Text style={styles.termNotes}>{t.notes}</Text>}
            </View>
          ))}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F3F4F6' },
  flexOne: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#111827' },
  versionToggle: {
    flexDirection: 'row',
    backgroundColor: '#E5E7EB',
    borderRadius: 8,
    padding: 2,
  },
  versionBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
  versionBtnActive: { backgroundColor: '#1D4ED8' },
  versionBtnText: { fontSize: 13, fontWeight: '600', color: '#374151' },
  versionBtnTextActive: { color: '#FFFFFF' },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  tabBtn: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabBtnActive: { borderBottomWidth: 2, borderBottomColor: '#1D4ED8' },
  tabBtnText: { fontSize: 14, fontWeight: '500', color: '#6B7280' },
  tabBtnTextActive: { color: '#1D4ED8', fontWeight: '700' },
  searchContainer: { padding: 12, paddingBottom: 6 },
  searchInput: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: '#111827',
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingBottom: 8,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: '#E5E7EB',
  },
  filterChipActive: { backgroundColor: '#111827' },
  filterChipText: { fontSize: 12, fontWeight: '600', color: '#374151' },
  filterChipTextActive: { color: '#FFFFFF' },
  listContent: { padding: 12, paddingBottom: 32 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  cardMuted: { opacity: 0.6 },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  sectionTag: { fontSize: 12, fontWeight: '600', color: '#6B7280' },
  clauseBadge: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  clauseBadgeText: { fontSize: 12, fontWeight: '700', color: '#1E40AF' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#111827', marginBottom: 6 },
  cardBody: { fontSize: 14, color: '#374151', lineHeight: 20, marginBottom: 8 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 6 },
  metaLabel: { fontSize: 12, fontWeight: '700', color: '#4B5563' },
  metaValue: { fontSize: 12, color: '#111827', flexShrink: 1 },
  cePill: {
    alignSelf: 'flex-start',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginBottom: 8,
  },
  cePillText: { fontSize: 12, fontWeight: '600', color: '#92400E' },
  trapBox: {
    backgroundColor: '#FEE2E2',
    borderLeftWidth: 4,
    borderLeftColor: '#DC2626',
    padding: 10,
    borderRadius: 6,
    marginBottom: 8,
  },
  trapTitle: { fontSize: 11, fontWeight: '800', color: '#991B1B', marginBottom: 2 },
  trapBody: { fontSize: 13, color: '#7F1D1D', lineHeight: 18 },
  diffToggle: {
    backgroundColor: '#F9FAFB',
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  diffToggleText: { fontSize: 12, fontWeight: '600', color: '#1D4ED8' },
  diffBody: { fontSize: 13, color: '#374151', marginTop: 6, lineHeight: 18 },
  termRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  termCol: { flex: 1 },
  termLabel: { fontSize: 11, fontWeight: '700', color: '#6B7280', marginBottom: 2 },
  termValue: { fontSize: 14, fontWeight: '700', color: '#111827' },
  termArrow: { fontSize: 18, color: '#1D4ED8', paddingHorizontal: 8 },
  termNotes: { fontSize: 13, color: '#4B5563', marginTop: 8 },
  errorText: { color: '#DC2626', textAlign: 'center', marginTop: 24, paddingHorizontal: 16 },
  emptyText: { color: '#6B7280', textAlign: 'center', marginTop: 32 },
});
