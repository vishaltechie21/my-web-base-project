import { useState } from 'react';
import { createPortal } from 'react-dom';
import Swal from 'sweetalert2';

interface CreateTemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function CreateTemplateModal({ isOpen, onClose }: CreateTemplateModalProps) {
  const [formData, setFormData] = useState({
    templateName: '',
    language: 'en_US',
    category: 'UTILITY',
    header: '',
    body: '',
    bodyExampleParams: '',
    footer: ''
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Show error popup (as per UI requirement - no actual functionality)
    await Swal.fire({
      title: 'Error',
      text: 'Failed to create template. Please check your WhatsApp Business configuration.',
      icon: 'error',
      confirmButtonText: 'OK',
      confirmButtonColor: '#2d65bc',
      buttonsStyling: true
    });
  };

  const handleCancel = () => {
    setFormData({
      templateName: '',
      language: 'en_US',
      category: 'UTILITY',
      header: '',
      body: '',
      bodyExampleParams: '',
      footer: ''
    });
    onClose();
  };

  if (!isOpen) return null;

  const modalContent = (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Background overlay */}
      <div
        className="fixed inset-0 bg-black/30 backdrop-blur-sm transition-all duration-300"
        onClick={handleCancel}
      />

      {/* Modal container */}
      <div className="flex min-h-full items-center justify-center p-4">
        <div 
          className="relative bg-white rounded-lg shadow-2xl w-full max-w-4xl mx-4 border border-neutral-200 max-h-[90vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-neutral-200 sticky top-0 bg-white z-10">
            <div>
              <h2 className="text-2xl font-semibold text-neutral-800">Create WhatsApp Template</h2>
              <p className="text-neutral-600 text-sm mt-1">Submit a template to Meta for approval.</p>
            </div>
            <button
              onClick={handleCancel}
              className="text-neutral-400 hover:text-neutral-600 transition-colors duration-200 p-1 hover:bg-neutral-100 rounded cursor-pointer"
            >
              <i className="fas fa-times text-xl"></i>
            </button>
          </div>

          {/* Content */}
          <form onSubmit={handleSubmit}>
            <div className="p-6 space-y-6">
              {/* Two Column Layout */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Template Name */}
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Template Name <span className="text-error">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.templateName}
                    onChange={(e) => setFormData({ ...formData, templateName: e.target.value })}
                    placeholder="e.g. shipping_update"
                    className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                    required
                  />
                  <p className="text-xs text-neutral-500 mt-1">Lowercase with underscores only.</p>
                </div>

                {/* Language */}
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Language <span className="text-error">*</span>
                  </label>
                  <select
                    value={formData.language}
                    onChange={(e) => setFormData({ ...formData, language: e.target.value })}
                    className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                    required
                  >
                    <option value="en_US">English (US)</option>
                    <option value="en_GB">English (UK)</option>
                    <option value="hi_IN">Hindi</option>
                    <option value="es_ES">Spanish</option>
                    <option value="fr_FR">French</option>
                  </select>
                </div>

                {/* Category */}
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-2">
                    Category <span className="text-error">*</span>
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                    required
                  >
                    <option value="UTILITY">Utility</option>
                    <option value="MARKETING">Marketing</option>
                    <option value="AUTHENTICATION">Authentication</option>
                  </select>
                </div>
              </div>

              {/* Header (optional) */}
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Header <span className="text-neutral-500 text-xs">(optional)</span>
                </label>
                <input
                  type="text"
                  value={formData.header}
                  onChange={(e) => setFormData({ ...formData, header: e.target.value })}
                  placeholder="e.g. Order update"
                  className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                />
              </div>

              {/* Body (required) */}
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Body <span className="text-error">*</span>
                </label>
                <textarea
                  value={formData.body}
                  onChange={(e) => setFormData({ ...formData, body: e.target.value })}
                  placeholder="Hello {{1}}, your order {{2}} is shipped."
                  rows={4}
                  className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary resize-none"
                  required
                />
              </div>

              {/* Body Example Params */}
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Body Example Params (comma separated)
                </label>
                <input
                  type="text"
                  value={formData.bodyExampleParams}
                  onChange={(e) => setFormData({ ...formData, bodyExampleParams: e.target.value })}
                  placeholder="John, 12345"
                  className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                />
              </div>

              {/* Footer (optional) */}
              <div>
                <label className="block text-sm font-medium text-neutral-700 mb-2">
                  Footer <span className="text-neutral-500 text-xs">(optional)</span>
                </label>
                <input
                  type="text"
                  value={formData.footer}
                  onChange={(e) => setFormData({ ...formData, footer: e.target.value })}
                  placeholder="Thank you!"
                  className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
                />
              </div>

              {/* Info Message */}
              <div className="bg-info-light border border-info/20 rounded-lg p-4">
                <p className="text-sm text-neutral-700">
                  Meta will review the template. Status will update once approved or rejected.
                </p>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="px-6 py-4 bg-neutral-50 border-t border-neutral-200 flex gap-3 justify-end">
              <button
                type="button"
                onClick={handleCancel}
                className="px-6 py-2 text-sm font-medium text-neutral-700 bg-white border border-neutral-300 rounded-lg hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-500 focus:ring-offset-2 transition-colors duration-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-6 py-2 text-sm font-medium text-white bg-primary rounded-lg hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 transition-colors duration-200 flex items-center"
              >
                <i className="fas fa-paper-plane mr-2"></i>
                Submit for Approval
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}

export default function WhatsAppTemplates() {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Mock data - no functionality, just UI
  const templateStats = {
    total: 0,
    approved: 0,
    pending: 0,
    rejected: 0
  };

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Page Title */}
      <div className="mb-8">
        <div className="flex items-center mb-6">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fab fa-whatsapp text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">WhatsApp Templates</h1>
              <p className="text-neutral-600 text-lg">
                View all your approved templates from Meta.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex justify-end gap-1 mb-8">
        <button 
          onClick={() => setShowCreateModal(true)}
          className="bg-success text-white px-6 py-3 rounded-lg hover:bg-success-dark transition-colors duration-200 font-medium flex items-center"
        >
          <i className="fas fa-plus mr-2"></i>
          Create Template
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4 mb-8">
        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-neutral-600 text-sm mb-1">Total Templates</p>
              <p className="text-3xl font-bold text-neutral-800">{templateStats.total}</p>
            </div>
            <div className="w-12 h-12 bg-primary/10 rounded-lg flex items-center justify-center">
              <i className="fas fa-file-alt text-primary text-xl"></i>
            </div>
          </div>
        </div>

        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-neutral-600 text-sm mb-1">Approved</p>
              <p className="text-3xl font-bold text-neutral-800">{templateStats.approved}</p>
            </div>
            <div className="w-12 h-12 bg-success/10 rounded-lg flex items-center justify-center">
              <i className="fas fa-check-circle text-success text-xl"></i>
            </div>
          </div>
        </div>

        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-neutral-600 text-sm mb-1">Pending</p>
              <p className="text-3xl font-bold text-neutral-800">{templateStats.pending}</p>
            </div>
            <div className="w-12 h-12 bg-warning/10 rounded-lg flex items-center justify-center">
              <i className="fas fa-clock text-warning text-xl"></i>
            </div>
          </div>
        </div>

        <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-neutral-600 text-sm mb-1">Rejected</p>
              <p className="text-3xl font-bold text-neutral-800">{templateStats.rejected}</p>
            </div>
            <div className="w-12 h-12 bg-error/10 rounded-lg flex items-center justify-center">
              <i className="fas fa-times-circle text-error text-xl"></i>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-4 mb-6">
        <div className="flex-1">
          <label className="block text-sm font-medium text-neutral-700 mb-2">Status</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
          >
            <option value="all">All</option>
            <option value="approved">Approved</option>
            <option value="pending">Pending</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
        <div className="flex-1">
          <label className="block text-sm font-medium text-neutral-700 mb-2">Category</label>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="w-full px-4 py-2 border border-neutral-300 rounded-lg focus:ring-2 focus:ring-primary focus:border-primary"
          >
            <option value="all">All</option>
            <option value="marketing">Marketing</option>
            <option value="utility">Utility</option>
            <option value="authentication">Authentication</option>
          </select>
        </div>
      </div>

      {/* Templates Info */}
      <div className="mb-6">
        <p className="text-neutral-600">Showing {templateStats.total} of {templateStats.total} templates</p>
      </div>

      {/* Error Message */}
      <div className="bg-error-light border border-error/20 rounded-lg p-6">
        <div className="flex items-start">
          <div className="w-12 h-12 bg-error/10 rounded-lg flex items-center justify-center mr-4 flex-shrink-0">
            <i className="fas fa-exclamation-triangle text-error text-xl"></i>
          </div>
          <div className="flex-1">
            <h3 className="text-lg font-semibold text-error mb-2">Failed to Load Templates</h3>
            <p className="text-neutral-700 mb-4">
              WhatsApp Business API not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_BUSINESS_ACCOUNT_ID environment variables.
            </p>
            <button className="bg-error text-white px-6 py-2 rounded-lg hover:bg-error-dark transition-colors duration-200 font-medium">
              Try Again
            </button>
          </div>
        </div>
      </div>

      {/* Create Template Modal */}
      <CreateTemplateModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
      />
    </div>
  );
}

