import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '@shared/hooks/useProfile';
import { useHRMSOrganization } from '@shared/hooks/useHRMSOrganization';
import { FeedbackService } from '@admin/feedback/api/feedbackService';
import type { Feedback, FeedbackPriority, FeedbackStatus } from '@admin/feedback/types';
import Swal from 'sweetalert2';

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

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [activeTab, setActiveTab] = useState<'all' | 'internal' | 'erp'>('all');

  const isAdminOrOrgOrHR = user?.role === 'administrator' || user?.role === 'organization' || user?.role === 'hr';

  const loadFeedbacks = React.useCallback(async () => {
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

  // Pagination logic
  const totalPages = Math.ceil(filteredFeedbacks.length / itemsPerPage);
  const paginatedFeedbacks = filteredFeedbacks.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, typeFilter, priorityFilter, itemsPerPage]);

  const getPriorityBadge = (priority: FeedbackPriority) => {
    switch (priority) {
      case 'high': return <span className="px-2 py-1 text-xs font-semibold rounded-full bg-red-100 text-red-700 border border-red-200">High</span>;
      case 'medium': return <span className="px-2 py-1 text-xs font-semibold rounded-full bg-yellow-100 text-yellow-700 border border-yellow-200">Medium</span>;
      case 'low': return <span className="px-2 py-1 text-xs font-semibold rounded-full bg-green-100 text-green-700 border border-green-200">Low</span>;
      default: return <span className="px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-700 border border-gray-200">Unknown</span>;
    }
  };

  const getStatusBadge = (status: FeedbackStatus) => {
    const format = (s: string) => s.replace('_', ' ');
    switch (status) {
      case 'new': return <span className="px-2 py-1 text-xs font-semibold rounded-full bg-blue-100 text-blue-700 border border-blue-200">New</span>;
      case 'in_progress': return <span className="px-2 py-1 text-xs font-semibold rounded-full bg-purple-100 text-purple-700 border border-purple-200">In Progress</span>;
      case 'waiting': return <span className="px-2 py-1 text-xs font-semibold rounded-full bg-orange-100 text-orange-700 border border-orange-200">Waiting</span>;
      case 'resolved': return <span className="px-2 py-1 text-xs font-semibold rounded-full bg-green-100 text-green-700 border border-green-200">Resolved</span>;
      case 'closed': return <span className="px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-700 border border-gray-200">Closed</span>;
      default: return <span className="px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-700 border border-gray-200">{format(status)}</span>;
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'complaint': return <i className="fas fa-exclamation-circle text-red-500 mr-2"></i>;
      case 'suggestion': return <i className="fas fa-lightbulb text-yellow-500 mr-2"></i>;
      case 'appreciation': return <i className="fas fa-heart text-pink-500 mr-2"></i>;
      case 'issue': return <i className="fas fa-bug text-orange-500 mr-2"></i>;
      default: return <i className="fas fa-comment text-gray-500 mr-2"></i>;
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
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

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4">
        <div>
          <div className="flex items-center mb-2">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg text-white">
              <i className="fas fa-comments text-xl"></i>
            </div>
            <h1 className="text-4xl font-bold text-neutral-800">Feedback & Support</h1>
          </div>
        </div>

        <div className="flex items-center space-x-4 w-full md:w-auto">
          <div className="relative flex-1 md:w-64 lg:w-80">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              <i className="fas fa-search text-neutral-400"></i>
            </div>
            <input
              type="text"
              placeholder="Search feedback..."
              className="w-full pl-10 pr-4 py-2 border border-neutral-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary text-sm shadow-sm"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-400 hover:text-neutral-600"
              >
                <i className="fas fa-times-circle"></i>
              </button>
            )}
          </div>
          <button
            onClick={() => navigate('/feedback/create')}
            className="inline-flex items-center px-4 py-2 border border-transparent rounded-lg shadow-md text-sm font-semibold text-white bg-primary hover:bg-primary-dark transition-all whitespace-nowrap"
          >
            <i className="fas fa-plus mr-2"></i>
            New Feedback
          </button>
        </div>
      </div>

      {/* Role-based Tabs */}
      {isAdminOrOrgOrHR && (
        <div className="flex space-x-1 p-1 bg-neutral-100 rounded-xl mb-6 max-w-md">
          <button
            onClick={() => setActiveTab('all')}
            className={`flex-1 flex items-center justify-center py-2 px-4 text-sm font-medium rounded-lg transition-all ${
              activeTab === 'all'
                ? 'bg-white text-primary shadow-sm'
                : 'text-neutral-500 hover:text-neutral-700 hover:bg-white/50'
            }`}
          >
            <i className="fas fa-th-list mr-2"></i>
            All
          </button>
          <button
            onClick={() => setActiveTab('internal')}
            className={`flex-1 flex items-center justify-center py-2 px-4 text-sm font-medium rounded-lg transition-all ${
              activeTab === 'internal'
                ? 'bg-white text-primary shadow-sm'
                : 'text-neutral-500 hover:text-neutral-700 hover:bg-white/50'
            }`}
          >
            <i className="fas fa-user-shield mr-2"></i>
            Internal
          </button>
          {/* Only show ERP tab for Admin and Organization */}
          {(user?.role === 'administrator' || user?.role === 'organization') && (
            <button
              onClick={() => setActiveTab('erp')}
              className={`flex-1 flex items-center justify-center py-2 px-4 text-sm font-medium rounded-lg transition-all ${
                activeTab === 'erp'
                  ? 'bg-white text-primary shadow-sm'
                  : 'text-neutral-500 hover:text-neutral-700 hover:bg-white/50'
              }`}
            >
              <i className="fas fa-external-link-alt mr-2"></i>
              ERP
            </button>
          )}
        </div>
      )}

      {/* Filters Section */}
      <div className="bg-white p-4 rounded-lg shadow-sm border border-gray-200 mb-6 flex flex-wrap gap-4 justify-between items-center">
        <div className="relative flex-grow max-w-sm mr-2">
          <i className="fas fa-search absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400"></i>
          <input
            type="text"
            placeholder="Search feedback..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md text-sm focus:ring-primary focus:border-primary focus:outline-none"
          />
        </div>
        <div className="flex justify-evenly gap-2">
          <div className="flex items-center gap-2 hidden sm:flex">
            <i className="fas fa-filter text-gray-400"></i>
            <span className="text-sm font-medium text-gray-700">Filter by:</span>
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="border border-gray-300 rounded-md text-sm p-2 focus:ring-primary focus:border-primary"
          >
            <option value="">All Statuses</option>
            <option value="new">New</option>
            <option value="in_progress">In Progress</option>
            <option value="waiting">Waiting</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="border border-gray-300 rounded-md text-sm p-2 focus:ring-primary focus:border-primary"
          >
            <option value="">All Types</option>
            <option value="complaint">Complaint</option>
            <option value="suggestion">Suggestion</option>
            <option value="appreciation">Appreciation</option>
            <option value="issue">Issue</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="border border-gray-300 rounded-md text-sm p-2 focus:ring-primary focus:border-primary"
          >
            <option value="">All Priorities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          {(statusFilter || typeFilter || priorityFilter || searchTerm) && (
            <button
              onClick={() => { setStatusFilter(''); setTypeFilter(''); setPriorityFilter(''); setSearchTerm(''); }}
              className="text-sm text-gray-500 hover:text-gray-700 underline ml-auto"
            >
              Clear Filters
            </button>
          )}
        </div>

        <div className="flex items-center space-x-2">
          <span className="text-sm text-neutral-600">Show:</span>
          <select
            value={itemsPerPage}
            onChange={(e) => setItemsPerPage(Number(e.target.value))}
            className="border border-neutral-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary bg-white text-neutral-800 cursor-pointer shadow-sm"
          >
            <option value={5}>5 items</option>
            <option value={10}>10 items</option>
            <option value={20}>20 items</option>
            <option value={50}>50 items</option>
          </select>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border-l-4 border-red-400 p-4 mb-6">
          <div className="flex">
            <div className="flex-shrink-0">
              <i className="fas fa-exclamation-circle text-red-400"></i>
            </div>
            <div className="ml-3">
              <p className="text-sm text-red-700">{error}</p>
            </div>
          </div>
        </div>
      )}

      {/* Loading State */}
      {loading && filteredFeedbacks.length === 0 ? (
        <div className="flex justify-center items-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
      ) : (
                <div className="bg-white shadow-lg rounded-lg overflow-hidden border border-gray-200">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Title</th>
                  <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                  <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Priority</th>
                  <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Recipient</th>
                  <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Sender</th>
                  <th className="px-6 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Last Updated</th>
                  <th className="px-6 py-4 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {(() => {
                  if (filteredFeedbacks.length === 0) {
                    return (
                      <tr>
                        <td colSpan={8} className="px-6 py-10 text-center text-gray-500">
                          <div className="flex flex-col items-center justify-center">
                            <i className="fas fa-search text-4xl text-gray-300 mb-3"></i>
                            <p>No feedback found matching your search.</p>
                          </div>
                        </td>
                      </tr>
                    );
                  }

                  return paginatedFeedbacks.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-gray-50 cursor-pointer transition-colors duration-150 ease-in-out"
                      onClick={() => navigate(`/feedback/${item.id}`)}
                    >
                      <td className="px-6 py-4">
                        <div className="flex flex-col">
                          <span className="text-sm font-medium text-gray-900 line-clamp-1" title={item.title}>{item.title}</span>
                          {item.is_anonymous && (
                            <span className="flex items-center text-xs text-gray-500 mt-1">
                              <i className="fas fa-user-secret mr-1"></i> Anonymous
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          {getTypeIcon(item.type)}
                          <span className="text-sm text-gray-700 capitalize">{item.type}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {getPriorityBadge(item.priority)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {getStatusBadge(item.status)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        <div className="flex items-center">
                          <i className="fas fa-user-tag text-gray-400 mr-2"></i>
                          {item.recipient_type === 'individual' ? item.recipient?.full_name : <span className="capitalize">{item.recipient_type}</span>}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        <div className="flex items-center">
                          <i className={`fas ${item.is_anonymous ? 'fa-user-secret' : 'fa-user'} text-gray-400 mr-2`}></i>
                          <span className={item.is_anonymous ? 'italic font-medium text-gray-400' : ''}>
                            {item.is_anonymous ? 'Anonymous' : item.sender?.full_name || 'System'}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                        <div className="flex items-center justify-between">
                          <div>
                            <i className="far fa-clock text-gray-400 mr-1"></i>
                            {new Date(item.updated_at).toLocaleDateString()}
                          </div>
                          {item.messages && item.messages.length > 0 && (
                            <div className="flex items-center bg-primary/10 text-primary px-2 py-0.5 rounded-full text-xs font-bold" title={`${item.messages.length} messages`}>
                              <i className="fas fa-comment-dots mr-1.5"></i>
                              {item.messages.length}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex items-center justify-end gap-3">
                          {user && (user.role === 'administrator' || user.role === 'organization') && (
                            <button
                              disabled={deletingId === item.id}
                              onClick={(e) => handleDelete(e, item.id)}
                              className="text-gray-400 hover:text-red-600 transition-colors p-1"
                              title="Delete Feedback"
                            >
                              {deletingId === item.id ? (
                                <i className="fas fa-spinner fa-spin"></i>
                              ) : (
                                <i className="far fa-trash-alt"></i>
                              )}
                            </button>
                          )}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/feedback/${item.id}`);
                            }}
                            className="text-gray-400 hover:text-primary transition-colors p-1"
                          >
                            <i className="fas fa-chevron-right text-lg"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {totalPages > 0 && (
            <div className="px-6 py-4 border-t border-neutral-200 bg-background-secondary flex-shrink-0 mt-6 rounded-b-lg">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => setCurrentPage(1)}
                    disabled={currentPage === 1}
                    className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <i className="fas fa-angle-double-left mr-1"></i>
                    First
                  </button>
                  <button
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    <i className="fas fa-angle-left mr-1"></i>
                    Previous
                  </button>
                </div>

                <div className="flex items-center space-x-2">
                  <span className="text-sm text-neutral-600">
                    Page {currentPage} of {totalPages}
                  </span>
                </div>

                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages || totalPages === 0}
                    className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    Next
                    <i className="fas fa-angle-right ml-1"></i>
                  </button>
                  <button
                    onClick={() => setCurrentPage(totalPages)}
                    disabled={currentPage === totalPages || totalPages === 0}
                    className="px-3 py-1 text-sm border border-neutral-300 rounded-md hover:bg-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    Last
                    <i className="fas fa-angle-double-right ml-1"></i>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
