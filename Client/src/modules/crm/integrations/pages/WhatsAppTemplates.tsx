import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import Swal from 'sweetalert2';
import { whatsappService } from '@crm/integrations/api/whatsappService';
import type { WhatsAppTemplate } from '@crm/integrations/api/whatsappService';
import { StatCard } from '@shared/components/StatCards';
import { Button, FormField, Input, Modal, Select, Textarea, PageHeader } from '@shared/components/ui';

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
    <Modal
      isOpen
      onClose={handleCancel}
      title="Create WhatsApp Template"
      subtitle="Submit a template to Meta for approval."
      size="xl"
    >
      <form onSubmit={handleSubmit}>
        <div className="p-3 space-y-3">

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">

            <FormField label="Template Name" required hint="Lowercase with underscores only.">
              <Input
                value={formData.templateName}
                onChange={(e) => setFormData({ ...formData, templateName: e.target.value })}
                placeholder="e.g. shipping_update"
                required
              />
            </FormField>


            <FormField label="Language" required>
              <Select
                value={formData.language}
                onChange={(e) => setFormData({ ...formData, language: e.target.value })}
                required
              >
                <option value="en_US">English (US)</option>
                <option value="en_GB">English (UK)</option>
                <option value="hi_IN">Hindi</option>
                <option value="es_ES">Spanish</option>
                <option value="fr_FR">French</option>
              </Select>
            </FormField>


            <FormField label="Category" required>
              <Select
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                required
              >
                <option value="UTILITY">Utility</option>
                <option value="MARKETING">Marketing</option>
                <option value="AUTHENTICATION">Authentication</option>
              </Select>
            </FormField>
          </div>


          <FormField
            label={<>Header <span className="text-neutral-500 text-xs">(optional)</span></>}
          >
            <Input
              value={formData.header}
              onChange={(e) => setFormData({ ...formData, header: e.target.value })}
              placeholder="e.g. Order update"
            />
          </FormField>


          <FormField label="Body" required>
            <Textarea
              value={formData.body}
              onChange={(e) => setFormData({ ...formData, body: e.target.value })}
              placeholder="Hello {{1}}, your order {{2}} is shipped."
              rows={4}
              required
              className="resize-none"
            />
          </FormField>


          <FormField label="Body Example Params (comma separated)">
            <Input
              value={formData.bodyExampleParams}
              onChange={(e) => setFormData({ ...formData, bodyExampleParams: e.target.value })}
              placeholder="John, 12345"
            />
          </FormField>


          <FormField
            label={<>Footer <span className="text-neutral-500 text-xs">(optional)</span></>}
          >
            <Input
              value={formData.footer}
              onChange={(e) => setFormData({ ...formData, footer: e.target.value })}
              placeholder="Thank you!"
            />
          </FormField>


          <div className="bg-info-light border border-info/20 rounded-lg p-3">
            <p className="text-sm text-neutral-700">
              Meta will review the template. Status will update once approved or rejected.
            </p>
          </div>
        </div>


        <div className="px-3 py-2 bg-neutral-50 border-t border-neutral-200 flex gap-3 justify-end">
          <Button variant="secondary" size="sm" onClick={handleCancel}>
            Cancel
          </Button>
          <Button size="sm" icon="fas fa-paper-plane" type="submit">
            Submit for Approval
          </Button>
        </div>
      </form>
    </Modal>
  );

  return createPortal(modalContent, document.body);
}

export default function WhatsAppTemplates() {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [loading, setLoading] = useState(true);

  // Drag and drop states for metrics cards
  const [cardOrder, setCardOrder] = useState<string[]>(['total', 'approved', 'pending', 'rejected'])
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null)
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null)

  // Load card order from localStorage
  useEffect(() => {
    const savedOrder = localStorage.getItem(`whatsapp_templates_metrics_order`)
    if (savedOrder) {
      try {
        const parsed = JSON.parse(savedOrder)
        const defaultOrder = ['total', 'approved', 'pending', 'rejected']
        if (Array.isArray(parsed) && parsed.length === defaultOrder.length) {
          const hasSameKeys = parsed.every(key => defaultOrder.includes(key))
          if (hasSameKeys) {
            setCardOrder(parsed)
            return
          }
        }
      } catch (e) {
        console.error('Error loading whatsapp templates metrics card order:', e)
      }
    }
    setCardOrder(['total', 'approved', 'pending', 'rejected'])
  }, [])

  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', index.toString())
  }

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null || draggedIndex === index) return
    if (dragOverIndex !== index) {
      setDragOverIndex(index)
    }
  }

  const handleDrop = (e: React.DragEvent, index: number) => {
    e.preventDefault()
    if (draggedIndex === null) return

    const newOrder = [...cardOrder]
    const draggedKey = newOrder[draggedIndex]
    
    newOrder.splice(draggedIndex, 1)
    newOrder.splice(index, 0, draggedKey)

    setCardOrder(newOrder)
    localStorage.setItem(`whatsapp_templates_metrics_order`, JSON.stringify(newOrder))

    setDraggedIndex(null)
    setDragOverIndex(null)
  }

  const handleDragEnd = () => {
    setDraggedIndex(null)
    setDragOverIndex(null)
  }
  const [error, setError] = useState<string | null>(null);
  const [, setConfigStatus] = useState<{ configured: boolean, businessApiConfigured: boolean } | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const statusRes = await whatsappService.getStatus();
      setConfigStatus(statusRes.data);

      if (statusRes.data.businessApiConfigured) {
        const templatesRes = await whatsappService.getTemplates();
        if (templatesRes.success) {
          setTemplates(templatesRes.data.data || []);
        } else {
          setError(templatesRes.error || 'Failed to fetch templates');
        }
      } else {
        setError('WhatsApp Business API not configured. Please set WHATSAPP_ACCESS_TOKEN and WHATSAPP_BUSINESS_ACCOUNT_ID environment variables.');
      }
    } catch (err: unknown) {
      console.error('Error fetching WhatsApp data:', err);
      const message = err instanceof Error ? err.message : 'Failed to connect to the server';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filteredTemplates = templates.filter(template => {
    const statusMatch = statusFilter === 'all' || template.status.toLowerCase() === statusFilter.toLowerCase();
    const categoryMatch = categoryFilter === 'all' || template.category.toLowerCase() === categoryFilter.toLowerCase();
    return statusMatch && categoryMatch;
  });

  const templateStats = {
    total: templates.length,
    approved: templates.filter(t => t.status === 'APPROVED').length,
    pending: templates.filter(t => t.status === 'PENDING').length,
    rejected: templates.filter(t => t.status === 'REJECTED').length
  };

  return (
    <div className="mx-auto w-full max-w-7xl">

      <PageHeader
        title="WhatsApp Templates"
        subtitle="View all your approved templates from Meta."
        icon="fab fa-whatsapp"
      />


      <div className="flex justify-end gap-1 mb-8">
        <button
          onClick={() => setShowCreateModal(true)}
          className="bg-success text-white px-6 py-3 rounded-lg hover:bg-success-dark transition-colors duration-200 font-medium flex items-center"
        >
          <i className="fas fa-plus mr-2"></i>
          Create Template
        </button>
      </div>


      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4 mb-8">
        {cardOrder.map((key, index) => {
          switch (key) {
            case 'total':
              return (
                <StatCard
                  key={key}
                  title="Total Templates"
                  value={templateStats.total}
                  icon="fas fa-file-alt"
                  variant="primary"
                  onClick={() => setStatusFilter(prev => prev === 'all' ? '' : 'all')}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'approved':
              return (
                <StatCard
                  key={key}
                  title="Approved"
                  value={templateStats.approved}
                  icon="fas fa-check-circle"
                  variant="success"
                  onClick={() => setStatusFilter(prev => prev === 'approved' ? 'all' : 'approved')}
                  isActive={statusFilter === 'approved'}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'pending':
              return (
                <StatCard
                  key={key}
                  title="Pending"
                  value={templateStats.pending}
                  icon="fas fa-clock"
                  variant="warning"
                  onClick={() => setStatusFilter(prev => prev === 'pending' ? 'all' : 'pending')}
                  isActive={statusFilter === 'pending'}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            case 'rejected':
              return (
                <StatCard
                  key={key}
                  title="Rejected"
                  value={templateStats.rejected}
                  icon="fas fa-times-circle"
                  variant="error"
                  onClick={() => setStatusFilter(prev => prev === 'rejected' ? 'all' : 'rejected')}
                  isActive={statusFilter === 'rejected'}
                  draggable={true}
                  onDragStart={(e) => handleDragStart(e, index)}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnd={handleDragEnd}
                  onDrop={(e) => handleDrop(e, index)}
                  isDragging={draggedIndex === index}
                  isDragOver={dragOverIndex === index}
                />
              )
            default:
              return null
          }
        })}
      </div>


      <div className="flex gap-4 mb-6">
        <FormField label="Status" className="flex-1">
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="all">All</option>
            <option value="approved">Approved</option>
            <option value="pending">Pending</option>
            <option value="rejected">Rejected</option>
          </Select>
        </FormField>
        <FormField label="Category" className="flex-1">
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
            <option value="all">All</option>
            <option value="marketing">Marketing</option>
            <option value="utility">Utility</option>
            <option value="authentication">Authentication</option>
          </Select>
        </FormField>
      </div>


      <div className="mb-6 flex justify-between items-center">
        <p className="text-neutral-600">Showing {filteredTemplates.length} of {templates.length} templates</p>
        <button
          onClick={fetchData}
          className="text-primary hover:text-primary-dark font-medium flex items-center"
        >
          <i className={`fas fa-sync-alt mr-2 ${loading ? 'fa-spin' : ''}`}></i>
          Refresh
        </button>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white rounded-lg border border-neutral-200">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mb-4"></div>
          <p className="text-neutral-600 font-medium">Loading templates from Meta...</p>
        </div>
      ) : error ? (
        <div className="bg-error-light border border-error/20 rounded-lg p-6">
          <div className="flex items-start">
            <div className="w-12 h-12 bg-error/10 rounded-lg flex items-center justify-center mr-4 flex-shrink-0">
              <i className="fas fa-exclamation-triangle text-error text-xl"></i>
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-error mb-2">Configuration Issue</h3>
              <p className="text-neutral-700 mb-4">{error}</p>
              <button
                onClick={fetchData}
                className="bg-error text-white px-6 py-2 rounded-lg hover:bg-error-dark transition-colors duration-200 font-medium"
              >
                Try Again
              </button>
            </div>
          </div>
        </div>
      ) : filteredTemplates.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 bg-white rounded-lg border border-neutral-200 text-center px-4">
          <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mb-4 text-neutral-400">
            <i className="fas fa-file-invoice text-3xl"></i>
          </div>
          <h3 className="text-xl font-semibold text-neutral-800 mb-2">No Templates Found</h3>
          <p className="text-neutral-600 max-w-md">
            We couldn't find any WhatsApp templates. {templates.length > 0 ? 'Try changing your filters.' : 'Create your first template to get started.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTemplates.map((template) => (
            <div key={template.id} className="bg-white rounded-xl shadow-sm border border-neutral-200 overflow-hidden hover:shadow-md transition-shadow duration-200">
              <div className="p-5 border-b border-neutral-100 flex justify-between items-start">
                <div>
                  <h3 className="font-bold text-neutral-800 text-lg truncate mb-1" title={template.name}>
                    {template.name.replace(/_/g, ' ')}
                  </h3>
                  <div className="flex gap-2">
                    <span className="px-2 py-0.5 bg-neutral-100 text-neutral-600 rounded text-xs font-medium uppercase">
                      {template.category}
                    </span>
                    <span className="px-2 py-0.5 bg-neutral-100 text-neutral-600 rounded text-xs font-medium uppercase">
                      {template.language}
                    </span>
                  </div>
                </div>
                <span className={`px-2 py-1 rounded text-xs font-bold uppercase ${template.status === 'APPROVED' ? 'bg-success/10 text-success' :
                  template.status === 'PENDING' ? 'bg-warning/10 text-warning' :
                    'bg-error/10 text-error'
                  }`}>
                  {template.status}
                </span>
              </div>
              <div className="p-5 bg-neutral-50 h-32 overflow-y-auto">
                {template.components.find(c => c.type === 'BODY')?.text ? (
                  <p className="text-sm text-neutral-600 line-clamp-4">
                    {template.components.find(c => c.type === 'BODY')?.text}
                  </p>
                ) : (
                  <p className="text-sm text-neutral-400 italic">No body content</p>
                )}
              </div>
              <div className="px-5 py-3 border-t border-neutral-100 bg-white flex justify-between items-center">
                <span className="text-xs text-neutral-400">ID: {template.id}</span>
                <button className="text-primary text-sm font-semibold hover:underline">
                  View Full
                </button>
              </div>
            </div>
          ))}
        </div>
      )}


      <CreateTemplateModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
      />
    </div>
  );
}

