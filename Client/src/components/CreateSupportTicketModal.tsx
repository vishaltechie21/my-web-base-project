import { useState, useEffect } from 'react';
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
          <div className="bg-gradient-to-r from-primary to-primary-dark px-6 py-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/20">
                  <i className="fas fa-ticket-alt text-white text-lg"></i>
                </div>
                <div>
                  <h3 id="modal-title" className="text-xl font-semibold text-white">Create Support Ticket</h3>
                  <p className="text-sm text-white/80">Raise a new support request in the standard CRM workflow.</p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="text-white transition-colors hover:text-white/80"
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
                <select
                  id="assigned_to"
                  value={formData.assigned_to}
                  onChange={(e) => handleInputChange('assigned_to', e.target.value)}
                  className={`w-full rounded-lg border bg-white px-4 py-2.5 text-sm text-neutral-800 shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20 ${
                    errors.assigned_to ? 'border-error' : 'border-gray-300'
                  }`}
                  disabled={isLoadingRecipients || isSubmitting}
                >
                  <option value="">
                    {isLoadingRecipients ? 'Loading recipients...' : 'Select recipient'}
                  </option>
                  {eligibleRecipients.map((recipient) => (
                    <option key={recipient.id} value={recipient.id}>
                      {recipient.name} - {recipient.role}
                      {recipient.designation && ` (${recipient.designation})`}
                    </option>
                  ))}
                </select>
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
