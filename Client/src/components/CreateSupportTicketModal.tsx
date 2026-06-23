import { useState, useEffect, useMemo } from 'react';
import { SupportTicketService } from '../services/supportTicketService';
import type { CreateTicketData, TicketPriority, EligibleRecipient } from '../types/supportTicket';
import Swal from 'sweetalert2';

interface CreateSupportTicketModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTicketCreated: () => void;
}

export default function CreateSupportTicketModal({
  isOpen,
  onClose,
  onTicketCreated
}: CreateSupportTicketModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [eligibleRecipients, setEligibleRecipients] = useState<EligibleRecipient[]>([]);
  const [isLoadingRecipients, setIsLoadingRecipients] = useState(false);
  const [recipientSearch, setRecipientSearch] = useState('');
  const [isRecipientListOpen, setIsRecipientListOpen] = useState(false);

  const [formData, setFormData] = useState<CreateTicketData>({
    subject: '',
    description: '',
    priority: 'medium',
    assigned_to: '',
    tags: []
  });

  const [errors, setErrors] = useState({
    subject: '',
    assigned_to: ''
  });

  const formatRecipientLabel = (recipient: EligibleRecipient) =>
    `${recipient.name} - ${recipient.role}${recipient.designation ? ` (${recipient.designation})` : ''}`;

  const selectedRecipient = useMemo(
    () => eligibleRecipients.find((recipient) => recipient.id === formData.assigned_to) ?? null,
    [eligibleRecipients, formData.assigned_to]
  );

  const filteredRecipients = useMemo(() => {
    const query = recipientSearch.trim().toLowerCase();
    if (!query) return eligibleRecipients;

    return eligibleRecipients.filter((recipient) =>
      [
        recipient.name,
        recipient.role,
        recipient.designation ?? ''
      ]
        .join(' ')
        .toLowerCase()
        .includes(query)
    );
  }, [eligibleRecipients, recipientSearch]);

  // Load eligible recipients when modal opens
  useEffect(() => {
    if (isOpen) {
      loadEligibleRecipients();
    }
  }, [isOpen]);

  const loadEligibleRecipients = async () => {
    setIsLoadingRecipients(true);
    try {
      const recipients = await SupportTicketService.getEligibleRecipients();
      setEligibleRecipients(recipients);
    } catch (error) {
      console.error('Failed to load recipients:', error);
      Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'Failed to load eligible recipients'
      });
    } finally {
      setIsLoadingRecipients(false);
    }
  };

  // Reset form when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      setFormData({
        subject: '',
        description: '',
        priority: 'medium',
        assigned_to: '',
        tags: []
      });
      setRecipientSearch('');
      setIsRecipientListOpen(false);
      setErrors({ subject: '', assigned_to: '' });
    }
  }, [isOpen]);

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleEscape);
      document.body.style.overflow = 'hidden';
    }

    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, onClose]);

  const handleInputChange = (field: keyof CreateTicketData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    // Clear error when user starts typing
    if (errors[field as keyof typeof errors]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const handleRecipientSearchChange = (value: string) => {
    setRecipientSearch(value);
    setIsRecipientListOpen(true);
    if (formData.assigned_to) {
      setFormData(prev => ({ ...prev, assigned_to: '' }));
    }
    if (errors.assigned_to) {
      setErrors(prev => ({ ...prev, assigned_to: '' }));
    }
  };

  const handleRecipientSelect = (recipient: EligibleRecipient) => {
    handleInputChange('assigned_to', recipient.id);
    setRecipientSearch(formatRecipientLabel(recipient));
    setIsRecipientListOpen(false);
  };

  const validateForm = (): boolean => {
    const newErrors = { subject: '', assigned_to: '' };
    let isValid = true;

    if (!formData.subject.trim()) {
      newErrors.subject = 'Subject is required';
      isValid = false;
    }

    if (!formData.assigned_to) {
      newErrors.assigned_to = 'Please select a recipient';
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setIsSubmitting(true);

    try {
      await SupportTicketService.createTicket(formData);

      Swal.fire({
        icon: 'success',
        title: 'Success',
        text: 'Support ticket created successfully',
        timer: 2000,
        showConfirmButton: false
      });

      onTicketCreated();
      onClose();
    } catch (error) {
      console.error('Error creating ticket:', error);
      Swal.fire({
        icon: 'error',
        title: 'Error',
        text: error instanceof Error ? error.message : 'Failed to create ticket'
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto" aria-labelledby="modal-title" role="dialog" aria-modal="true">
      <div className="flex items-center justify-center min-h-screen px-4 py-4">
        {/* Background overlay */}
        <div
          className="fixed inset-0 bg-neutral-900/50 backdrop-blur-sm transition-opacity"
          onClick={onClose}
          aria-hidden="true"
        />

        {/* Modal panel - must be relative to appear above overlay */}
        <div className="relative w-full max-w-2xl overflow-hidden rounded-xl border border-gray-200 bg-white text-left shadow-2xl transition-all">
          {/* Header */}
          <div className="border-b border-gray-200 bg-white px-6 py-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                  <i className="fas fa-ticket-alt text-primary text-lg"></i>
                </div>
                <div>
                  <h3 id="modal-title" className="text-xl font-semibold text-neutral-900">Create Support Ticket</h3>
                  <p className="text-sm text-neutral-600">Raise a new support request in the standard CRM workflow.</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="text-neutral-500 transition-colors hover:text-neutral-800"
                disabled={isSubmitting}
                type="button"
              >
                <i className="fas fa-times text-xl"></i>
              </button>
            </div>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} className="bg-white px-6 py-6">
            <div className="space-y-5">
              {/* Assigned To */}
              <div>
                <label htmlFor="assigned_to" className="mb-2 block text-sm font-medium text-neutral-700">
                  Assign To <span className="text-error">*</span>
                </label>
                <div className="relative">
                  <input
                    id="assigned_to"
                    type="text"
                    value={recipientSearch || (selectedRecipient ? formatRecipientLabel(selectedRecipient) : '')}
                    onChange={(e) => handleRecipientSearchChange(e.target.value)}
                    onFocus={() => setIsRecipientListOpen(true)}
                    placeholder={isLoadingRecipients ? 'Loading recipients...' : 'Type a name to search'}
                    className={`w-full rounded-lg border bg-white px-4 py-2.5 pr-10 text-sm text-neutral-800 shadow-sm outline-none transition placeholder:text-neutral-400 focus:border-primary focus:ring-2 focus:ring-primary/20 ${
                      errors.assigned_to ? 'border-error' : 'border-gray-300'
                    }`}
                    disabled={isLoadingRecipients || isSubmitting}
                    autoComplete="off"
                    role="combobox"
                    aria-expanded={isRecipientListOpen}
                    aria-controls="assigned_to_options"
                  />
                  <button
                    type="button"
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-neutral-500 hover:text-neutral-700 disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={() => setIsRecipientListOpen(prev => !prev)}
                    disabled={isLoadingRecipients || isSubmitting}
                    aria-label="Toggle recipient suggestions"
                  >
                    <i className={`fas fa-chevron-${isRecipientListOpen ? 'up' : 'down'} text-xs`}></i>
                  </button>

                  {isRecipientListOpen && !isLoadingRecipients && (
                    <div
                      id="assigned_to_options"
                      className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 text-sm shadow-xl"
                      role="listbox"
                    >
                      {filteredRecipients.length > 0 ? (
                        filteredRecipients.map((recipient) => {
                          const label = formatRecipientLabel(recipient);
                          const isSelected = recipient.id === formData.assigned_to;

                          return (
                            <button
                              key={recipient.id}
                              type="button"
                              onClick={() => handleRecipientSelect(recipient)}
                              className={`flex w-full items-start px-4 py-2.5 text-left transition-colors ${
                                isSelected
                                  ? 'bg-primary text-white'
                                  : 'bg-white text-neutral-800 hover:bg-primary/10 hover:text-neutral-900'
                              }`}
                              role="option"
                              aria-selected={isSelected}
                            >
                              <span className="truncate">{label}</span>
                            </button>
                          );
                        })
                      ) : (
                        <div className="px-4 py-3 text-sm text-neutral-500">
                          No matching recipients
                        </div>
                      )}
                    </div>
                  )}
                </div>
                {errors.assigned_to && (
                  <p className="mt-1 text-sm text-error">{errors.assigned_to}</p>
                )}
                <p className="mt-1 text-xs text-neutral-500">
                  You can only create tickets for your parent, grandparent, children, or descendants
                </p>
              </div>

              {/* Subject */}
              <div>
                <label htmlFor="subject" className="mb-2 block text-sm font-medium text-neutral-700">
                  Subject <span className="text-error">*</span>
                </label>
                <input
                  id="subject"
                  type="text"
                  value={formData.subject}
                  onChange={(e) => handleInputChange('subject', e.target.value)}
                  placeholder="Brief description of the issue"
                  className={`w-full rounded-lg border bg-white px-4 py-2.5 text-sm text-neutral-800 shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 ${
                    errors.subject ? 'border-error' : 'border-gray-300'
                  }`}
                  disabled={isSubmitting}
                  maxLength={255}
                />
                {errors.subject && (
                  <p className="mt-1 text-sm text-error">{errors.subject}</p>
                )}
              </div>

              {/* Priority */}
              <div>
                <label className="mb-2 block text-sm font-medium text-neutral-700">
                  Priority
                </label>
                <div className="grid grid-cols-4 gap-3">
                  {(['low', 'medium', 'high', 'urgent'] as TicketPriority[]).map((priority) => (
                    <button
                      key={priority}
                      type="button"
                      onClick={() => handleInputChange('priority', priority)}
                      className={`rounded-lg border-2 px-4 py-2.5 text-sm font-medium transition-all ${
                        formData.priority === priority
                          ? priority === 'low'
                            ? 'border-success bg-success/10 text-success'
                            : priority === 'medium'
                            ? 'border-info bg-info/10 text-info'
                            : priority === 'high'
                            ? 'border-warning bg-warning/10 text-warning'
                            : 'border-error bg-error/10 text-error'
                          : 'border-gray-300 bg-white text-neutral-700 hover:border-primary/40 hover:text-primary'
                      }`}
                      disabled={isSubmitting}
                    >
                      {priority.charAt(0).toUpperCase() + priority.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Description */}
              <div>
                <label htmlFor="description" className="mb-2 block text-sm font-medium text-neutral-700">
                  Description
                </label>
                <textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => handleInputChange('description', e.target.value)}
                  placeholder="Detailed description of the issue..."
                  rows={6}
                  className="w-full resize-none rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm text-neutral-800 shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                  disabled={isSubmitting}
                />
                <p className="mt-1 text-xs text-neutral-500">
                  Provide as much detail as possible to help resolve your issue quickly
                </p>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 mt-6 pt-6 border-t border-gray-200">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="rounded-lg border border-gray-300 px-6 py-2.5 font-medium text-neutral-700 transition-colors hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || isLoadingRecipients}
                className="flex items-center gap-2 rounded-lg bg-primary px-6 py-2.5 font-medium text-white transition-colors hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <i className="fas fa-spinner fa-spin"></i>
                    Creating...
                  </>
                ) : (
                  <>
                    <i className="fas fa-paper-plane"></i>
                    Create Ticket
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
