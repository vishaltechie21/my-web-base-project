import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '@shared/hooks/useProfile';
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization';
import { FeedbackService } from '@shared/api/feedbackService';
import type { Feedback } from '@shared/types/feedback';
import { Alert, Button, DataTable, FilterBar, PageHeader, ScrollableTabs, StatusBadge, type DataTableColumn } from '@shared/components/ui';
import Swal from 'sweetalert2';

type SourceTab = 'all' | 'internal' | 'erp';

const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, label]) => ({ value, label }));

const STATUSES = { new: 'New', in_progress: 'In Progress', waiting: 'Waiting', resolved: 'Resolved', closed: 'Closed' };
const TYPES = { complaint: 'Complaint', suggestion: 'Suggestion', appreciation: 'Appreciation', issue: 'Issue' };
const PRIORITIES = { high: 'High', medium: 'Medium', low: 'Low' };

const STATUS_TONES: Record<string, string> = { new: 'blue', waiting: 'amber', resolved: 'teal' };
const PRIORITY_TONES: Record<string, string> = { high: 'rose', medium: 'amber' };

const COLUMNS: DataTableColumn<Feedback>[] = [
  { key: 'title', header: 'Title', render: (_, item) => <span className="font-semibold text-neutral-900">{item.title}</span> },
  { key: 'type', header: 'Type', render: (_, item) => <span className="capitalize">{item.type}</span> },
  {
    key: 'priority',
    header: 'Priority',
    phone: true,
    render: (_, item) => (
      <StatusBadge showIcon={false} status={item.priority} tone={PRIORITY_TONES[item.priority]} label={PRIORITIES[item.priority]} />
    ),
  },
  {
    key: 'recipient_type',
    header: 'Sent To',
    render: (_, item) =>
      item.recipient_type === 'individual' ? item.recipient?.full_name : item.recipient_type === 'hr' ? 'HR' : <span className="capitalize">{item.recipient_type}</span>,
  },
  { key: 'sender', header: 'Sender', render: (_, item) => (item.is_anonymous ? 'Anonymous' : item.sender?.full_name || 'System') },
  { key: 'messages', header: 'Replies', align: 'right', render: (_, item) => item.messages?.length ?? 0 },
  { key: 'updated_at', header: 'Last Updated', render: (_, item) => new Date(item.updated_at).toLocaleDateString('en-IN') },
  { key: 'status', header: 'Status', render: (_, item) => <StatusBadge status={item.status} tone={STATUS_TONES[item.status]} label={STATUSES[item.status]} /> },
];

export default function FeedbackList() {
  const navigate = useNavigate();
  const { data: user } = useProfile();
  const { organizationId } = useHRMSOrganization();
  const [feedbacks, setFeedbacks] = useState<Feedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [priorityFilter, setPriorityFilter] = useState<string>('');

  const [activeTab, setActiveTab] = useState<SourceTab>('all');

  const isAdminOrOrgOrHR = user?.role === 'administrator' || user?.role === 'organization' || user?.role === 'hr';

  const loadFeedbacks = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      setError(null);
      const service = new FeedbackService(user, organizationId);
      const data = await service.getFeedbackList({
        status: statusFilter || undefined,
        type: typeFilter || undefined,
        priority: priorityFilter || undefined
      });
      setFeedbacks(data);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load feedbacks';
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  }, [user, organizationId, statusFilter, typeFilter, priorityFilter]);

  useEffect(() => {
    loadFeedbacks();
  }, [loadFeedbacks]);

  const filteredFeedbacks = feedbacks.filter(fb => {
    // HR visibility restriction: Only see internal feedback sent to them
    if (user?.role === 'hr') {
      const isInternal = fb.sender_type === 'user' || fb.sender_type === null;
      // If it's not internal, or if it's internal but not sent to this HR user, hide it.
      if (!isInternal || fb.recipient_id !== user.id) {
        return false;
      }
    }

    // Tab filtering
    if (activeTab === 'internal' && fb.sender_type !== 'user' && fb.sender_type !== null) return false;
    if (activeTab === 'erp' && fb.sender_type !== 'client') return false;

    const searchLower = searchTerm.toLowerCase().trim();
    if (!searchLower) return true;

    const matchesTitle = (fb.title || '').toLowerCase().includes(searchLower);
    const matchesDescription = (fb.description || '').toLowerCase().includes(searchLower);
    const matchesRecipient = fb.recipient?.full_name?.toLowerCase().includes(searchLower);
    const matchesSender = !fb.is_anonymous && fb.sender?.full_name?.toLowerCase().includes(searchLower);

    return matchesTitle || matchesDescription || matchesRecipient || matchesSender;
  });

  const handleDelete = async (id: string) => {
    if (!user) return;

    try {
      const result = await Swal.fire({
        title: 'Are you sure?',
        text: "You won't be able to revert this!",
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#3085d6',
        cancelButtonColor: '#d33',
        confirmButtonText: 'Yes, delete it!'
      });

      if (result.isConfirmed) {
        setDeletingId(id);
        const service = new FeedbackService(user, organizationId);
        await service.deleteFeedback(id);
        
        await Swal.fire(
          'Deleted!',
          'Feedback has been deleted.',
          'success'
        );
        
        loadFeedbacks();
      }
    } catch (err) {
      Swal.fire(
        'Error!',
        err instanceof Error ? err.message : 'Failed to delete feedback',
        'error'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const canDelete = user?.role === 'administrator' || user?.role === 'organization';
  const resetFilters = () => {
    setStatusFilter('');
    setTypeFilter('');
    setPriorityFilter('');
    setSearchTerm('');
  };

  return (
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader
        title="Feedback"
        subtitle="Suggestions, complaints and issues, with their replies."
        icon="fas fa-comment-dots"
        actions={
          <Button size="sm" icon="fas fa-plus" onClick={() => navigate('/feedback/create')}>
            New Feedback
          </Button>
        }
      />

      {isAdminOrOrgOrHR && (
        <ScrollableTabs<SourceTab>
          sticky={false}
          containerClassName="mb-3"
          activeTab={activeTab}
          onChange={setActiveTab}
          tabs={[
            { key: 'all', label: 'All' },
            { key: 'internal', label: 'Internal' },
            ...(canDelete ? [{ key: 'erp' as const, label: 'ERP' }] : []),
          ]}
        />
      )}

      <FilterBar
        searchValue={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search title, text or person"
        selectFilters={[
          { id: 'status', label: 'Status', value: statusFilter, onChange: setStatusFilter, allLabel: 'All statuses', options: options(STATUSES) },
          { id: 'type', label: 'Type', value: typeFilter, onChange: setTypeFilter, allLabel: 'All types', options: options(TYPES) },
          { id: 'priority', label: 'Priority', value: priorityFilter, onChange: setPriorityFilter, allLabel: 'All priorities', options: options(PRIORITIES) },
        ]}
        hasActiveFilters={Boolean(statusFilter || typeFilter || priorityFilter || searchTerm)}
        onReset={resetFilters}
      />

      {error && <Alert className="mb-3">{error}</Alert>}

      <DataTable
        data={filteredFeedbacks}
        columns={COLUMNS}
        loading={loading}
        showSearch={false}
        emptyTitle="No feedback found"
        onRowClick={(item) => navigate(`/feedback/${item.id}`)}
        rowActions={
          canDelete
            ? (item) => (
                <Button
                  size="xs"
                  variant="ghost"
                  iconOnly
                  icon="fas fa-trash"
                  aria-label={`Delete ${item.title}`}
                  loading={deletingId === item.id}
                  onClick={() => void handleDelete(item.id)}
                />
              )
            : undefined
        }
      />
    </div>
  );
}
