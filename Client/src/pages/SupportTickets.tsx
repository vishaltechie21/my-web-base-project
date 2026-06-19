import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { SupportTicketService } from '../services/supportTicketService';
import CreateSupportTicketModal from '../components/CreateSupportTicketModal';
import type { SupportTicket, TicketStatus, TicketCounts } from '../types/supportTicket';
import { formatDistanceToNow } from 'date-fns';

export default function SupportTickets() {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [counts, setCounts] = useState<TicketCounts>({
    total: 0,
    pending: 0,
    in_progress: 0,
    resolved: 0,
    closed: 0
  });
  const [isLoading, setIsLoading] = useState(true);
  const [selectedStatus, setSelectedStatus] = useState<TicketStatus | 'all'>('all');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    loadTickets();
    loadCounts();
  }, [selectedStatus]);

  const loadTickets = async () => {
    setIsLoading(true);
    try {
      const status = selectedStatus === 'all' ? undefined : selectedStatus;
      const data = await SupportTicketService.getMyTickets(status);
      setTickets(data);
    } catch (error) {
      console.error('Failed to load tickets:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadCounts = async () => {
    try {
      const data = await SupportTicketService.getTicketCounts();
      setCounts(data);
    } catch (error) {
      console.error('Failed to load counts:', error);
    }
  };

  const handleTicketCreated = () => {
    loadTickets();
    loadCounts();
  };

  const handleTicketClick = (ticketId: string) => {
    navigate(`/support-tickets/view/${ticketId}`);
  };

  const getStatusBadge = (status: TicketStatus) => {
    const styles = {
      pending: 'bg-yellow-100 text-yellow-800 border-yellow-200',
      in_progress: 'bg-blue-100 text-blue-800 border-blue-200',
      resolved: 'bg-green-100 text-green-800 border-green-200',
      closed: 'bg-gray-100 text-gray-800 border-gray-200',
      cancelled: 'bg-red-100 text-red-800 border-red-200'
    };

    const labels = {
      pending: 'Pending',
      in_progress: 'In Progress',
      resolved: 'Resolved',
      closed: 'Closed',
      cancelled: 'Cancelled'
    };

    return (
      <span className={`px-3 py-1 rounded-full text-xs font-medium border ${styles[status]}`}>
        {labels[status]}
      </span>
    );
  };

  const getPriorityBadge = (priority: string) => {
    const styles = {
      low: 'bg-green-100 text-green-700',
      medium: 'bg-blue-100 text-blue-700',
      high: 'bg-orange-100 text-orange-700',
      urgent: 'bg-red-100 text-red-700'
    };

    return (
      <span className={`px-2 py-1 rounded text-xs font-medium ${styles[priority as keyof typeof styles]}`}>
        {priority.toUpperCase()}
      </span>
    );
  };

  const filteredTickets = tickets.filter((ticket) => {
    const matchesSearch =
      ticket.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ticket.ticket_number.toLowerCase().includes(searchQuery.toLowerCase()) ||
      ticket.description?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h1 className="text-3xl font-bold text-gray-900">My Support Tickets</h1>
              <p className="text-gray-600 mt-1">View and manage your support tickets</p>
            </div>
            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="px-6 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2 shadow-md"
            >
              <i className="fas fa-plus"></i>
              New Ticket
            </button>
          </div>
        </div>

        {/* Status Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-6">
          <button
            onClick={() => setSelectedStatus('all')}
            className={`p-4 rounded-lg border-2 transition-all ${
              selectedStatus === 'all'
                ? 'border-blue-500 bg-blue-50 shadow-md'
                : 'border-gray-200 bg-white hover:border-blue-300'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <i className="fas fa-ticket-alt text-blue-600 text-xl"></i>
              <span className="text-2xl font-bold text-gray-900">{counts.total}</span>
            </div>
            <p className="text-sm font-medium text-gray-600">Total Tickets</p>
          </button>

          <button
            onClick={() => setSelectedStatus('pending')}
            className={`p-4 rounded-lg border-2 transition-all ${
              selectedStatus === 'pending'
                ? 'border-yellow-500 bg-yellow-50 shadow-md'
                : 'border-gray-200 bg-white hover:border-yellow-300'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <i className="fas fa-clock text-yellow-600 text-xl"></i>
              <span className="text-2xl font-bold text-gray-900">{counts.pending}</span>
            </div>
            <p className="text-sm font-medium text-gray-600">Pending</p>
          </button>

          <button
            onClick={() => setSelectedStatus('in_progress')}
            className={`p-4 rounded-lg border-2 transition-all ${
              selectedStatus === 'in_progress'
                ? 'border-blue-500 bg-blue-50 shadow-md'
                : 'border-gray-200 bg-white hover:border-blue-300'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <i className="fas fa-spinner text-blue-600 text-xl"></i>
              <span className="text-2xl font-bold text-gray-900">{counts.in_progress}</span>
            </div>
            <p className="text-sm font-medium text-gray-600">In Progress</p>
          </button>

          <button
            onClick={() => setSelectedStatus('resolved')}
            className={`p-4 rounded-lg border-2 transition-all ${
              selectedStatus === 'resolved'
                ? 'border-green-500 bg-green-50 shadow-md'
                : 'border-gray-200 bg-white hover:border-green-300'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <i className="fas fa-check-circle text-green-600 text-xl"></i>
              <span className="text-2xl font-bold text-gray-900">{counts.resolved}</span>
            </div>
            <p className="text-sm font-medium text-gray-600">Resolved</p>
          </button>

          <button
            onClick={() => setSelectedStatus('closed')}
            className={`p-4 rounded-lg border-2 transition-all ${
              selectedStatus === 'closed'
                ? 'border-gray-500 bg-gray-50 shadow-md'
                : 'border-gray-200 bg-white hover:border-gray-300'
            }`}
          >
            <div className="flex items-center justify-between mb-2">
              <i className="fas fa-times-circle text-gray-600 text-xl"></i>
              <span className="text-2xl font-bold text-gray-900">{counts.closed}</span>
            </div>
            <p className="text-sm font-medium text-gray-600">Closed</p>
          </button>
        </div>

        {/* Search Bar */}
        <div className="bg-white rounded-lg shadow-sm p-4 mb-6">
          <div className="relative">
            <i className="fas fa-search absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400"></i>
            <input
              type="text"
              placeholder="Search tickets by subject, number, or description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
        </div>

        {/* Tickets List */}
        <div className="bg-white rounded-lg shadow-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-200">
            <h2 className="text-lg font-semibold text-gray-900">
              Support Tickets
              <span className="ml-2 text-sm font-normal text-gray-500">
                (Showing {filteredTickets.length} of {tickets.length})
              </span>
            </h2>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-center">
                <i className="fas fa-spinner fa-spin text-4xl text-blue-600 mb-4"></i>
                <p className="text-gray-600">Loading tickets...</p>
              </div>
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12">
              <i className="fas fa-inbox text-6xl text-gray-300 mb-4"></i>
              <p className="text-gray-600 text-lg mb-2">
                {searchQuery ? 'No tickets found matching your search' : 'No tickets yet'}
              </p>
              <p className="text-gray-500 text-sm">
                {searchQuery ? 'Try adjusting your search terms' : 'Create your first support ticket to get started'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-200">
              {filteredTickets.map((ticket) => (
                <div
                  key={ticket.id}
                  onClick={() => handleTicketClick(ticket.id)}
                  className="p-6 hover:bg-gray-50 cursor-pointer transition-colors"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <span className="text-sm font-mono text-gray-500">{ticket.ticket_number}</span>
                        {getStatusBadge(ticket.status)}
                        {getPriorityBadge(ticket.priority)}
                      </div>
                      
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">
                        {ticket.subject}
                      </h3>
                      
                      {ticket.description && (
                        <p className="text-gray-600 text-sm mb-3 line-clamp-2">
                          {ticket.description}
                        </p>
                      )}

                      <div className="flex items-center gap-6 text-sm text-gray-500">
                        <div className="flex items-center gap-2">
                          <i className="fas fa-user"></i>
                          <span>From: {ticket.creator?.name || 'Unknown'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <i className="fas fa-arrow-right"></i>
                          <span>To: {ticket.assignee?.name || 'Unknown'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <i className="far fa-clock"></i>
                          <span>{formatDistanceToNow(new Date(ticket.created_at), { addSuffix: true })}</span>
                        </div>
                      </div>
                    </div>

                    <button className="ml-4 text-gray-400 hover:text-gray-600">
                      <i className="fas fa-chevron-right"></i>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Create Ticket Modal */}
      <CreateSupportTicketModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onTicketCreated={handleTicketCreated}
      />
    </div>
  );
}
