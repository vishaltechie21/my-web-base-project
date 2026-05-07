import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    SafeAreaView,
    Platform,
    StatusBar,
    ScrollView,
    Alert,
    FlatList,
    RefreshControl,
    ActivityIndicator,
    Linking,
    Modal,
    TextInput,
    BackHandler
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import type { Lead, DealStage } from '../types/lead';
import { TimelineService } from '../services/timelineService';
import type { TimelineEvent } from '../types/timeline';
import { LeadService } from '../services/leadService';
import { ProjectService } from '../services/projectService';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../hooks/useAuth';
import { supabase } from '../config/supabase';
import type { CrmUserProfile } from '../types/user';
import type { Project, ProjectWithPlots, PlotStatus } from '../types/project';

type Props = {
    navigation: any;
    route: {
        params?: {
            lead?: Lead;
        };
    };
};

const DEAL_STAGES: DealStage[] = [
    'Qualified',
    'Site Visit',
    'Quotation',
    'Negotiation',
    'Closed Won',
    'Closed Lost'
];

const VISITOR_OPTIONS = Array.from({ length: 10 }, (_, i) => `${i + 1} ${i === 0 ? 'Person' : 'People'}`);

const LOSS_REASONS = [
    'Competitor won',
    'Budget constraints',
    'Not interested',
    'Timing not right',
    'Found another solution',
    'Project cancelled',
    'Decision maker changed',
    'Price too high',
    'Feature requirements not met',
    'Other'
];

const HOLD_STATUS_OPTIONS: { value: PlotStatus; label: string; description: string }[] = [
    { value: 'hold', label: 'Hold', description: 'Standard hold for active negotiation.' },
    { value: 'strong_hold', label: 'Strong Hold', description: 'Priority hold with higher commitment.' }
];

const normalizeLeadPlotIds = (lead?: Lead | null) => {
    if (lead?.plot_ids && lead.plot_ids.length > 0) {
        return lead.plot_ids.filter(Boolean) as string[];
    }
    if (lead?.primary_plot_id) return [lead.primary_plot_id];
    if (lead?.plot_id) return [lead.plot_id];
    return [];
};

export default function DealDetailsScreen({ navigation, route }: Props) {
    const lead = route.params?.lead;
    const { theme, colors } = useTheme();
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState<'Overview' | 'Timeline'>('Overview');
    const [assignedUser, setAssignedUser] = useState<CrmUserProfile | null>(null);

    useEffect(() => {
        const fetchAssignedUser = async () => {
            const assignedTo = lead?.assigned_to;
            if (!assignedTo) return;

            try {
                const { data, error } = await supabase
                    .from('users')
                    .select('*')
                    .eq('id', assignedTo)
                    .single();

                if (error) {
                    console.error('Error fetching assigned user:', error);
                } else if (data) {
                    setAssignedUser(data as CrmUserProfile);
                }
            } catch (err) {
                console.error('Error in fetchAssignedUser:', err);
            }
        };

        fetchAssignedUser();
    }, [lead?.assigned_to]);

    useFocusEffect(
        useCallback(() => {
            const onBackPress = () => {
                if (user?.role === 'buyer' || user?.role === 'owner') {
                    navigation.navigate('home');
                } else {
                    navigation.navigate('dashboard');
                }
                return true;
            };

            const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);

            return () => subscription.remove();
        }, [navigation, user?.role])
    );

    // Timeline State
    const [timelineEvents, setTimelineEvents] = useState<TimelineEvent[]>([]);
    const [loadingTimeline, setLoadingTimeline] = useState(false);
    const [refreshingTimeline, setRefreshingTimeline] = useState(false);

    // Deal Status State
    const [currentStage, setCurrentStage] = useState<DealStage>(lead?.deal_stage || 'Qualified');

    const [siteVisitModalVisible, setSiteVisitModalVisible] = useState(false);
    const [quotationModalVisible, setQuotationModalVisible] = useState(false);
    const [negotiationModalVisible, setNegotiationModalVisible] = useState(false);
    const [closedWonModalVisible, setClosedWonModalVisible] = useState(false);
    const [closedLostModalVisible, setClosedLostModalVisible] = useState(false);

    const [visitDate, setVisitDate] = useState<Date>(new Date());
    const [visitTime, setVisitTime] = useState<Date>(new Date());
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [showTimePicker, setShowTimePicker] = useState(false);
    const [showQuotationDatePicker, setShowQuotationDatePicker] = useState(false);
    const [showQuotationExpiryPicker, setShowQuotationExpiryPicker] = useState(false);
    const [showNegotiationHoldExpiryPicker, setShowNegotiationHoldExpiryPicker] = useState(false);
    const [showClosedWonRegistryPicker, setShowClosedWonRegistryPicker] = useState(false);
    const [showClosedLostReasonPicker, setShowClosedLostReasonPicker] = useState(false);
    const [selectedProject, setSelectedProject] = useState<string>(lead?.project_interested || '');
    const [visitVisitors, setVisitVisitors] = useState('1 Person');
    const [showVisitorsPicker, setShowVisitorsPicker] = useState(false);

    const [quotationAmount, setQuotationAmount] = useState('');
    const [closedWonAmount, setClosedWonAmount] = useState('');
    const [quotationDate, setQuotationDate] = useState<Date>(new Date());
    const [quotationExpiryDate, setQuotationExpiryDate] = useState<Date>(() => {
        const base = new Date();
        base.setDate(base.getDate() + 7);
        return base;
    });
    const [quotationNotes, setQuotationNotes] = useState('');
    const [quotationSelectedUnitIds, setQuotationSelectedUnitIds] = useState<Set<string>>(new Set());
    const [quotationUnitPrices, setQuotationUnitPrices] = useState<Map<string, string>>(new Map());
    const [negotiationSelectedUnitIds, setNegotiationSelectedUnitIds] = useState<Set<string>>(new Set());
    const [negotiationHoldStatus, setNegotiationHoldStatus] = useState<PlotStatus>('hold');
    const [negotiationHoldExpiryDate, setNegotiationHoldExpiryDate] = useState<Date>(() => {
        const base = new Date();
        base.setDate(base.getDate() + 3);
        return base;
    });
    const [closedWonSelectedUnitIds, setClosedWonSelectedUnitIds] = useState<Set<string>>(new Set());
    const [closedWonSoldTo, setClosedWonSoldTo] = useState(lead?.full_name || '');
    const [closedWonSoldBy, setClosedWonSoldBy] = useState('');
    const [closedWonExpectedRegistryDate, setClosedWonExpectedRegistryDate] = useState<Date>(() => {
        const base = new Date();
        base.setDate(base.getDate() + 30);
        return base;
    });
    const [closedWonUnitPrices, setClosedWonUnitPrices] = useState<Map<string, string>>(new Map());
    const [closedLostBudget, setClosedLostBudget] = useState('');
    const [closedLostReason, setClosedLostReason] = useState('Price too high');
    const [closedLostCustomReason, setClosedLostCustomReason] = useState('');

    const [projects, setProjects] = useState<Project[]>([]);
    const [projectsLoading, setProjectsLoading] = useState(false);
    const [projectPickerVisible, setProjectPickerVisible] = useState(false);
    const [projectDetails, setProjectDetails] = useState<ProjectWithPlots | null>(null);
    const [loadingUnits, setLoadingUnits] = useState(false);
    const [selectedSectionId, setSelectedSectionId] = useState('');
    const [unitSearch, setUnitSearch] = useState('');
    const [showSectionPicker, setShowSectionPicker] = useState(false);

    // Description Edit State
    const [editDescriptionModalVisible, setEditDescriptionModalVisible] = useState(false);
    const [descriptionText, setDescriptionText] = useState(lead?.description || '');

    const handleStageChange = async (newStage: DealStage) => {
        if (newStage === currentStage) return;

        switch (newStage) {
            case 'Site Visit':
                setSiteVisitModalVisible(true);
                break;
            case 'Quotation':
                setQuotationModalVisible(true);
                break;
            case 'Negotiation':
                setNegotiationModalVisible(true);
                break;
            case 'Closed Won':
                setClosedWonModalVisible(true);
                break;
            case 'Closed Lost':
                setClosedLostModalVisible(true);
                break;
            default:
                confirmStageUpdate(newStage);
                break;
        }
    };

    const confirmStageUpdate = async (newStage: DealStage) => {
        if (!lead?.id) return;
        try {
            const { error } = await LeadService.updateLeadDetails(lead.id, { deal_stage: newStage });
            if (error) {
                Alert.alert('Error', 'Failed to update stage');
                return;
            }
            setCurrentStage(newStage);
            fetchTimeline();
        } catch (err) {
            console.error('Stage update error:', err);
        }
    };

    const handleSaveQuotation = async () => {
        if (!lead?.id) return;
        if (!selectedProject) {
            Alert.alert('Info', 'Project selection');
            return;
        }
        if (!quotationAmount || Number.isNaN(Number(quotationAmount))) {
            Alert.alert('Info', 'Enter valid amount');
            return;
        }
        if (quotationSelectedUnitIds.size === 0) {
            Alert.alert('Info', 'Select at least one unit');
            return;
        }
        const projectRecord = projects.find(p => p.id === selectedProject) || projects.find(p => p.name === selectedProject);
        if (!projectRecord) {
            Alert.alert('Error', 'Selected project not found');
            return;
        }
        try {
            const quotationDateValue = formatDate(quotationDate);
            const expiryDateValue = formatDate(quotationExpiryDate);
            const selectedUnitIds = Array.from(quotationSelectedUnitIds);
            const plotPriceMap = new Map<string, number | null>();
            projectDetails?.plots?.forEach(plot => {
                plotPriceMap.set(plot.id, plot.price ?? null);
            });
            const { error: leadError } = await LeadService.updateLeadDetails(lead.id, {
                deal_stage: 'Quotation',
                project_interested: projectRecord.name,
                deal_value: Number(quotationAmount),
                deal_start_date: quotationDateValue,
                plot_ids: selectedUnitIds,
                plot_id: selectedUnitIds[0] || null,
                primary_plot_id: selectedUnitIds[0] || null
            } as Partial<Lead>);
            if (leadError) {
                Alert.alert('Error', 'Failed to save quotation details');
                return;
            }
            await supabase
                .from('plots')
                .update({
                    status: 'hold',
                    hold_by: user?.name || null,
                    hold_valid_till: expiryDateValue
                })
                .in('id', selectedUnitIds);
            const { data: quotationData, error: quotationError } = await supabase
                .from('quotations')
                .insert({
                    lead_id: lead.id,
                    project_id: projectRecord.id,
                    quotation_date: quotationDateValue,
                    expiry_date: expiryDateValue,
                    total_amount: Number(quotationAmount),
                    notes: quotationNotes || null,
                    created_by: user?.id || null
                })
                .select()
                .single();
            if (quotationError) {
                Alert.alert('Error', 'Failed to create quotation');
                return;
            }
            const quotationItems = selectedUnitIds.map(unitId => {
                const customPrice = quotationUnitPrices.get(unitId);
                const unitPrice = customPrice ? Number(customPrice) : (plotPriceMap.get(unitId) ?? 0);
                return {
                    quotation_id: quotationData.id,
                    plot_id: unitId,
                    unit_price: unitPrice,
                    quantity: 1,
                    discount_amount: 0,
                    line_total: unitPrice,
                    item_order: 0
                };
            });
            if (quotationItems.length > 0) {
                await supabase.from('quotation_items').insert(quotationItems);
            }
            setCurrentStage('Quotation');
            fetchTimeline();
            setQuotationModalVisible(false);
        } catch (err) {
            console.error('Quotation save error:', err);
            Alert.alert('Error', 'Failed to save quotation details');
        }
    };

    const handleSaveNegotiation = async () => {
        if (!lead?.id) return;
        if (!selectedProject) {
            Alert.alert('Info', 'Project selection');
            return;
        }
        if (negotiationSelectedUnitIds.size === 0) {
            Alert.alert('Info', 'Select at least one unit');
            return;
        }
        const projectRecord = projects.find(p => p.id === selectedProject) || projects.find(p => p.name === selectedProject);
        if (!projectRecord) {
            Alert.alert('Error', 'Selected project not found');
            return;
        }
        try {
            const holdExpiryValue = formatDate(negotiationHoldExpiryDate);
            const selectedUnitIds = Array.from(negotiationSelectedUnitIds);
            const { error } = await LeadService.updateLeadDetails(lead.id, {
                deal_stage: 'Negotiation',
                project_interested: projectRecord.name,
                plot_ids: selectedUnitIds,
                plot_id: selectedUnitIds[0] || null,
                primary_plot_id: selectedUnitIds[0] || null
            } as Partial<Lead>);
            if (error) {
                Alert.alert('Error', 'Failed to save negotiation details');
                return;
            }
            await supabase
                .from('plots')
                .update({
                    status: negotiationHoldStatus,
                    hold_by: user?.name || null,
                    hold_valid_till: holdExpiryValue
                })
                .in('id', selectedUnitIds);
            setCurrentStage('Negotiation');
            fetchTimeline();
            setNegotiationModalVisible(false);
        } catch (err) {
            console.error('Negotiation save error:', err);
            Alert.alert('Error', 'Failed to save negotiation details');
        }
    };

    const handleSaveClosedWon = async () => {
        if (!lead?.id) return;
        if (!closedWonAmount || Number.isNaN(Number(closedWonAmount))) {
            Alert.alert('Info', 'Enter valid amount');
            return;
        }
        if (closedWonSelectedUnitIds.size === 0) {
            Alert.alert('Info', 'Select at least one unit');
            return;
        }
        if (!closedWonSoldTo.trim() || !closedWonSoldBy.trim()) {
            Alert.alert('Info', 'Sold To and Sold By are required');
            return;
        }
        try {
            const soldDate = formatDate(new Date());
            const expectedRegistryDateValue = formatDate(closedWonExpectedRegistryDate);
            const selectedUnitIds = Array.from(closedWonSelectedUnitIds);
            const leadUnits = normalizeLeadPlotIds(lead);
            const releaseUnitIds = leadUnits.filter(id => !closedWonSelectedUnitIds.has(id));
            const { error } = await LeadService.updateLeadDetails(lead.id, {
                deal_stage: 'Closed Won',
                deal_value: Number(closedWonAmount),
                deal_end_date: soldDate,
                plot_ids: selectedUnitIds,
                plot_id: selectedUnitIds[0] || null,
                primary_plot_id: selectedUnitIds[0] || null
            } as Partial<Lead>);
            if (error) {
                Alert.alert('Error', 'Failed to save closed won details');
                return;
            }
            await supabase
                .from('plots')
                .update({
                    status: 'sold',
                    sold_to: closedWonSoldTo.trim(),
                    sold_by: closedWonSoldBy.trim(),
                    sold_date: soldDate,
                    expected_registry_date: expectedRegistryDateValue,
                    hold_by: null,
                    hold_valid_till: null
                })
                .in('id', selectedUnitIds);
            if (releaseUnitIds.length > 0) {
                await supabase
                    .from('plots')
                    .update({
                        status: 'available',
                        hold_by: null,
                        hold_valid_till: null
                    })
                    .in('id', releaseUnitIds);
            }
            setCurrentStage('Closed Won');
            fetchTimeline();
            setClosedWonModalVisible(false);
        } catch (err) {
            console.error('Closed won save error:', err);
            Alert.alert('Error', 'Failed to save closed won details');
        }
    };

    const handleSaveClosedLost = async () => {
        if (!lead?.id) return;
        if (!closedLostBudget || Number.isNaN(Number(closedLostBudget))) {
            Alert.alert('Info', 'Enter valid budget');
            return;
        }
        if (!closedLostReason) {
            Alert.alert('Info', 'Select a loss reason');
            return;
        }
        if (closedLostReason === 'Other' && !closedLostCustomReason.trim()) {
            Alert.alert('Info', 'Enter a custom reason');
            return;
        }
        const finalReason = closedLostReason === 'Other' ? closedLostCustomReason.trim() : closedLostReason;
        try {
            const endDate = formatDate(new Date());
            const { error } = await LeadService.updateLeadDetails(lead.id, {
                deal_stage: 'Closed Lost',
                deal_value: Number(closedLostBudget),
                deal_end_date: endDate,
                deal_loss_reason: finalReason
            });
            if (error) {
                Alert.alert('Error', 'Failed to save closed lost details');
                return;
            }
            const leadUnits = normalizeLeadPlotIds(lead);
            if (leadUnits.length > 0) {
                await supabase
                    .from('plots')
                    .update({
                        status: 'available',
                        hold_by: null,
                        hold_valid_till: null
                    })
                    .in('id', leadUnits);
            }
            setCurrentStage('Closed Lost');
            fetchTimeline();
            setClosedLostModalVisible(false);
        } catch (err) {
            console.error('Closed lost save error:', err);
            Alert.alert('Error', 'Failed to save closed lost details');
        }
    };

    const handleSaveSiteVisit = async () => {
        if (!lead?.id) return;
        if (!selectedProject) {
            Alert.alert('Info', 'Project selection');
            return;
        }
        try {
            const visitorsCount = Number.parseInt(visitVisitors.split(' ')[0] || '0', 10) || 0;
            const projectRecord = projects.find(p => p.id === selectedProject) || projects.find(p => p.name === selectedProject);
            const { error } = await LeadService.updateLeadDetails(lead.id, {
                deal_stage: 'Site Visit',
                project_interested: projectRecord?.name || selectedProject,
                date: formatDate(visitDate),
                time: formatTime(visitTime),
                number_of_visitor: visitorsCount,
            });
            if (error) {
                Alert.alert('Error', error?.message || 'Failed to create site visit');
                return;
            }
            setCurrentStage('Site Visit');
            fetchTimeline();
            setSiteVisitModalVisible(false);
        } catch (err) {
            console.error('Site visit save error:', err);
        }
    };

    const toggleQuotationUnit = (unitId: string) => {
        setQuotationSelectedUnitIds(prev => {
            const next = new Set(prev);
            if (next.has(unitId)) {
                next.delete(unitId);
            } else {
                next.add(unitId);
            }
            return next;
        });
    };

    const toggleNegotiationUnit = (unitId: string) => {
        setNegotiationSelectedUnitIds(prev => {
            const next = new Set(prev);
            if (next.has(unitId)) {
                next.delete(unitId);
            } else {
                next.add(unitId);
            }
            return next;
        });
    };

    const toggleClosedWonUnit = (unitId: string) => {
        setClosedWonSelectedUnitIds(prev => {
            const next = new Set(prev);
            if (next.has(unitId)) {
                next.delete(unitId);
            } else {
                next.add(unitId);
            }
            return next;
        });
    };

    const updateQuotationUnitPrice = (unitId: string, value: string) => {
        setQuotationUnitPrices(prev => {
            const next = new Map(prev);
            const trimmed = value.trim();
            if (!trimmed) {
                next.delete(unitId);
            } else {
                next.set(unitId, trimmed);
            }
            return next;
        });
    };

    const updateClosedWonUnitPrice = (unitId: string, value: string) => {
        setClosedWonUnitPrices(prev => {
            const next = new Map(prev);
            const trimmed = value.trim();
            if (!trimmed) {
                next.delete(unitId);
            } else {
                next.set(unitId, trimmed);
            }
            return next;
        });
    };

    // TODO: Implement date/time picker handlers when adding Site Visit modal
    // const onDateChange = (event: any, selectedDate?: Date) => { ... };
    // const onTimeChange = (event: any, selectedTime?: Date) => { ... };

    const handleSaveDescription = async () => {
        if (!lead?.id) return;
        try {
            const { error } = await LeadService.updateLeadDetails(lead.id, { description: descriptionText });
            if (error) {
                Alert.alert('Error', 'Failed to update description');
                return;
            }
            navigation.setParams({
                lead: lead ? { ...lead, description: descriptionText } : undefined
            });
            setEditDescriptionModalVisible(false);
            fetchTimeline();
        } catch (err) {
            console.error('Description update error:', err);
            Alert.alert('Error', 'An error occurred');
        }
    };

    const formatDate = (date: Date) => {
        const day = date.getDate().toString().padStart(2, '0');
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const year = date.getFullYear();
        return `${year}-${month}-${day}`;
    };

    const formatTime = (date: Date) => {
        return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
    };

    const fetchTimeline = useCallback(async () => {
        if (!lead?.id) return;
        try {
            setLoadingTimeline(true);
            const events = await TimelineService.getEventsByLead(lead.id);
            setTimelineEvents(events);
        } catch (error) {
            console.error('Error fetching timeline:', error);
        } finally {
            setLoadingTimeline(false);
            setRefreshingTimeline(false);
        }
    }, [lead?.id]);

    const loadProjects = useCallback(async () => {
        if (!user?.organization_id) return;
        try {
            setProjectsLoading(true);
            const data = await ProjectService.getProjects(user.organization_id);
            setProjects(data);
        } catch (error) {
            console.error('Error fetching projects:', error);
        } finally {
            setProjectsLoading(false);
        }
    }, [user?.organization_id]);

    useEffect(() => {
        loadProjects();
    }, [loadProjects]);

    useEffect(() => {
        if (!selectedProject || projects.length === 0) return;
        const directMatch = projects.find(p => p.id === selectedProject);
        if (directMatch) return;
        const nameMatch = projects.find(p => p.name === selectedProject);
        if (nameMatch) {
            setSelectedProject(nameMatch.id);
        }
    }, [projects, selectedProject]);

    const selectedProjectRecord = useMemo(() => {
        if (!selectedProject) return null;
        return projects.find(p => p.id === selectedProject) || projects.find(p => p.name === selectedProject) || null;
    }, [projects, selectedProject]);

    const selectedProjectId = selectedProjectRecord?.id || '';

    const selectedProjectLabel = (() => {
        if (!selectedProject) return 'Select a project';
        const match = projects.find(p => p.id === selectedProject);
        return match?.name || selectedProject;
    })();

    useEffect(() => {
        const shouldLoad = quotationModalVisible || negotiationModalVisible || closedWonModalVisible;
        if (!shouldLoad || !selectedProjectId) {
            setProjectDetails(null);
            setSelectedSectionId('');
            setUnitSearch('');
            return;
        }
        let active = true;
        const loadDetails = async () => {
            try {
                setLoadingUnits(true);
                const details = await ProjectService.getProjectWithPlots(selectedProjectId);
                if (active) {
                    setProjectDetails(details);
                }
            } catch (error) {
                console.error('Error fetching project details:', error);
                if (active) setProjectDetails(null);
            } finally {
                if (active) setLoadingUnits(false);
            }
        };
        loadDetails();
        return () => {
            active = false;
        };
    }, [quotationModalVisible, negotiationModalVisible, closedWonModalVisible, selectedProjectId]);

    const filteredUnits = useMemo(() => {
        if (!projectDetails?.plots) return [];
        let units = [...projectDetails.plots];
        if (selectedSectionId) {
            units = units.filter(plot => plot.block_id === selectedSectionId);
        }
        if (unitSearch.trim()) {
            const searchLower = unitSearch.trim().toLowerCase();
            units = units.filter(plot => plot.plot_number.toLowerCase().includes(searchLower));
        }
        return units;
    }, [projectDetails, selectedSectionId, unitSearch]);

    useEffect(() => {
        if (!quotationModalVisible) return;
        const today = new Date();
        const expiry = new Date();
        expiry.setDate(today.getDate() + 7);
        setQuotationDate(today);
        setQuotationExpiryDate(expiry);
        setQuotationNotes('');
        if (lead?.deal_value) {
            setQuotationAmount(String(lead.deal_value));
        }
        const leadUnits = normalizeLeadPlotIds(lead);
        setQuotationSelectedUnitIds(new Set(leadUnits));
        setShowSectionPicker(false);
    }, [quotationModalVisible, lead]);

    useEffect(() => {
        if (!negotiationModalVisible) return;
        const expiry = new Date();
        expiry.setDate(expiry.getDate() + 3);
        setNegotiationHoldExpiryDate(expiry);
        const leadUnits = normalizeLeadPlotIds(lead);
        setNegotiationSelectedUnitIds(new Set(leadUnits));
        setShowSectionPicker(false);
    }, [negotiationModalVisible, lead]);

    useEffect(() => {
        if (!closedWonModalVisible) return;
        const registryDate = new Date();
        registryDate.setDate(registryDate.getDate() + 30);
        setClosedWonExpectedRegistryDate(registryDate);
        setClosedWonSoldTo(lead?.full_name || '');
        setClosedWonSoldBy(assignedUser?.name || user?.name || '');
        const leadUnits = normalizeLeadPlotIds(lead);
        setClosedWonSelectedUnitIds(new Set(leadUnits));
        setShowSectionPicker(false);
    }, [closedWonModalVisible, lead, assignedUser?.name, user?.name]);

    useEffect(() => {
        if (!closedLostModalVisible) return;
        setClosedLostBudget(lead?.deal_value ? String(lead.deal_value) : '');
        setClosedLostReason('Price too high');
        setClosedLostCustomReason('');
        setShowClosedLostReasonPicker(false);
    }, [closedLostModalVisible, lead]);

    useEffect(() => {
        if (activeTab === 'Timeline') {
            fetchTimeline();
        }
    }, [activeTab, fetchTimeline]);

    const onRefreshTimeline = () => {
        setRefreshingTimeline(true);
        fetchTimeline();
    };

    const handleCall = () => {
        if (lead?.phone) Linking.openURL(`tel:${lead.phone}`);
    };

    const textInputStyle: any = {
        height: 120,
        textAlignVertical: 'top',
        paddingTop: 12,
        color: colors.text
    };

    const renderEditDescriptionModal = () => (
        <Modal
            visible={editDescriptionModalVisible}
            transparent={true}
            animationType="fade"
            onRequestClose={() => setEditDescriptionModalVisible(false)}
        >
            <SafeAreaView style={styles.modalOverlay}>
                <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
                    <View style={styles.modalHeader}>
                        <Text style={[styles.modalTitle, { color: colors.text }]}>Edit Description</Text>
                        <TouchableOpacity onPress={() => setEditDescriptionModalVisible(false)}>
                            <Ionicons name="close" size={24} color={colors.subText} />
                        </TouchableOpacity>
                    </View>
                    <View style={styles.formContainer}>
                        <TextInput
                            style={[styles.inputField, textInputStyle, { borderColor: colors.border, color: colors.text }]}
                            multiline
                            value={descriptionText}
                            onChangeText={setDescriptionText}
                            placeholder="Enter description..."
                            placeholderTextColor={colors.subText}
                            maxLength={500}
                        />
                        <Text style={{ fontSize: 11, color: colors.subText, textAlign: 'right', marginTop: 4 }}>
                            {descriptionText.length}/500
                        </Text>
                    </View>
                    <View style={styles.modalFooter}>
                        <TouchableOpacity
                            style={styles.cancelButton}
                            onPress={() => setEditDescriptionModalVisible(false)}
                        >
                            <Text style={styles.cancelButtonText}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.saveButton}
                            onPress={handleSaveDescription}
                        >
                            <Text style={styles.saveButtonText}>Save</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </SafeAreaView>
        </Modal>
    );

    const renderProjectPickerModal = () => (
        <Modal
            visible={projectPickerVisible}
            transparent={true}
            animationType="fade"
            onRequestClose={() => setProjectPickerVisible(false)}
        >
            <TouchableOpacity
                style={styles.modalOverlay}
                activeOpacity={1}
                onPress={() => setProjectPickerVisible(false)}
            >
                <View style={[styles.modalContent, { maxWidth: 520, backgroundColor: colors.cardBackground }]}>
                    <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                        <Text style={[styles.modalTitle, { color: colors.text }]}>Select Project</Text>
                        <TouchableOpacity onPress={() => setProjectPickerVisible(false)}>
                            <Ionicons name="close" size={24} color={colors.subText} />
                        </TouchableOpacity>
                    </View>
                    <View style={styles.formContainer}>
                        {projectsLoading ? (
                            <View style={{ paddingVertical: 20 }}>
                                <ActivityIndicator color={colors.primary} />
                            </View>
                        ) : (
                            <FlatList
                                data={projects}
                                keyExtractor={(item) => item.id}
                                ListEmptyComponent={
                                    <Text style={[styles.helperText, { color: colors.subText, textAlign: 'center', marginTop: 16 }]}>
                                        No projects found
                                    </Text>
                                }
                                renderItem={({ item }) => {
                                    const selected = item.id === selectedProject;
                                    return (
                                        <TouchableOpacity
                                            style={[styles.dropdownItem, { borderBottomColor: colors.border }, selected && { backgroundColor: theme === 'dark' ? '#334155' : '#EFF6FF' }]}
                                            onPress={() => {
                                                setSelectedProject(item.id);
                                                setProjectPickerVisible(false);
                                            }}
                                        >
                                            <Text style={[styles.dropdownItemText, { color: colors.text }, selected && { color: theme === 'dark' ? '#38BDF8' : '#0056D2' }]}>
                                                {item.name}
                                            </Text>
                                            {selected && <Ionicons name="checkmark" size={16} color={theme === 'dark' ? '#38BDF8' : '#0056D2'} />}
                                        </TouchableOpacity>
                                    );
                                }}
                            />
                        )}
                    </View>
                </View>
            </TouchableOpacity>
        </Modal>
    );

    // Site Visit Modal
    const renderSiteVisitModal = () => (
        <Modal visible={siteVisitModalVisible} transparent={true} animationType="fade" onRequestClose={() => setSiteVisitModalVisible(false)}>
            <SafeAreaView style={styles.modalOverlay}>
                <View style={[styles.modalContent, { maxWidth: 600, backgroundColor: colors.cardBackground }]}>
                    <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                        <Text style={[styles.modalTitle, { color: colors.text }]}>Schedule Site Visit</Text>
                        <TouchableOpacity onPress={() => setSiteVisitModalVisible(false)}>
                            <Ionicons name="close" size={24} color={colors.subText} />
                        </TouchableOpacity>
                    </View>
                    <ScrollView style={styles.formContainer} contentContainerStyle={{ paddingBottom: 20 }}>
                        <View style={styles.formRow}>
                            <View style={styles.halfInput}>
                                <Text style={[styles.label, { color: colors.subText }]}>Preferred Date *</Text>
                                <TouchableOpacity style={[styles.inputField, { borderColor: colors.border }]} onPress={() => setShowDatePicker(true)}>
                                    <Text style={[styles.inputText, { color: colors.text }]}>{formatDate(visitDate)}</Text>
                                    <Ionicons name="calendar-outline" size={20} color={colors.subText} />
                                </TouchableOpacity>
                                {showDatePicker && (
                                    <DateTimePicker
                                        value={visitDate}
                                        mode="date"
                                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                        onChange={(_event, selectedDate) => {
                                            setShowDatePicker(false);
                                            if (selectedDate) setVisitDate(selectedDate);
                                        }}
                                    />
                                )}
                            </View>
                            <View style={styles.halfInput}>
                                <Text style={[styles.label, { color: colors.subText }]}>Preferred Time *</Text>
                                <TouchableOpacity style={[styles.inputField, { borderColor: colors.border }]} onPress={() => setShowTimePicker(true)}>
                                    <Text style={[styles.inputText, { color: colors.text }]}>{formatTime(visitTime)}</Text>
                                    <Ionicons name="time-outline" size={20} color={colors.subText} />
                                </TouchableOpacity>
                                {showTimePicker && (
                                    <DateTimePicker
                                        value={visitTime}
                                        mode="time"
                                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                        onChange={(_event, selectedTime) => {
                                            setShowTimePicker(false);
                                            if (selectedTime) setVisitTime(selectedTime);
                                        }}
                                    />
                                )}
                            </View>
                        </View>

                        <View style={styles.formRow}>
                            <View style={styles.halfInput}>
                                <Text style={[styles.label, { color: colors.subText }]}>Select Project *</Text>
                                <TouchableOpacity
                                    style={[styles.inputField, { borderColor: colors.border }]}
                                    onPress={() => {
                                        if (!projectsLoading && projects.length === 0) {
                                            Alert.alert('Info', 'No projects found');
                                            return;
                                        }
                                        setProjectPickerVisible(true);
                                    }}
                                >
                                    <Text style={[styles.inputText, { color: colors.text }]}>{selectedProjectLabel}</Text>
                                    <Ionicons name="chevron-down" size={20} color={colors.subText} />
                                </TouchableOpacity>
                                <Text style={[styles.helperText, { color: colors.subText }]}>Select or change the project to visit</Text>
                            </View>
                            <View style={styles.halfInput}>
                                <Text style={[styles.label, { color: colors.subText }]}>Visitors</Text>
                                <TouchableOpacity
                                    style={[styles.inputField, { borderColor: colors.border }]}
                                    onPress={() => setShowVisitorsPicker(!showVisitorsPicker)}
                                >
                                    <Text style={[styles.inputText, { color: colors.text }]}>{visitVisitors}</Text>
                                    <Ionicons name="chevron-down" size={20} color={colors.subText} />
                                </TouchableOpacity>

                                {showVisitorsPicker && (
                                    <View style={[styles.dropdownList, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                                        <ScrollView nestedScrollEnabled style={{ maxHeight: 150 }}>
                                            {VISITOR_OPTIONS.map((option) => (
                                                <TouchableOpacity
                                                    key={option}
                                                    style={[styles.dropdownItem, { borderBottomColor: colors.border }, visitVisitors === option && { backgroundColor: theme === 'dark' ? '#334155' : '#EFF6FF' }]}
                                                    onPress={() => {
                                                        setVisitVisitors(option);
                                                        setShowVisitorsPicker(false);
                                                    }}
                                                >
                                                    <Text style={[styles.dropdownItemText, { color: colors.text }, visitVisitors === option && { color: theme === 'dark' ? '#38BDF8' : '#0056D2' }]}>
                                                        {option}
                                                    </Text>
                                                    {visitVisitors === option && <Ionicons name="checkmark" size={16} color={theme === 'dark' ? '#38BDF8' : '#0056D2'} />}
                                                </TouchableOpacity>
                                            ))}
                                        </ScrollView>
                                    </View>
                                )}
                            </View>
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={[styles.label, { color: colors.subText }]}>Stage</Text>
                            <View style={[styles.inputField, { backgroundColor: theme === 'dark' ? colors.background : '#F8FAFC', borderColor: colors.border }]}>
                                <Text style={[styles.inputText, { color: colors.text }]}>Site Visit</Text>
                            </View>
                        </View>
                    </ScrollView>
                    <View style={[styles.modalFooter, { borderTopColor: colors.border }]}>
                        <TouchableOpacity style={styles.cancelButton} onPress={() => setSiteVisitModalVisible(false)}>
                            <Text style={styles.cancelButtonText}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.saveButton} onPress={handleSaveSiteVisit}>
                            <Text style={styles.saveButtonText}>Save</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </SafeAreaView>
        </Modal>
    );

    const renderQuotationModal = () => (
        <Modal visible={quotationModalVisible} transparent={true} animationType="fade" onRequestClose={() => setQuotationModalVisible(false)}>
            <SafeAreaView style={styles.modalOverlay}>
                <View style={[styles.modalContent, { maxWidth: 600, backgroundColor: colors.cardBackground }]}>
                    <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                        <Text style={[styles.modalTitle, { color: colors.text }]}>Create Quotation</Text>
                        <TouchableOpacity onPress={() => setQuotationModalVisible(false)}>
                            <Ionicons name="close" size={24} color={colors.subText} />
                        </TouchableOpacity>
                    </View>
                    <ScrollView style={styles.formContainer} contentContainerStyle={{ paddingBottom: 20 }}>
                        <View style={styles.inputGroup}>
                            <Text style={[styles.label, { color: colors.subText }]}>Select Project *</Text>
                            <TouchableOpacity
                                style={[styles.inputField, { borderColor: colors.border }]}
                                onPress={() => {
                                    if (!projectsLoading && projects.length === 0) {
                                        Alert.alert('Info', 'No projects found');
                                        return;
                                    }
                                    setProjectPickerVisible(true);
                                }}
                            >
                                <Text style={[styles.inputText, { color: colors.text }]}>{selectedProjectLabel}</Text>
                                <Ionicons name="chevron-down" size={20} color={colors.subText} />
                            </TouchableOpacity>
                            <Text style={[styles.helperText, { color: colors.subText }]}>Select or change the project for quotation</Text>
                        </View>

                        {projectDetails?.blocks?.length ? (
                            <View style={styles.inputGroup}>
                                <Text style={[styles.label, { color: colors.subText }]}>Section</Text>
                                <TouchableOpacity
                                    style={[styles.inputField, { borderColor: colors.border }]}
                                    onPress={() => setShowSectionPicker((prev) => !prev)}
                                >
                                    <Text style={[styles.inputText, { color: colors.text }]}>
                                        {selectedSectionId ? projectDetails.blocks.find(block => block.id === selectedSectionId)?.name || 'All Sections' : 'All Sections'}
                                    </Text>
                                    <Ionicons name="chevron-down" size={20} color={colors.subText} />
                                </TouchableOpacity>
                                {showSectionPicker && (
                                    <View style={[styles.dropdownList, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                                        <ScrollView nestedScrollEnabled style={{ maxHeight: 150 }}>
                                            <TouchableOpacity
                                                style={[styles.dropdownItem, { borderBottomColor: colors.border }]}
                                                onPress={() => {
                                                    setSelectedSectionId('');
                                                    setShowSectionPicker(false);
                                                }}
                                            >
                                                <Text style={[styles.dropdownItemText, { color: colors.text }]}>All Sections</Text>
                                            </TouchableOpacity>
                                            {projectDetails.blocks.map(block => (
                                                <TouchableOpacity
                                                    key={block.id}
                                                    style={[styles.dropdownItem, { borderBottomColor: colors.border }]}
                                                    onPress={() => {
                                                        setSelectedSectionId(block.id);
                                                        setShowSectionPicker(false);
                                                    }}
                                                >
                                                    <Text style={[styles.dropdownItemText, { color: colors.text }]}>{block.name}</Text>
                                                </TouchableOpacity>
                                            ))}
                                        </ScrollView>
                                    </View>
                                )}
                            </View>
                        ) : null}

                        <View style={styles.inputGroup}>
                            <Text style={[styles.label, { color: colors.subText }]}>Search Units</Text>
                            <TextInput
                                style={[styles.inputField, { borderColor: colors.border, color: colors.text }]}
                                value={unitSearch}
                                onChangeText={setUnitSearch}
                                placeholder="Search by unit number"
                                placeholderTextColor={colors.subText}
                                maxLength={20}
                            />
                        </View>

                        <View style={[styles.sectionCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                            <View style={[styles.sectionHeader, { borderBottomColor: colors.border }]}>
                                <Text style={[styles.sectionTitle, { color: colors.text }]}>Units</Text>
                                <Text style={[styles.helperText, { color: colors.subText }]}>{filteredUnits.length} found</Text>
                            </View>
                            <View style={styles.sectionBody}>
                                {loadingUnits ? (
                                    <ActivityIndicator color={colors.primary} />
                                ) : filteredUnits.length === 0 ? (
                                    <Text style={[styles.helperText, { color: colors.subText }]}>No units available</Text>
                                ) : (
                                    filteredUnits.map((unit) => {
                                        const isSelected = quotationSelectedUnitIds.has(unit.id);
                                        const isSold = unit.status === 'sold';
                                        const sectionName = projectDetails?.blocks?.find(block => block.id === unit.block_id)?.name;
                                        return (
                                            <TouchableOpacity
                                                key={unit.id}
                                                style={[
                                                    styles.unitCard,
                                                    { borderColor: colors.border, backgroundColor: colors.cardBackground },
                                                    isSelected && { borderColor: colors.primary, backgroundColor: theme === 'dark' ? '#0F172A' : '#EFF6FF' },
                                                    isSold && { opacity: 0.6 }
                                                ]}
                                                onPress={() => !isSold && toggleQuotationUnit(unit.id)}
                                                disabled={isSold}
                                            >
                                                <View style={styles.unitHeader}>
                                                    <Text style={[styles.unitTitle, { color: colors.text }]}>{unit.plot_number}</Text>
                                                    <Text style={[styles.unitStatus, { color: unit.status === 'sold' ? '#EF4444' : colors.subText }]}>
                                                        {unit.status}
                                                    </Text>
                                                </View>
                                                {sectionName ? (
                                                    <Text style={[styles.unitMeta, { color: colors.subText }]}>Section: {sectionName}</Text>
                                                ) : null}
                                                <Text style={[styles.unitMeta, { color: colors.subText }]}>Size: {unit.plot_size || 'N/A'}</Text>
                                                <Text style={[styles.unitMeta, { color: colors.subText }]}>Price: {unit.price ? `₹${unit.price}` : 'N/A'}</Text>
                                                {isSelected ? (
                                                    <TextInput
                                                        style={[styles.unitPriceInput, { borderColor: colors.border, color: colors.text }]}
                                                        value={quotationUnitPrices.get(unit.id) || ''}
                                                        onChangeText={(value) => updateQuotationUnitPrice(unit.id, value)}
                                                        placeholder="Enter quotation price"
                                                        placeholderTextColor={colors.subText}
                                                        keyboardType="numeric"
                                                        maxLength={12}
                                                    />
                                                ) : null}
                                            </TouchableOpacity>
                                        );
                                    })
                                )}
                            </View>
                        </View>

                        <View style={styles.formRow}>
                            <View style={styles.halfInput}>
                                <Text style={[styles.label, { color: '#10B981' }]}>Amount *</Text>
                                <TextInput
                                    style={[styles.inputField, { borderColor: colors.border, color: colors.text }]}
                                    value={quotationAmount}
                                    onChangeText={setQuotationAmount}
                                    placeholderTextColor={colors.subText}
                                    keyboardType="numeric"
                                    maxLength={12}
                                />
                            </View>
                            <View style={styles.halfInput}>
                                <Text style={[styles.label, { color: colors.subText }]}>Quotation Date *</Text>
                                <TouchableOpacity style={[styles.inputField, { borderColor: colors.border }]} onPress={() => setShowQuotationDatePicker(true)}>
                                    <Text style={[styles.inputText, { color: colors.text }]}>{formatDate(quotationDate)}</Text>
                                    <Ionicons name="calendar-outline" size={20} color={colors.subText} />
                                </TouchableOpacity>
                                {showQuotationDatePicker && (
                                    <DateTimePicker
                                        value={quotationDate}
                                        mode="date"
                                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                        onChange={(_event, selectedDate) => {
                                            setShowQuotationDatePicker(false);
                                            if (selectedDate) setQuotationDate(selectedDate);
                                        }}
                                    />
                                )}
                            </View>
                        </View>

                        <View style={styles.formRow}>
                            <View style={styles.halfInput}>
                                <Text style={[styles.label, { color: colors.subText }]}>Expiry Date *</Text>
                                <TouchableOpacity style={[styles.inputField, { borderColor: colors.border }]} onPress={() => setShowQuotationExpiryPicker(true)}>
                                    <Text style={[styles.inputText, { color: colors.text }]}>{formatDate(quotationExpiryDate)}</Text>
                                    <Ionicons name="calendar-outline" size={20} color={colors.subText} />
                                </TouchableOpacity>
                                {showQuotationExpiryPicker && (
                                    <DateTimePicker
                                        value={quotationExpiryDate}
                                        mode="date"
                                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                        onChange={(_event, selectedDate) => {
                                            setShowQuotationExpiryPicker(false);
                                            if (selectedDate) setQuotationExpiryDate(selectedDate);
                                        }}
                                    />
                                )}
                            </View>
                            <View style={styles.halfInput}>
                                <Text style={[styles.label, { color: colors.subText }]}>Stage</Text>
                                <View style={[styles.inputField, { backgroundColor: theme === 'dark' ? colors.background : '#F8FAFC', borderColor: colors.border }]}>
                                    <Text style={[styles.inputText, { color: colors.text }]}>Quotation</Text>
                                </View>
                            </View>
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={[styles.label, { color: colors.subText }]}>Notes</Text>
                            <TextInput
                                style={[styles.inputField, { borderColor: colors.border, color: colors.text, minHeight: 90 }]}
                                value={quotationNotes}
                                onChangeText={setQuotationNotes}
                                placeholder="Add notes"
                                placeholderTextColor={colors.subText}
                                multiline
                                maxLength={200}
                            />
                            <Text style={{ fontSize: 11, color: colors.subText, textAlign: 'right', marginTop: 4 }}>
                                {quotationNotes.length}/200
                            </Text>
                        </View>
                    </ScrollView>
                    <View style={[styles.modalFooter, { borderTopColor: colors.border }]}>
                        <TouchableOpacity style={styles.cancelButton} onPress={() => setQuotationModalVisible(false)}>
                            <Text style={styles.cancelButtonText}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.saveButton} onPress={handleSaveQuotation}>
                            <Text style={styles.saveButtonText}>Save</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </SafeAreaView>
        </Modal>
    );

    const renderNegotiationModal = () => (
        <Modal visible={negotiationModalVisible} transparent={true} animationType="fade" onRequestClose={() => setNegotiationModalVisible(false)}>
            <SafeAreaView style={styles.modalOverlay}>
                <View style={[styles.modalContent, { maxWidth: 700, backgroundColor: colors.cardBackground }]}>
                    <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                        <Text style={[styles.modalTitle, { color: colors.text }]}>Move Deal to Negotiation</Text>
                        <TouchableOpacity onPress={() => setNegotiationModalVisible(false)}>
                            <Ionicons name="close" size={24} color={colors.subText} />
                        </TouchableOpacity>
                    </View>
                    <ScrollView style={styles.formContainer} contentContainerStyle={{ paddingBottom: 20 }}>
                        <View style={styles.inputGroup}>
                            <Text style={[styles.label, { color: colors.subText }]}>Project *</Text>
                            <TouchableOpacity
                                style={[styles.inputField, { borderColor: colors.border }]}
                                onPress={() => {
                                    if (!projectsLoading && projects.length === 0) {
                                        Alert.alert('Info', 'No projects found');
                                        return;
                                    }
                                    setProjectPickerVisible(true);
                                }}
                            >
                                <Text style={[styles.inputText, { color: colors.text }]}>{selectedProjectLabel}</Text>
                                <Ionicons name="chevron-down" size={20} color={colors.subText} />
                            </TouchableOpacity>
                            <Text style={[styles.helperText, { color: colors.subText }]}>Select the project to reserve a unit</Text>
                        </View>

                        {projectDetails?.blocks?.length ? (
                            <View style={styles.inputGroup}>
                                <Text style={[styles.label, { color: colors.subText }]}>Section</Text>
                                <TouchableOpacity
                                    style={[styles.inputField, { borderColor: colors.border }]}
                                    onPress={() => setShowSectionPicker((prev) => !prev)}
                                >
                                    <Text style={[styles.inputText, { color: colors.text }]}>
                                        {selectedSectionId ? projectDetails.blocks.find(block => block.id === selectedSectionId)?.name || 'All Sections' : 'All Sections'}
                                    </Text>
                                    <Ionicons name="chevron-down" size={20} color={colors.subText} />
                                </TouchableOpacity>
                                {showSectionPicker && (
                                    <View style={[styles.dropdownList, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                                        <ScrollView nestedScrollEnabled style={{ maxHeight: 150 }}>
                                            <TouchableOpacity
                                                style={[styles.dropdownItem, { borderBottomColor: colors.border }]}
                                                onPress={() => {
                                                    setSelectedSectionId('');
                                                    setShowSectionPicker(false);
                                                }}
                                            >
                                                <Text style={[styles.dropdownItemText, { color: colors.text }]}>All Sections</Text>
                                            </TouchableOpacity>
                                            {projectDetails.blocks.map(block => (
                                                <TouchableOpacity
                                                    key={block.id}
                                                    style={[styles.dropdownItem, { borderBottomColor: colors.border }]}
                                                    onPress={() => {
                                                        setSelectedSectionId(block.id);
                                                        setShowSectionPicker(false);
                                                    }}
                                                >
                                                    <Text style={[styles.dropdownItemText, { color: colors.text }]}>{block.name}</Text>
                                                </TouchableOpacity>
                                            ))}
                                        </ScrollView>
                                    </View>
                                )}
                            </View>
                        ) : null}

                        <View style={styles.inputGroup}>
                            <Text style={[styles.label, { color: colors.subText }]}>Search Units</Text>
                            <TextInput
                                style={[styles.inputField, { borderColor: colors.border, color: colors.text }]}
                                value={unitSearch}
                                onChangeText={setUnitSearch}
                                placeholder="Search by unit number"
                                placeholderTextColor={colors.subText}
                                maxLength={20}
                            />
                        </View>

                        <View style={[styles.sectionCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                            <View style={[styles.sectionHeader, { borderBottomColor: colors.border }]}>
                                <Text style={[styles.sectionTitle, { color: colors.text }]}>Units on Hold</Text>
                                <Text style={[styles.helperText, { color: colors.subText }]}>{filteredUnits.length} found</Text>
                            </View>
                            <View style={styles.sectionBody}>
                                {loadingUnits ? (
                                    <ActivityIndicator color={colors.primary} />
                                ) : filteredUnits.length === 0 ? (
                                    <Text style={[styles.helperText, { color: colors.subText }]}>No units available</Text>
                                ) : (
                                    filteredUnits.map((unit) => {
                                        const isSelected = negotiationSelectedUnitIds.has(unit.id);
                                        const isSold = unit.status === 'sold';
                                        const sectionName = projectDetails?.blocks?.find(block => block.id === unit.block_id)?.name;
                                        return (
                                            <TouchableOpacity
                                                key={unit.id}
                                                style={[
                                                    styles.unitCard,
                                                    { borderColor: colors.border, backgroundColor: colors.cardBackground },
                                                    isSelected && { borderColor: colors.primary, backgroundColor: theme === 'dark' ? '#0F172A' : '#EFF6FF' },
                                                    isSold && { opacity: 0.6 }
                                                ]}
                                                onPress={() => !isSold && toggleNegotiationUnit(unit.id)}
                                                disabled={isSold}
                                            >
                                                <View style={styles.unitHeader}>
                                                    <Text style={[styles.unitTitle, { color: colors.text }]}>{unit.plot_number}</Text>
                                                    <Text style={[styles.unitStatus, { color: unit.status === 'sold' ? '#EF4444' : colors.subText }]}>
                                                        {unit.status}
                                                    </Text>
                                                </View>
                                                {sectionName ? (
                                                    <Text style={[styles.unitMeta, { color: colors.subText }]}>Section: {sectionName}</Text>
                                                ) : null}
                                                <Text style={[styles.unitMeta, { color: colors.subText }]}>Size: {unit.plot_size || 'N/A'}</Text>
                                                <Text style={[styles.unitMeta, { color: colors.subText }]}>Price: {unit.price ? `₹${unit.price}` : 'N/A'}</Text>
                                            </TouchableOpacity>
                                        );
                                    })
                                )}
                            </View>
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={[styles.label, { color: colors.subText }]}>Hold Type *</Text>
                            <View style={styles.holdTypeGrid}>
                                {HOLD_STATUS_OPTIONS.map(option => {
                                    const isActive = negotiationHoldStatus === option.value;
                                    return (
                                        <TouchableOpacity
                                            key={option.value}
                                            style={[
                                                styles.holdTypeOption,
                                                { borderColor: isActive ? colors.primary : colors.border, backgroundColor: isActive ? (theme === 'dark' ? '#0F172A' : '#EFF6FF') : colors.cardBackground }
                                            ]}
                                            onPress={() => setNegotiationHoldStatus(option.value)}
                                        >
                                            <Text style={[styles.holdTypeTitle, { color: colors.text }]}>{option.label}</Text>
                                            <Text style={[styles.holdTypeDescription, { color: colors.subText }]}>{option.description}</Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>

                        <View style={styles.formRow}>
                            <View style={styles.halfInput}>
                                <Text style={[styles.label, { color: colors.subText }]}>Hold By</Text>
                                <View style={[styles.inputField, { borderColor: colors.border, backgroundColor: theme === 'dark' ? colors.background : '#F8FAFC' }]}>
                                    <Text style={[styles.inputText, { color: colors.text }]}>{user?.name || 'N/A'}</Text>
                                </View>
                            </View>
                            <View style={styles.halfInput}>
                                <Text style={[styles.label, { color: colors.subText }]}>Hold Expiry Date *</Text>
                                <TouchableOpacity style={[styles.inputField, { borderColor: colors.border }]} onPress={() => setShowNegotiationHoldExpiryPicker(true)}>
                                    <Text style={[styles.inputText, { color: colors.text }]}>{formatDate(negotiationHoldExpiryDate)}</Text>
                                    <Ionicons name="calendar-outline" size={20} color={colors.subText} />
                                </TouchableOpacity>
                                {showNegotiationHoldExpiryPicker && (
                                    <DateTimePicker
                                        value={negotiationHoldExpiryDate}
                                        mode="date"
                                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                        onChange={(_event, selectedDate) => {
                                            setShowNegotiationHoldExpiryPicker(false);
                                            if (selectedDate) setNegotiationHoldExpiryDate(selectedDate);
                                        }}
                                    />
                                )}
                            </View>
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={[styles.label, { color: colors.subText }]}>Stage</Text>
                            <View style={[styles.inputField, { backgroundColor: theme === 'dark' ? colors.background : '#F8FAFC', borderColor: colors.border }]}>
                                <Text style={[styles.inputText, { color: colors.text }]}>Negotiation</Text>
                            </View>
                        </View>
                    </ScrollView>
                    <View style={[styles.modalFooter, { borderTopColor: colors.border }]}>
                        <TouchableOpacity style={styles.cancelButton} onPress={() => setNegotiationModalVisible(false)}>
                            <Text style={styles.cancelButtonText}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.saveButton} onPress={handleSaveNegotiation}>
                            <Text style={styles.saveButtonText}>Move to Negotiation</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </SafeAreaView>
        </Modal>
    );

    const renderClosedWonModal = () => (
        <Modal visible={closedWonModalVisible} transparent={true} animationType="fade" onRequestClose={() => setClosedWonModalVisible(false)}>
            <SafeAreaView style={styles.modalOverlay}>
                <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
                    <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                        <Text style={[styles.modalTitle, { color: colors.text }]}>Closed Won</Text>
                        <TouchableOpacity onPress={() => setClosedWonModalVisible(false)}>
                            <Ionicons name="close" size={24} color={colors.subText} />
                        </TouchableOpacity>
                    </View>
                    <ScrollView style={styles.formContainer} contentContainerStyle={{ paddingBottom: 20 }}>
                        <View style={styles.inputGroup}>
                            <Text style={[styles.label, { color: colors.subText }]}>Project *</Text>
                            <TouchableOpacity
                                style={[styles.inputField, { borderColor: colors.border }]}
                                onPress={() => {
                                    if (!projectsLoading && projects.length === 0) {
                                        Alert.alert('Info', 'No projects found');
                                        return;
                                    }
                                    setProjectPickerVisible(true);
                                }}
                            >
                                <Text style={[styles.inputText, { color: colors.text }]}>{selectedProjectLabel}</Text>
                                <Ionicons name="chevron-down" size={20} color={colors.subText} />
                            </TouchableOpacity>
                            <Text style={[styles.helperText, { color: colors.subText }]}>Select the project for closing</Text>
                        </View>

                        {projectDetails?.blocks?.length ? (
                            <View style={styles.inputGroup}>
                                <Text style={[styles.label, { color: colors.subText }]}>Section</Text>
                                <TouchableOpacity
                                    style={[styles.inputField, { borderColor: colors.border }]}
                                    onPress={() => setShowSectionPicker((prev) => !prev)}
                                >
                                    <Text style={[styles.inputText, { color: colors.text }]}>
                                        {selectedSectionId ? projectDetails.blocks.find(block => block.id === selectedSectionId)?.name || 'All Sections' : 'All Sections'}
                                    </Text>
                                    <Ionicons name="chevron-down" size={20} color={colors.subText} />
                                </TouchableOpacity>
                                {showSectionPicker && (
                                    <View style={[styles.dropdownList, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                                        <ScrollView nestedScrollEnabled style={{ maxHeight: 150 }}>
                                            <TouchableOpacity
                                                style={[styles.dropdownItem, { borderBottomColor: colors.border }]}
                                                onPress={() => {
                                                    setSelectedSectionId('');
                                                    setShowSectionPicker(false);
                                                }}
                                            >
                                                <Text style={[styles.dropdownItemText, { color: colors.text }]}>All Sections</Text>
                                            </TouchableOpacity>
                                            {projectDetails.blocks.map(block => (
                                                <TouchableOpacity
                                                    key={block.id}
                                                    style={[styles.dropdownItem, { borderBottomColor: colors.border }]}
                                                    onPress={() => {
                                                        setSelectedSectionId(block.id);
                                                        setShowSectionPicker(false);
                                                    }}
                                                >
                                                    <Text style={[styles.dropdownItemText, { color: colors.text }]}>{block.name}</Text>
                                                </TouchableOpacity>
                                            ))}
                                        </ScrollView>
                                    </View>
                                )}
                            </View>
                        ) : null}

                        <View style={styles.inputGroup}>
                            <Text style={[styles.label, { color: colors.subText }]}>Search Units</Text>
                            <TextInput
                                style={[styles.inputField, { borderColor: colors.border, color: colors.text }]}
                                value={unitSearch}
                                onChangeText={setUnitSearch}
                                placeholder="Search by unit number"
                                placeholderTextColor={colors.subText}
                                maxLength={20}
                            />
                        </View>

                        <View style={[styles.sectionCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                            <View style={[styles.sectionHeader, { borderBottomColor: colors.border }]}>
                                <Text style={[styles.sectionTitle, { color: colors.text }]}>Units</Text>
                                <Text style={[styles.helperText, { color: colors.subText }]}>{filteredUnits.length} found</Text>
                            </View>
                            <View style={styles.sectionBody}>
                                {loadingUnits ? (
                                    <ActivityIndicator color={colors.primary} />
                                ) : filteredUnits.length === 0 ? (
                                    <Text style={[styles.helperText, { color: colors.subText }]}>No units available</Text>
                                ) : (
                                    filteredUnits.map((unit) => {
                                        const isSelected = closedWonSelectedUnitIds.has(unit.id);
                                        const isSold = unit.status === 'sold';
                                        const sectionName = projectDetails?.blocks?.find(block => block.id === unit.block_id)?.name;
                                        return (
                                            <TouchableOpacity
                                                key={unit.id}
                                                style={[
                                                    styles.unitCard,
                                                    { borderColor: colors.border, backgroundColor: colors.cardBackground },
                                                    isSelected && { borderColor: colors.primary, backgroundColor: theme === 'dark' ? '#0F172A' : '#EFF6FF' },
                                                    isSold && { opacity: 0.6 }
                                                ]}
                                                onPress={() => !isSold && toggleClosedWonUnit(unit.id)}
                                                disabled={isSold}
                                            >
                                                <View style={styles.unitHeader}>
                                                    <Text style={[styles.unitTitle, { color: colors.text }]}>{unit.plot_number}</Text>
                                                    <Text style={[styles.unitStatus, { color: unit.status === 'sold' ? '#EF4444' : colors.subText }]}>
                                                        {unit.status}
                                                    </Text>
                                                </View>
                                                {sectionName ? (
                                                    <Text style={[styles.unitMeta, { color: colors.subText }]}>Section: {sectionName}</Text>
                                                ) : null}
                                                <Text style={[styles.unitMeta, { color: colors.subText }]}>Size: {unit.plot_size || 'N/A'}</Text>
                                                <Text style={[styles.unitMeta, { color: colors.subText }]}>Price: {unit.price ? `₹${unit.price}` : 'N/A'}</Text>
                                                {isSelected ? (
                                                    <TextInput
                                                        style={[styles.unitPriceInput, { borderColor: colors.border, color: colors.text }]}
                                                        value={closedWonUnitPrices.get(unit.id) || ''}
                                                        onChangeText={(value) => updateClosedWonUnitPrice(unit.id, value)}
                                                        placeholder="Enter sold price"
                                                        placeholderTextColor={colors.subText}
                                                        keyboardType="numeric"
                                                        maxLength={12}
                                                    />
                                                ) : null}
                                            </TouchableOpacity>
                                        );
                                    })
                                )}
                            </View>
                        </View>

                        <View style={styles.formRow}>
                            <View style={styles.halfInput}>
                                <Text style={[styles.label, { color: colors.subText }]}>Sold To *</Text>
                                <TextInput
                                    style={[styles.inputField, { borderColor: colors.border, color: colors.text }]}
                                    value={closedWonSoldTo}
                                    onChangeText={setClosedWonSoldTo}
                                    placeholderTextColor={colors.subText}
                                    maxLength={50}
                                />
                            </View>
                            <View style={styles.halfInput}>
                                <Text style={[styles.label, { color: colors.subText }]}>Sold By *</Text>
                                <TextInput
                                    style={[styles.inputField, { borderColor: colors.border, color: colors.text }]}
                                    value={closedWonSoldBy}
                                    onChangeText={setClosedWonSoldBy}
                                    placeholderTextColor={colors.subText}
                                    maxLength={50}
                                />
                            </View>
                        </View>

                        <View style={styles.formRow}>
                            <View style={styles.halfInput}>
                                <Text style={[styles.label, { color: colors.subText }]}>Expected Registry Date *</Text>
                                <TouchableOpacity style={[styles.inputField, { borderColor: colors.border }]} onPress={() => setShowClosedWonRegistryPicker(true)}>
                                    <Text style={[styles.inputText, { color: colors.text }]}>{formatDate(closedWonExpectedRegistryDate)}</Text>
                                    <Ionicons name="calendar-outline" size={20} color={colors.subText} />
                                </TouchableOpacity>
                                {showClosedWonRegistryPicker && (
                                    <DateTimePicker
                                        value={closedWonExpectedRegistryDate}
                                        mode="date"
                                        display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                        onChange={(_event, selectedDate) => {
                                            setShowClosedWonRegistryPicker(false);
                                            if (selectedDate) setClosedWonExpectedRegistryDate(selectedDate);
                                        }}
                                    />
                                )}
                            </View>
                            <View style={styles.halfInput}>
                                <Text style={[styles.label, { color: colors.subText }]}>Final Amount *</Text>
                                <TextInput
                                    style={[styles.inputField, { borderColor: colors.border, color: colors.text }]}
                                    value={closedWonAmount}
                                    onChangeText={setClosedWonAmount}
                                    placeholderTextColor={colors.subText}
                                    keyboardType="numeric"
                                    maxLength={12}
                                />
                            </View>
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={[styles.label, { color: colors.subText }]}>Stage</Text>
                            <View style={[styles.inputField, { backgroundColor: theme === 'dark' ? colors.background : '#F8FAFC', borderColor: colors.border }]}>
                                <Text style={[styles.inputText, { color: colors.text }]}>Closed Won</Text>
                            </View>
                        </View>
                    </ScrollView>
                    <View style={[styles.modalFooter, { borderTopColor: colors.border }]}>
                        <TouchableOpacity style={styles.cancelButton} onPress={() => setClosedWonModalVisible(false)}>
                            <Text style={styles.cancelButtonText}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.saveButton} onPress={handleSaveClosedWon}>
                            <Text style={styles.saveButtonText}>Save</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </SafeAreaView>
        </Modal>
    );

    const renderClosedLostModal = () => (
        <Modal visible={closedLostModalVisible} transparent={true} animationType="fade" onRequestClose={() => setClosedLostModalVisible(false)}>
            <SafeAreaView style={styles.modalOverlay}>
                <View style={[styles.modalContent, { backgroundColor: colors.cardBackground }]}>
                    <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
                        <Text style={[styles.modalTitle, { color: colors.text }]}>Closed Lost</Text>
                        <TouchableOpacity onPress={() => setClosedLostModalVisible(false)}>
                            <Ionicons name="close" size={24} color={colors.subText} />
                        </TouchableOpacity>
                    </View>
                    <ScrollView style={styles.formContainer} contentContainerStyle={{ paddingBottom: 20 }}>
                        <View style={styles.formRow}>
                            <View style={styles.halfInput}>
                                <Text style={[styles.label, { color: colors.subText }]}>Budget *</Text>
                                <TextInput
                                    style={[styles.inputField, { borderColor: colors.border, color: colors.text }]}
                                    value={closedLostBudget}
                                    onChangeText={setClosedLostBudget}
                                    placeholderTextColor={colors.subText}
                                    keyboardType="numeric"
                                    maxLength={12}
                                />
                            </View>
                            <View style={styles.halfInput}>
                                <Text style={[styles.label, { color: colors.subText }]}>Loss Reason *</Text>
                                <TouchableOpacity
                                    style={[styles.inputField, { borderColor: colors.border }]}
                                    onPress={() => setShowClosedLostReasonPicker((prev) => !prev)}
                                >
                                    <Text style={[styles.inputText, { color: colors.text }]}>{closedLostReason}</Text>
                                    <Ionicons name="chevron-down" size={20} color={colors.subText} />
                                </TouchableOpacity>
                                {showClosedLostReasonPicker && (
                                    <View style={[styles.dropdownList, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                                        <ScrollView nestedScrollEnabled style={{ maxHeight: 160 }}>
                                            {LOSS_REASONS.map(reason => (
                                                <TouchableOpacity
                                                    key={reason}
                                                    style={[styles.dropdownItem, { borderBottomColor: colors.border }]}
                                                    onPress={() => {
                                                        setClosedLostReason(reason);
                                                        setShowClosedLostReasonPicker(false);
                                                    }}
                                                >
                                                    <Text style={[styles.dropdownItemText, { color: colors.text }]}>{reason}</Text>
                                                </TouchableOpacity>
                                            ))}
                                        </ScrollView>
                                    </View>
                                )}
                            </View>
                        </View>

                        {closedLostReason === 'Other' ? (
                            <View style={styles.inputGroup}>
                                <Text style={[styles.label, { color: colors.subText }]}>Custom Reason *</Text>
                                <TextInput
                                    style={[styles.inputField, { borderColor: colors.border, color: colors.text }]}
                                    value={closedLostCustomReason}
                                    onChangeText={setClosedLostCustomReason}
                                    placeholder="Enter reason"
                                    placeholderTextColor={colors.subText}
                                    maxLength={100}
                                />
                            </View>
                        ) : null}

                        <View style={styles.inputGroup}>
                            <Text style={[styles.label, { color: colors.subText }]}>Stage</Text>
                            <View style={[styles.inputField, { backgroundColor: theme === 'dark' ? colors.background : '#F8FAFC', borderColor: colors.border }]}>
                                <Text style={[styles.inputText, { color: colors.text }]}>Closed Lost</Text>
                            </View>
                        </View>
                    </ScrollView>
                    <View style={[styles.modalFooter, { borderTopColor: colors.border }]}>
                        <TouchableOpacity style={styles.cancelButton} onPress={() => setClosedLostModalVisible(false)}>
                            <Text style={styles.cancelButtonText}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.saveButton} onPress={handleSaveClosedLost}>
                            <Text style={styles.saveButtonText}>Save</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </SafeAreaView>
        </Modal>
    );

    const renderPipeline = () => (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={[styles.pipelineContainer, { backgroundColor: colors.cardBackground, borderBottomColor: colors.border }]}>
            {DEAL_STAGES.map((stage, index) => {
                const isActive = currentStage === stage;
                return (
                    <TouchableOpacity
                        key={stage}
                        style={[
                            styles.pipelineStep,
                            { borderColor: isActive ? colors.primary : colors.border },
                            isActive && { backgroundColor: theme === 'dark' ? colors.iconBackground : '#E0F2F1' } // Teal tint
                        ]}
                        onPress={() => handleStageChange(stage)}
                    >
                        {isActive && <Ionicons name="checkmark-circle" size={14} color={colors.primary} style={{ marginRight: 4 }} />}
                        <Text style={[
                            styles.pipelineText,
                            { color: isActive ? colors.primary : colors.subText },
                            isActive && { fontWeight: '700' }
                        ]}>
                            {stage}
                        </Text>
                    </TouchableOpacity>
                );
            })}
            <View style={{ width: 16 }} />
        </ScrollView>
    );

    const renderHeader = () => (
        <View style={[styles.header, { backgroundColor: colors.headerBackground, borderBottomColor: colors.border }]}>
            <TouchableOpacity onPress={() => navigation.navigate('dashboard')} style={styles.backButton}>
                <Ionicons name="arrow-back" size={24} color={colors.text} />
            </TouchableOpacity>

            <View style={styles.headerContent}>
                <Text style={[styles.headerTitleMain, { color: colors.text }]} numberOfLines={1}>{lead?.full_name || 'Deal Details'}</Text>
                <Text style={[styles.headerSubtitle, { color: colors.subText }]}>{lead?.phone || 'No Phone'}</Text>
            </View>

            <TouchableOpacity style={[styles.callButton, { backgroundColor: theme === 'dark' ? '#042F2E' : '#ECFDF5' }]} onPress={handleCall}>
                <Ionicons name="call" size={20} color="#10B981" />
            </TouchableOpacity>
        </View>
    );

    return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
            <StatusBar barStyle={theme === 'dark' ? "light-content" : "dark-content"} backgroundColor={colors.headerBackground} />
            {renderHeader()}
            {renderPipeline()}

            <View style={[styles.tabsContainer, { backgroundColor: colors.cardBackground }]}>
                <TouchableOpacity style={[styles.tab, activeTab === 'Overview' && { borderBottomColor: colors.primary }]} onPress={() => setActiveTab('Overview')}>
                    <Text style={[styles.tabText, { color: activeTab === 'Overview' ? colors.primary : colors.subText }]}>Overview</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.tab, activeTab === 'Timeline' && { borderBottomColor: colors.primary }]} onPress={() => setActiveTab('Timeline')}>
                    <Text style={[styles.tabText, { color: activeTab === 'Timeline' ? colors.primary : colors.subText }]}>Timeline</Text>
                </TouchableOpacity>
            </View>

            <View style={[styles.content, { backgroundColor: colors.background }]}>
                {activeTab === 'Overview' ? (
                    <ScrollView style={styles.scrollContent}>
                        {/* Owner Card */}
                        {/* Owner Card (Styled as Section) */}
                        <View style={[styles.sectionCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                            <View style={[styles.sectionHeader, { backgroundColor: theme === 'dark' ? colors.iconBackground : '#F8FAFC', borderBottomColor: colors.border }]}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                    <Ionicons name="person" size={18} color={colors.primary} />
                                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Deal Owner</Text>
                                </View>
                            </View>
                            <View style={styles.sectionBody}>
                                <View style={styles.ownerRow}>
                                    <View style={[styles.ownerAvatar, { backgroundColor: theme === 'dark' ? colors.iconBackground : '#E0F2F1' }]}>
                                        <Text style={{ color: colors.primary, fontWeight: 'bold' }}>
                                            {assignedUser?.name ? assignedUser.name.substring(0, 2).toUpperCase() : 'NA'}
                                        </Text>
                                    </View>
                                    <View>
                                        <Text style={[styles.value, { color: colors.text }]}> 
                                            {assignedUser ? assignedUser.name : (lead?.assigned_to ? 'Loading...' : 'Unassigned')}
                                        </Text>
                                        <Text style={[styles.label, { color: colors.subText, marginBottom: 0 }]}> 
                                            {assignedUser?.role ? assignedUser.role.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase()) : 'N/A'}
                                        </Text>
                                    </View>
                                </View>
                            </View>
                        </View>

                        {/* Deal Information (Styled as Section) */}
                        <View style={[styles.sectionCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
                            <View style={[styles.sectionHeader, { backgroundColor: theme === 'dark' ? colors.iconBackground : '#F8FAFC', borderBottomColor: colors.border }]}>
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                    <Ionicons name="information-circle" size={18} color={colors.primary} />
                                    <Text style={[styles.sectionTitle, { color: colors.text }]}>Deal Information</Text>
                                </View>
                                <TouchableOpacity onPress={() => setEditDescriptionModalVisible(true)}>
                                    <Ionicons name="create-outline" size={18} color={colors.subText} />
                                </TouchableOpacity>
                            </View>
                            <View style={styles.sectionBody}>
                                <Text style={[styles.label, { color: colors.subText }]}>Description</Text>
                                <Text style={[styles.value, { color: colors.text }]}>{lead?.description || 'No description provided.'}</Text>
                            </View>
                        </View>

                        <View style={{ height: 20 }} />
                    </ScrollView>
                ) : (
                    <View style={styles.timelineContainer}>
                        {loadingTimeline && !refreshingTimeline ? (
                            <ActivityIndicator size="large" color={colors.primary} style={{ marginTop: 20 }} />
                        ) : (
                            <FlatList
                                data={timelineEvents}
                                keyExtractor={(item) => item.id}
                                renderItem={({ item, index }) => (
                                    <View style={styles.timelineItem}>
                                        <View style={styles.timelineLeft}>
                                            <View style={[styles.timelineDot, { backgroundColor: '#3B82F6' }]} />
                                            {index < timelineEvents.length - 1 && <View style={[styles.timelineLine, { backgroundColor: colors.border }]} />}
                                        </View>
                                        <View style={styles.timelineContent}>
                                            <Text style={[styles.timelineTitle, { color: colors.text }]}>{item.title}</Text>
                                            <Text style={[styles.timelineDate, { color: colors.subText }]}>{item.created_at || item.event_date ? formatDate(new Date((item.created_at || item.event_date) as string)) : 'N/A'}</Text>
                                        </View>
                                    </View>
                                )}
                                contentContainerStyle={{ padding: 16 }}
                                refreshControl={<RefreshControl refreshing={refreshingTimeline} onRefresh={onRefreshTimeline} tintColor={colors.text} />}
                            />
                        )}
                    </View>
                )}
            </View>

            {renderSiteVisitModal()}
            {renderQuotationModal()}
            {renderNegotiationModal()}
            {renderClosedWonModal()}
            {renderClosedLostModal()}
            {renderEditDescriptionModal()}
            {renderProjectPickerModal()}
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
    backButton: {
        marginRight: 16,
    },
    headerContent: {
        flex: 1,
    },
    headerTitleMain: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    headerSubtitle: {
        fontSize: 12,
    },
    callButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    pipelineContainer: {
        paddingVertical: 12,
        paddingHorizontal: 16,
        borderBottomWidth: 1,
        maxHeight: 60,
    },
    pipelineStep: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
        borderWidth: 1,
        marginRight: 8,
        flexDirection: 'row',
        alignItems: 'center',
    },
    pipelineText: {
        fontSize: 12,
        fontWeight: '500',
    },
    tabsContainer: {
        flexDirection: 'row',
    },
    tab: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 2,
        borderBottomColor: 'transparent',
    },
    tabText: {
        fontWeight: '600',
    },
    content: {
        flex: 1,
    },
    scrollContent: {
        padding: 16,
    },
    card: {
        borderRadius: 12,
        borderWidth: 1,
        marginBottom: 16,
        overflow: 'hidden',
    },
    ownerHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
    },
    ownerAvatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        borderBottomWidth: 1,
    },
    cardTitle: {
        fontWeight: '700',
        fontSize: 16,
    },
    cardBody: {
        padding: 16,
    },
    label: {
        fontSize: 12,
        marginBottom: 4,
        fontWeight: '500',
    },
    value: {
        fontSize: 14,
    },
    timelineContainer: {
        flex: 1,
    },
    timelineItem: {
        flexDirection: 'row',
        marginBottom: 20,
    },
    timelineLeft: {
        width: 20,
        alignItems: 'center',
        marginRight: 12,
    },
    timelineDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
    },
    timelineLine: {
        width: 2,
        flex: 1,
        marginTop: 4,
    },
    timelineContent: {
        flex: 1,
    },
    timelineTitle: {
        fontSize: 14,
        fontWeight: '600',
        marginBottom: 4,
    },
    timelineDate: {
        fontSize: 12,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalContent: {
        width: '100%',
        borderRadius: 12,
        overflow: 'hidden',
        maxHeight: '80%',
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 16,
        borderBottomWidth: 1,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: 'bold',
    },
    formContainer: {
        padding: 16,
    },
    modalFooter: {
        flexDirection: 'row',
        padding: 16,
        borderTopWidth: 1,
        gap: 12,
        justifyContent: 'flex-end',
    },
    cancelButton: {
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 8,
        backgroundColor: '#F1F5F9',
    },
    cancelButtonText: {
        color: '#64748B',
        fontWeight: '600',
    },
    saveButton: {
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 8,
        backgroundColor: '#0056D2',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    saveButtonText: {
        color: '#fff',
        fontWeight: '600',
    },
    inputGroup: {
        marginBottom: 16,
    },
    inputField: {
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    inputText: {
        fontSize: 14,
    },
    helperText: {
        fontSize: 11,
        color: '#94A3B8',
        marginTop: 4,
    },
    formRow: {
        flexDirection: 'row',
        gap: 12,
        marginBottom: 16,
    },
    halfInput: {
        flex: 1,
    },
    dropdownList: {
        backgroundColor: '#fff',
        position: 'absolute',
        top: '100%',
        left: 0,
        right: 0,
        zIndex: 1000,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 8,
        marginTop: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 5,
    },
    dropdownItem: {
        padding: 10,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottomWidth: 1,
        borderBottomColor: '#F1F5F9',
    },
    dropdownItemText: {
        fontSize: 14,
        color: '#333',
    },
    // New Styles for Consistency
    sectionCard: {
        borderRadius: 8,
        marginBottom: 16,
        borderWidth: 1,
        overflow: 'hidden',
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 12,
        borderBottomWidth: 1,
    },
    sectionTitle: {
        fontSize: 14,
        fontWeight: '700',
    },
    sectionBody: {
        padding: 16,
    },
    unitCard: {
        borderWidth: 1,
        borderRadius: 8,
        padding: 12,
        marginBottom: 12,
    },
    unitHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 6,
    },
    unitTitle: {
        fontSize: 14,
        fontWeight: '700',
    },
    unitStatus: {
        fontSize: 12,
        textTransform: 'capitalize',
    },
    unitMeta: {
        fontSize: 12,
        marginTop: 2,
    },
    unitPriceInput: {
        marginTop: 8,
        borderWidth: 1,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
        fontSize: 14,
    },
    holdTypeGrid: {
        flexDirection: 'row',
        gap: 12,
    },
    holdTypeOption: {
        flex: 1,
        borderWidth: 1,
        borderRadius: 10,
        padding: 12,
    },
    holdTypeTitle: {
        fontSize: 14,
        fontWeight: '600',
        marginBottom: 4,
    },
    holdTypeDescription: {
        fontSize: 12,
    },
    ownerRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
});
