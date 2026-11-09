import { useCallback, useEffect, useMemo, useState } from "react";
import { format, formatDistanceToNow } from "date-fns";
import { useNavigate, useParams } from "react-router-dom";
import Swal from "sweetalert2";
import { useProfile } from "../../hooks/useProfile";
import { usePermissions } from "../../components/layout/permissions-context";
import { SupportTicketService } from "../../services/supportTicketService";
import type { TicketStatus, TicketWithMessages } from "../../types/supportTicket";

type DetailTab = "information" | "conversation" | "timeline";

type TimelineItem = {
  id: string;
  title: string;
  description: string;
  date: string;
  icon: string;
  tone: "primary" | "info" | "success" | "warning" | "neutral";
};

export default function SupportTicketDetail() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const { hasPermission } = usePermissions();
  // Organization role always has permission to change ticket status, users need the permission
  const canChangeTicketStatus =
    profile?.role === "organization" || hasPermission("resolve_support_ticket");
  // TODO: Conversation feature disabled
  // const { socket, isConnected } = useSocketContext();
  const [ticket, setTicket] = useState<TicketWithMessages | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // TODO: Conversation feature disabled
  // const [message, setMessage] = useState('');
  // const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [activeTab, setActiveTab] = useState<DetailTab>("information");
  const [selectedStatus, setSelectedStatus] = useState<TicketStatus | null>(
    null,
  );
  const [deadline, setDeadline] = useState<string>("");
  const [showDeadlineModal, setShowDeadlineModal] = useState(false);
  // const messagesEndRef = useRef<HTMLDivElement>(null);

  // TODO: Conversation feature disabled
  // const scrollToBottom = () => {
  //   messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  // };

  const loadTicket = useCallback(async () => {
    if (!ticketId) return;

    setIsLoading(true);
    try {
      const data = await SupportTicketService.getTicketById(ticketId);
      setTicket(data);
    } catch (error) {
      console.error("Failed to load ticket:", error);
      await Swal.fire({
        icon: "error",
        title: "Error",
        text: "Failed to load ticket details",
      });
      navigate("/support-tickets");
    } finally {
      setIsLoading(false);
    }
  }, [ticketId, navigate]);

  useEffect(() => {
    if (ticketId) {
      void loadTicket();
    }
  }, [ticketId, loadTicket]);

  // TODO: Conversation feature disabled - scroll to bottom effect
  // useEffect(() => {
  //   if (activeTab === 'conversation') {
  //     scrollToBottom();
  //   }
  // }, [ticket?.messages, activeTab]);

  // TODO: Conversation feature disabled - keeping code commented for potential future use
  // Socket listeners for real-time message updates
  // useEffect(() => {
  //   if (!socket || !isConnected || !ticketId) return;

  //   socket.emit('support-ticket:join', ticketId);

  //   const handleNewMessage = (newMessage: TicketMessage) => {
  //     setTicket((prev) => {
  //       if (!prev) return prev;

  //       const exists = prev.messages.some((item) => item.id === newMessage.id);
  //       if (exists) return prev;

  //       return {
  //         ...prev,
  //         messages: [...prev.messages, newMessage],
  //         updated_at: new Date().toISOString()
  //       };
  //     });

  //     setTimeout(scrollToBottom, 100);
  //   };

  //   const handleStatusUpdate = (data: { status: TicketStatus; updated_at: string; resolved_at?: string; closed_at?: string }) => {
  //     setTicket((prev) => {
  //       if (!prev) return prev;

  //       return {
  //         ...prev,
  //         status: data.status,
  //         updated_at: data.updated_at,
  //         resolved_at: data.resolved_at || prev.resolved_at,
  //         closed_at: data.closed_at || prev.closed_at
  //       };
  //     });
  //   };

  //   socket.on('support-ticket:new-message', handleNewMessage);
  //   socket.on('support-ticket:status-update', handleStatusUpdate);

  //   return () => {
  //     socket.emit('support-ticket:leave', ticketId);
  //     socket.off('support-ticket:new-message', handleNewMessage);
  //     socket.off('support-ticket:status-update', handleStatusUpdate);
  //   };
  // }, [socket, isConnected, ticketId]);

  // TODO: Conversation feature disabled - keeping code commented for potential future use
  // const handleSendMessage = async (e: React.FormEvent<HTMLFormElement>) => {
  //   e.preventDefault();

  //   if (!message.trim() || !ticketId || !ticket) return;

  //   setIsSendingMessage(true);
  //   try {
  //     const newMessage = await SupportTicketService.addMessage(ticketId, message.trim());

  //     setTicket({
  //       ...ticket,
  //       messages: [...ticket.messages, newMessage]
  //     });

  //     if (socket && isConnected) {
  //       socket.emit('support-ticket:message-sent', {
  //         ticketId,
  //         message: newMessage
  //       });
  //     }

  //     setMessage('');
  //     setActiveTab('conversation');
  //     scrollToBottom();
  //   } catch (error) {
  //     console.error('Failed to send message:', error);
  //     await Swal.fire({
  //       icon: 'error',
  //       title: 'Error',
  //       text: 'Failed to send message'
  //     });
  //   } finally {
  //     setIsSendingMessage(false);
  //   }
  // };

  const handleStatusChange = async (
    newStatus: TicketStatus,
    deadlineInput?: string,
  ) => {
    if (!ticketId || !ticket) return;

    const result = await Swal.fire({
      title: "Change Ticket Status?",
      text: `Are you sure you want to mark this ticket as ${newStatus.replace("_", " ")}?`,
      icon: "question",
      showCancelButton: true,
      confirmButtonText: "Yes, change status",
      cancelButtonText: "Cancel",
    });

    if (!result.isConfirmed) return;

    setIsUpdatingStatus(true);
    try {
      const updatedTicket = await SupportTicketService.updateTicketStatus(
        ticketId,
        newStatus,
        deadlineInput,
      );
      setTicket({
        ...ticket,
        ...updatedTicket,
      });

      await Swal.fire({
        icon: "success",
        title: "Status Updated",
        text: `Ticket status changed to ${newStatus.replace("_", " ")}`,
        timer: 2000,
        showConfirmButton: false,
      });
    } catch (error) {
      console.error("Failed to update status:", error);
      await Swal.fire({
        icon: "error",
        title: "Error",
        text: "Failed to update ticket status",
      });
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const handleStatusSelect = (status: TicketStatus) => {
    setSelectedStatus(status);

    if (status === "in_progress") {
      // Show deadline modal for in_progress status
      setShowDeadlineModal(true);
    } else {
      // For other statuses, proceed directly
      handleStatusChange(status);
    }
  };

  const handleDeadlineSubmit = () => {
    if (!selectedStatus || !deadline) {
      Swal.fire({
        icon: "error",
        title: "Error",
        text: "Please select a deadline",
      });
      return;
    }

    setShowDeadlineModal(false);
    handleStatusChange(selectedStatus, deadline);
    setDeadline("");
    setSelectedStatus(null);
  };

  const getStatusBadge = (status: TicketStatus) => {
    const styles = {
      pending: "bg-warning/10 text-warning border border-warning/20",
      read: "bg-blue-100 text-blue-700 border border-blue-200",
      in_progress: "bg-info/10 text-info border border-info/20",
      resolved: "bg-success/10 text-success border border-success/20",
      closed: "bg-neutral-100 text-neutral-700 border border-neutral-200",
      cancelled: "bg-error/10 text-error border border-error/20",
    };

    const labels = {
      pending: "Open",
      read: "Read",
      in_progress: "In Progress",
      resolved: "Resolved",
      closed: "Closed",
      cancelled: "Cancelled",
    };

    return (
      <span
        className={`inline-flex items-center rounded-md px-3 py-1 text-[11px] font-semibold tracking-wide ${styles[status]}`}
      >
        {labels[status]}
      </span>
    );
  };

  const getPriorityBadge = (priority: string) => {
    const styles = {
      low: "bg-success/10 text-success border border-success/20",
      medium: "bg-info/10 text-info border border-info/20",
      high: "bg-warning/10 text-warning border border-warning/20",
      urgent: "bg-error/10 text-error border border-error/20",
    };

    return (
      <span
        className={`inline-flex items-center rounded-md px-3 py-1 text-[11px] font-semibold tracking-wide ${styles[priority as keyof typeof styles]}`}
      >
        {priority.toUpperCase()}
      </span>
    );
  };

  const getToneClasses = (tone: TimelineItem["tone"]) => {
    const tones = {
      primary: "bg-primary/10 text-primary",
      info: "bg-info/10 text-info",
      success: "bg-success/10 text-success",
      warning: "bg-warning/10 text-warning",
      neutral: "bg-neutral-100 text-neutral-600",
    };

    return tones[tone];
  };

  // TODO: Conversation feature disabled - helper functions
  // const isMessageFromCurrentUser = (msg: TicketMessage) => msg.user_id === profile?.id;

  // Convert UTC time to Indian Standard Time (IST = UTC+5:30)
  const convertToIST = (utcDate: Date): Date => {
    if (!utcDate || isNaN(utcDate.getTime())) {
      console.warn("Invalid date passed to convertToIST:", utcDate);
      return new Date(); // Return current date as fallback
    }
    const istOffset = 5.5 * 60 * 60 * 1000; // 5.5 hours in milliseconds
    return new Date(utcDate.getTime() + istOffset);
  };

  // Parse UTC string and convert to IST with better error handling
  const parseAndConvertToIST = (utcString: string): Date | null => {
    if (!utcString || utcString.trim() === "") {
      return null;
    }

    try {
      // Try to parse the date as-is first
      let date = new Date(utcString);

      // If date is invalid and string doesn't end with Z, try appending 'Z' for UTC
      if (isNaN(date.getTime()) && !utcString.endsWith("Z")) {
        const normalizedString = utcString + "Z";
        date = new Date(normalizedString);
      }

      // If still invalid, return null
      if (isNaN(date.getTime())) {
        console.warn("Invalid date string:", utcString);
        return null;
      }

      return convertToIST(date);
    } catch (error) {
      console.error("Error parsing date:", error);
      return null;
    }
  };

  const formatDateTime = (value?: string) => {
    if (!value) return "-";
    const istDate = parseAndConvertToIST(value);
    if (!istDate) return "Invalid date";
    return format(istDate, "M/d/yyyy, h:mm:ss a");
  };

  const formatRelative = (value?: string) => {
    if (!value) return null;
    const istDate = parseAndConvertToIST(value);
    if (!istDate) return null;
    return formatDistanceToNow(istDate, { addSuffix: true });
  };

  // TODO: Conversation feature disabled - date label helper for grouping messages
  // const getDateLabel = (date: Date) => {
  //   const today = new Date();
  //   const yesterday = new Date(today);
  //   yesterday.setDate(yesterday.getDate() - 1);

  //   const isToday = date.toDateString() === today.toDateString();
  //   const isYesterday = date.toDateString() === yesterday.toDateString();

  //   if (isToday) return 'Today';
  //   if (isYesterday) return 'Yesterday';
  //   return format(date, 'MM/dd/yyyy');
  // };

  const _statusAction = useMemo(() => {
    if (!ticket) return null;

    switch (ticket.status) {
      case "pending":
        return {
          label: "Mark as In Progress",
          icon: "fas fa-play",
          nextStatus: "in_progress" as TicketStatus,
          className: "bg-primary text-white hover:bg-primary-dark",
        };
      case "in_progress":
        return {
          label: "Mark as Resolved",
          icon: "fas fa-check",
          nextStatus: "resolved" as TicketStatus,
          className: "bg-success text-white hover:bg-success-dark",
        };
      case "resolved":
        return {
          label: "Close Ticket",
          icon: "fas fa-lock",
          nextStatus: "closed" as TicketStatus,
          className: "bg-neutral-700 text-white hover:bg-neutral-800",
        };
      default:
        return null;
    }
  }, [ticket]);

  // // statusAction variable unused - keep useMemo wrapper for existing implementation
  // const statusAction = useMemo(() => {
  //   if (!ticket) return null;

  //   switch (ticket.status) {
  //     case 'pending':
  //       return {
  //         label: 'Mark as In Progress',
  //         icon: 'fas fa-play',
  //         nextStatus: 'in_progress' as TicketStatus,
  //         className: 'bg-primary text-white hover:bg-primary-dark'
  //       };
  //     case 'in_progress':
  //       return {
  //         label: 'Mark as Resolved',
  //         icon: 'fas fa-check',
  //         nextStatus: 'resolved' as TicketStatus,
  //         className: 'bg-success text-white hover:bg-success-dark'
  //       };
  //     case 'resolved':
  //       return {
  //         label: 'Close Ticket',
  //         icon: 'fas fa-lock',
  //         nextStatus: 'closed' as TicketStatus,
  //         className: 'bg-neutral-700 text-white hover:bg-neutral-800'
  //       };
  //     default:
  //       return null;
  //   }
  // }, [ticket]);

  const timelineItems = useMemo<TimelineItem[]>(() => {
    if (!ticket) return [];

    const items: TimelineItem[] = [
      {
        id: `created-${ticket.id}`,
        title: "Ticket Created",
        description: `${ticket.creator?.name || "Unknown user"} created this ticket.`,
        date: ticket.created_at,
        icon: "fas fa-plus-circle",
        tone: "primary",
      },
      {
        id: `updated-${ticket.id}`,
        title: "Last Updated",
        description: "Ticket details were updated.",
        date: ticket.updated_at,
        icon: "fas fa-rotate",
        tone: "info",
      },
    ];

    if (ticket.resolved_at) {
      items.push({
        id: `resolved-${ticket.id}`,
        title: "Ticket Resolved",
        description: "The ticket was marked as resolved.",
        date: ticket.resolved_at,
        icon: "fas fa-check-circle",
        tone: "success",
      });
    }

    if (ticket.closed_at) {
      items.push({
        id: `closed-${ticket.id}`,
        title: "Ticket Closed",
        description: "The ticket was closed.",
        date: ticket.closed_at,
        icon: "fas fa-lock",
        tone: "neutral",
      });
    }

    ticket.messages.forEach((msg) => {
      items.push({
        id: `message-${msg.id}`,
        title: "Message Added",
        description: `${msg.user?.name || "Unknown user"} replied in the conversation.`,
        date: msg.created_at,
        icon: "fas fa-comment-dots",
        tone: "warning",
      });
    });

    return items.sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
  }, [ticket]);

  // TODO: Conversation feature disabled - grouped messages for displaying in timeline
  // const groupedMessages = useMemo(() => {
  //   if (!ticket) return [];

  //   const groups: Array<{ dateLabel: string; messages: TicketMessage[] }> = [];
  //   let currentDateLabel: string | null = null;
  //   let currentGroup: TicketMessage[] = [];

  //   ticket.messages.forEach((msg) => {
  //     const msgDate = new Date(msg.created_at);
  //     const dateLabel = getDateLabel(msgDate);

  //     if (dateLabel !== currentDateLabel) {
  //       if (currentGroup.length > 0) {
  //         groups.push({ dateLabel: currentDateLabel!, messages: currentGroup });
  //       }
  //       currentDateLabel = dateLabel;
  //       currentGroup = [msg];
  //     } else {
  //       currentGroup.push(msg);
  //     }
  //   });

  //   if (currentGroup.length > 0 && currentDateLabel) {
  //     groups.push({ dateLabel: currentDateLabel, messages: currentGroup });
  //   }

  //   return groups;
  // }, [ticket]);

  if (isLoading) {
    return (
      <div className="mx-auto flex w-full max-w-7xl items-center justify-center px-4 py-20 sm:px-6 lg:px-8">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary">
            <i className="fas fa-spinner fa-spin text-2xl"></i>
          </div>
          <p className="text-lg font-medium text-neutral-700">
            Loading ticket details...
          </p>
          <p className="mt-1 text-sm text-neutral-500">
            Fetching the latest support activity.
          </p>
        </div>
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="mx-auto flex w-full max-w-7xl items-center justify-center px-4 py-20 sm:px-6 lg:px-8">
        <div className="text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-error/10 text-error">
            <i className="fas fa-exclamation-circle text-2xl"></i>
          </div>
          <p className="text-lg font-medium text-neutral-700">
            Ticket not found
          </p>
        </div>
      </div>
    );
  }

  // TODO: Conversation feature disabled
  // const tabs: Array<{ key: DetailTab; label: string; icon: string }> = [
  //   { key: 'information', label: 'Information', icon: 'fas fa-file-lines' },
  //   { key: 'conversation', label: `Conversation (${ticket.messages.length})`, icon: 'far fa-comment' },
  //   { key: 'timeline', label: 'Timeline', icon: 'fas fa-clock-rotate-left' }
  // ];

  const tabs: Array<{ key: DetailTab; label: string; icon: string }> = [
    { key: "information", label: "Information", icon: "fas fa-file-lines" },
    // { key: 'conversation', label: `Conversation (${ticket.messages.length})`, icon: 'far fa-comment' }, // DISABLED
    { key: "timeline", label: "Timeline", icon: "fas fa-clock-rotate-left" },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 flex items-start justify-between gap-4">
        <div className="flex items-start">
          <button
            onClick={() => navigate("/support-tickets")}
            className="mr-4 mt-1 rounded-lg p-2 text-neutral-600 transition-colors duration-200 hover:bg-neutral-100 hover:text-neutral-800"
            type="button"
          >
            <i className="fas fa-arrow-left text-xl"></i>
          </button>
          <div>
            <div className="mb-2 flex items-center">
              <div className="mr-4 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-white shadow-lg">
                <i className="fas fa-ticket-alt text-xl"></i>
              </div>
              <h1 className="text-4xl font-bold text-neutral-800">
                Ticket Details
              </h1>
            </div>
            <p className="text-lg text-neutral-600">
              View and manage support ticket information
            </p>
          </div>
        </div>
      </div>

      <div className="mb-6 rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0 flex-1">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              {getStatusBadge(ticket.status)}
              {getPriorityBadge(ticket.priority)}
              <span className="inline-flex items-center rounded-md bg-primary/10 px-3 py-1 text-[11px] font-semibold tracking-wide text-primary">
                {ticket.ticket_number}
              </span>
            </div>
            <h2 className="mb-2 text-3xl font-bold text-neutral-900">
              {ticket.subject}
            </h2>
            <p className="mb-5 max-w-4xl text-sm leading-6 text-neutral-600">
              {ticket.description ||
                "No description has been provided for this ticket yet."}
            </p>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-neutral-500">
              <div className="flex items-center gap-2">
                <i className="fas fa-user text-neutral-400"></i>
                <span>Requested by {ticket.creator?.name || "Unknown"}</span>
              </div>
              <div className="flex items-center gap-2">
                <i className="fas fa-user-check text-neutral-400"></i>
                <span>Assigned to {ticket.assignee?.name || "Unknown"}</span>
              </div>
              <div className="flex items-center gap-2">
                <i className="far fa-clock text-neutral-400"></i>
                <span>{formatRelative(ticket.created_at)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 xl:justify-end">
            {canChangeTicketStatus && (
              <div className="relative">
                <select
                  value={ticket.status}
                  onChange={(e) =>
                    handleStatusSelect(e.target.value as TicketStatus)
                  }
                  disabled={isUpdatingStatus}
                  className="appearance-none rounded-lg border border-gray-300 bg-white px-4 py-2.5 pr-10 text-sm font-medium text-neutral-800 shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option value="pending">Pending</option>
                  <option value="read">Read</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
                <i className="fas fa-chevron-down pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs text-neutral-500"></i>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="mb-6 border-b border-gray-200">
        <div className="flex flex-wrap items-center gap-6">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`relative flex items-center gap-2 border-b-2 px-1 py-3 text-sm font-medium transition-colors ${
                activeTab === tab.key
                  ? "border-primary text-primary"
                  : "border-transparent text-neutral-500 hover:text-neutral-700"
              }`}
            >
              <i className={tab.icon}></i>
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === "information" && (
        <div className="space-y-6">
          <div className="rounded-xl border border-primary/15 bg-primary/5 p-5">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <i className="fas fa-user text-lg"></i>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-neutral-900">
                  Requester Information
                </h3>
                <p className="text-sm text-neutral-500">Requested by</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="flex items-center gap-3 text-sm text-neutral-700">
                <i className="far fa-user text-neutral-400"></i>
                <span>{ticket.creator?.name || "Unknown"}</span>
              </div>
              <div className="flex items-center gap-3 text-sm text-neutral-700">
                <i className="fas fa-briefcase text-neutral-400"></i>
                <span>{ticket.creator?.role || "No role available"}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.7fr_1fr]">
            <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="mb-5 flex items-center gap-3">
                <i className="fas fa-file-lines text-primary"></i>
                <h3 className="text-lg font-semibold text-neutral-900">
                  Ticket Details
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                    Created
                  </p>
                  <p className="mt-2 text-sm font-semibold text-neutral-900">
                    {formatDateTime(ticket.created_at)}
                  </p>
                  <p className="mt-1 text-xs text-neutral-500">
                    {formatRelative(ticket.created_at)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                    Last Updated
                  </p>
                  <p className="mt-2 text-sm font-semibold text-neutral-900">
                    {formatDateTime(ticket.updated_at)}
                  </p>
                  <p className="mt-1 text-xs text-neutral-500">
                    {formatRelative(ticket.updated_at)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                    Assigned To
                  </p>
                  <p className="mt-2 text-sm font-semibold text-neutral-900">
                    {ticket.assignee?.name || "Unknown"}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                    Status / Priority
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {getStatusBadge(ticket.status)}
                    {getPriorityBadge(ticket.priority)}
                  </div>
                </div>
                {ticket.deadline && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                      Deadline
                    </p>
                    <p className="mt-2 text-sm font-semibold text-neutral-900">
                      {formatDateTime(ticket.deadline)}
                    </p>
                    <p className="mt-1 text-xs text-neutral-500">
                      {formatRelative(ticket.deadline)}
                    </p>
                  </div>
                )}
                {ticket.resolved_at && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                      Resolved
                    </p>
                    <p className="mt-2 text-sm font-semibold text-neutral-900">
                      {formatDateTime(ticket.resolved_at)}
                    </p>
                  </div>
                )}
                {ticket.closed_at && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                      Closed
                    </p>
                    <p className="mt-2 text-sm font-semibold text-neutral-900">
                      {formatDateTime(ticket.closed_at)}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="mb-5 flex items-center gap-3">
                <i className="fas fa-circle-info text-primary"></i>
                <h3 className="text-lg font-semibold text-neutral-900">
                  Ticket Details
                </h3>
              </div>

              <div className="space-y-5">
                <div>
                  <p className="text-sm font-medium text-neutral-500">
                    Priority
                  </p>
                  <div className="mt-2">
                    {getPriorityBadge(ticket.priority)}
                  </div>
                </div>

                <div>
                  <p className="text-sm font-medium text-neutral-500">
                    Created By
                  </p>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-sm font-semibold text-white">
                      {ticket.creator?.name?.charAt(0).toUpperCase() || "U"}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-neutral-900">
                        {ticket.creator?.name || "Unknown"}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {ticket.creator?.role || "No role available"}
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="text-sm font-medium text-neutral-500">
                    Assigned To
                  </p>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-neutral-700 text-sm font-semibold text-white">
                      {ticket.assignee?.name?.charAt(0).toUpperCase() || "U"}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-neutral-900">
                        {ticket.assignee?.name || "Unknown"}
                      </p>
                      <p className="text-xs text-neutral-500">
                        {ticket.assignee?.role || "No role available"}
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <p className="text-sm font-medium text-neutral-500">
                    Created
                  </p>
                  <p className="mt-2 text-sm font-semibold text-neutral-900">
                    {formatDateTime(ticket.created_at)}
                  </p>
                  <p className="mt-1 text-xs text-neutral-500">
                    {formatRelative(ticket.created_at)}
                  </p>
                </div>

                <div>
                  <p className="text-sm font-medium text-neutral-500">
                    Last Updated
                  </p>
                  <p className="mt-2 text-sm font-semibold text-neutral-900">
                    {formatDateTime(ticket.updated_at)}
                  </p>
                  <p className="mt-1 text-xs text-neutral-500">
                    {formatRelative(ticket.updated_at)}
                  </p>
                </div>

                {ticket.deadline && (
                  <div>
                    <p className="text-sm font-medium text-neutral-500">
                      Deadline
                    </p>
                    <p className="mt-2 text-sm font-semibold text-neutral-900">
                      {formatDateTime(ticket.deadline)}
                    </p>
                    <p className="mt-1 text-xs text-neutral-500">
                      {formatRelative(ticket.deadline)}
                    </p>
                  </div>
                )}

                {ticket.resolved_at && (
                  <div>
                    <p className="text-sm font-medium text-neutral-500">
                      Resolved
                    </p>
                    <p className="mt-2 text-sm font-semibold text-neutral-900">
                      {formatDateTime(ticket.resolved_at)}
                    </p>
                    <p className="mt-1 text-xs text-neutral-500">
                      {formatRelative(ticket.resolved_at)}
                    </p>
                  </div>
                )}

                {ticket.closed_at && (
                  <div>
                    <p className="text-sm font-medium text-neutral-500">
                      Closed
                    </p>
                    <p className="mt-2 text-sm font-semibold text-neutral-900">
                      {formatDateTime(ticket.closed_at)}
                    </p>
                    <p className="mt-1 text-xs text-neutral-500">
                      {formatRelative(ticket.closed_at)}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Attachments Section */}
          {(ticket.image_urls && ticket.image_urls.length > 0) ||
          ticket.video_url ? (
            <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
              <div className="mb-5 flex items-center gap-3">
                <i className="fas fa-paperclip text-primary"></i>
                <h3 className="text-lg font-semibold text-neutral-900">
                  Attachments
                </h3>
              </div>

              {/* Screenshots */}
              {ticket.image_urls && ticket.image_urls.length > 0 && (
                <div className="mb-6">
                  <h4 className="mb-3 text-sm font-medium text-neutral-700">
                    Screenshots
                  </h4>
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                    {ticket.image_urls.map((url, index) => (
                      <div
                        key={index}
                        className="group relative overflow-hidden rounded-lg border border-gray-200"
                      >
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block"
                        >
                          <img
                            src={url}
                            alt={`Screenshot ${index + 1}`}
                            className="h-32 w-full object-cover transition-transform duration-200 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover:bg-black/20">
                            <i className="fas fa-expand text-white opacity-0 transition-opacity group-hover:opacity-100"></i>
                          </div>
                        </a>
                        <div className="p-2">
                          <p className="truncate text-xs text-neutral-600">
                            Screenshot {index + 1}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Loom Video */}
              {ticket.video_url && (
                <div>
                  <h4 className="mb-3 text-sm font-medium text-neutral-700">
                    Loom Video
                  </h4>
                  <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-purple-100 text-purple-600">
                        <i className="fas fa-video text-lg"></i>
                      </div>
                      <div className="flex-1">
                        <a
                          href={ticket.video_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm font-medium text-purple-600 hover:text-purple-800"
                        >
                          {ticket.video_url}
                        </a>
                        <p className="mt-1 text-xs text-neutral-500">
                          Click to view the Loom video
                        </p>
                      </div>
                      <a
                        href={ticket.video_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg bg-purple-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-purple-700"
                      >
                        <i className="fas fa-external-link-alt mr-1"></i>
                        Open
                      </a>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {canChangeTicketStatus && (
            <div className="flex justify-end">
              <div className="relative">
                <select
                  value={ticket.status}
                  onChange={(e) =>
                    handleStatusSelect(e.target.value as TicketStatus)
                  }
                  disabled={isUpdatingStatus}
                  className="appearance-none rounded-lg border border-gray-300 bg-white px-4 py-2.5 pr-10 text-sm font-medium text-neutral-800 shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <option value="pending">Pending</option>
                  <option value="read">Read</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
                <i className="fas fa-chevron-down pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs text-neutral-500"></i>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TODO: Conversation feature disabled - keeping code commented for potential future use
      {activeTab === 'conversation' && (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-200 px-6 py-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold text-neutral-900">Conversation</h3>
                <p className="text-sm text-neutral-500">Reply and track all ticket communication here.</p>
              </div>
              <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                {ticket.messages.length} message{ticket.messages.length === 1 ? '' : 's'}
              </span>
            </div>
          </div>

          <div className="max-h-[560px] min-h-[420px] space-y-5 overflow-y-auto bg-neutral-50/70 p-6">
            {ticket.messages.length === 0 ? (
              <div className="flex h-full min-h-[320px] items-center justify-center">
                <div className="text-center">
                  <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <i className="fas fa-comments text-xl"></i>
                  </div>
                  <p className="text-base font-medium text-neutral-700">No messages yet</p>
                  <p className="mt-1 text-sm text-neutral-500">Start the conversation with the assigned team.</p>
                </div>
              </div>
            ) : (
              <>
                {groupedMessages.map((group) => (
                  <div key={group.dateLabel} className="space-y-5">
                    <div className="flex justify-center">
                      <span className="inline-flex items-center rounded-full bg-neutral-100 px-4 py-1 text-xs font-semibold text-neutral-700">
                        {group.dateLabel}
                      </span>
                    </div>
                    {group.messages.map((msg, indexWithinGroup) => {
                      const isOwn = isMessageFromCurrentUser(msg);
                      const showMeta = indexWithinGroup === 0 || group.messages[indexWithinGroup - 1].user_id !== msg.user_id;

                      return (
                        <div key={msg.id} className={`flex ${isOwn ? 'justify-end' : 'justify-start'}`}>
                          <div className={`flex max-w-[80%] gap-3 ${isOwn ? 'flex-row-reverse' : 'flex-row'}`}>
                            {showMeta ? (
                              <div className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-semibold text-white ${isOwn ? 'bg-primary' : 'bg-neutral-700'}`}>
                                {msg.user?.name?.charAt(0).toUpperCase() || 'U'}
                              </div>
                            ) : (
                              <div className="w-10"></div>
                            )}

                            <div className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}>
                              {showMeta && (
                                <div className="mb-1 flex items-center gap-2">
                                  <span className="text-sm font-semibold text-neutral-800">
                                    {isOwn ? 'You' : msg.user?.name || 'Unknown'}
                                  </span>
                                  <span className="text-xs text-neutral-500">
                                    {format(new Date(msg.created_at), 'MMM d, h:mm a')}
                                  </span>
                                </div>
                              )}
                              <div
                                className={`rounded-2xl px-4 py-3 text-sm leading-6 shadow-sm ${isOwn ? 'bg-primary text-white' : 'border border-gray-200 bg-white text-neutral-800'
                                  }`}
                              >
                                <p className="whitespace-pre-wrap break-words">{msg.message}</p>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </>
            )}
          </div>

          <div className="border-t border-gray-200 bg-white p-4">
            <form onSubmit={handleSendMessage} className="flex flex-col gap-3 sm:flex-row">
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Type your message..."
                rows={3}
                disabled={isSendingMessage || ticket.status === 'closed'}
                className="min-h-[110px] flex-1 resize-none rounded-lg border border-gray-300 bg-white px-4 py-3 text-sm text-neutral-800 shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:bg-neutral-100"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
              />
              <button
                type="submit"
                disabled={!message.trim() || isSendingMessage || ticket.status === 'closed'}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSendingMessage ? (
                  <i className="fas fa-spinner fa-spin"></i>
                ) : (
                  <i className="fas fa-paper-plane"></i>
                )}
                Send
              </button>
            </form>
            {ticket.status === 'closed' && (
              <p className="mt-3 text-sm text-neutral-500">
                <i className="fas fa-info-circle mr-1"></i>
                This ticket is closed. Reopen it to continue the conversation.
              </p>
            )}
          </div>
        </div>
      )}
      */}

      {activeTab === "timeline" && (
        <div className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="border-b border-gray-200 px-6 py-4">
            <h3 className="text-lg font-semibold text-neutral-900">
              Ticket Timeline
            </h3>
            <p className="text-sm text-neutral-500">
              A chronological view of important activity on this ticket.
            </p>
          </div>

          <div className="px-6 py-5">
            <div className="space-y-6">
              {timelineItems.map((item, index) => (
                <div key={item.id} className="relative flex gap-4">
                  {index !== timelineItems.length - 1 && (
                    <div className="absolute left-[19px] top-11 h-[calc(100%-12px)] w-px bg-gray-200"></div>
                  )}
                  <div
                    className={`relative z-10 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full ${getToneClasses(item.tone)}`}
                  >
                    <i className={item.icon}></i>
                  </div>
                  <div className="min-w-0 flex-1 rounded-lg border border-gray-200 bg-white p-4">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                      <h4 className="text-sm font-semibold text-neutral-900">
                        {item.title}
                      </h4>
                      <span className="text-xs text-neutral-500">
                        {formatDateTime(item.date)}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-neutral-600">
                      {item.description}
                    </p>
                    <p className="mt-2 text-xs text-neutral-500">
                      {formatRelative(item.date)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Deadline Modal */}
      {showDeadlineModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/50 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-gray-200 bg-white p-6 shadow-2xl">
            <h3 className="mb-4 text-lg font-semibold text-neutral-900">
              Set Deadline
            </h3>
            <p className="mb-4 text-sm text-neutral-600">
              Please select a deadline for resolving this ticket.
            </p>

            <input
              type="datetime-local"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-neutral-800 shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
              min={new Date().toISOString().slice(0, 16)}
            />

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowDeadlineModal(false);
                  setDeadline("");
                  setSelectedStatus(null);
                }}
                className="rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-neutral-700 transition-colors hover:bg-neutral-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeadlineSubmit}
                className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-dark"
              >
                Set Deadline
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
