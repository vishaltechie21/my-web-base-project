import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import { whatsappService } from '@crm/integrations/api/whatsappService';
import type { WhatsAppTemplate, WhatsAppWorkflow as DBWorkflow } from '@crm/integrations/api/whatsappService';
import { Button, FormField, Input, Select, PageHeader, Modal } from '@shared/components/ui';

export default function WhatsAppWorkflow() {
  const navigate = useNavigate();
  const [workflows, setWorkflows] = useState<DBWorkflow[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  const [loadingTemplates, setLoadingTemplates] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    trigger: 'direct_message',
    action: 'send_template',
    templateId: ''
  });

  useEffect(() => {
    fetchTemplates();
    fetchWorkflows();
  }, []);

  const fetchWorkflows = async () => {
    // setLoadingWorkflows(true);
    try {
      const data = await whatsappService.getWorkflows();
      if (data) {
        setWorkflows(data);
      }
    } catch (error) {
      console.error('Failed to fetch workflows:', error);
    } finally {
      // setLoadingWorkflows(false);
    }
  };

  const fetchTemplates = async () => {
    setLoadingTemplates(true);
    try {
      // Try to fetch real templates
      const response = await whatsappService.getTemplates();
      setTemplates(response.data?.data || []);
    } catch (error) {
      console.error('Failed to fetch templates:', error);
      // Fallback/Mock templates if API fails
      setTemplates([
        { id: '1', name: 'welcome_message', category: 'MARKETING', status: 'APPROVED', language: 'en_US', components: [] },
        { id: '2', name: 'order_confirmation', category: 'UTILITY', status: 'APPROVED', language: 'en_US', components: [] },
        { id: '3', name: 'appointment_reminder', category: 'UTILITY', status: 'APPROVED', language: 'en_US', components: [] },
      ]);
    } finally {
      setLoadingTemplates(false);
    }
  };

  const handleCreateWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;

    try {
      const newWorkflow = await whatsappService.createWorkflow({
        name: formData.name,
        trigger_type: formData.trigger,
        is_active: true,
        metadata: {
          action: formData.action,
          template_id: formData.templateId
        }
      });

      if (newWorkflow) {
        setWorkflows([newWorkflow, ...workflows]);

        // Reset form
        setFormData({
          name: '',
          trigger: 'direct_message',
          action: 'send_template',
          templateId: ''
        });
        setIsModalOpen(false);

        Swal.fire({
          icon: 'success',
          title: 'Workflow Created',
          text: 'Your new workflow has been created successfully.',
          timer: 1500,
          showConfirmButton: false
        });
      }
    } catch (error) {
      console.error('Failed to create workflow:', error);
      Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'Failed to create workflow. Please try again.',
      });
    }
  };

  
  const handleDeleteWorkflow = async (id: string) => {
    const result = await Swal.fire({
      title: 'Are you sure?',
      text: "You won't be able to revert this!",
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#d33',
      cancelButtonColor: '#3085d6',
      confirmButtonText: 'Yes, delete it!'
    });

    if (result.isConfirmed) {
      try {
        await whatsappService.deleteWorkflow(id);
        setWorkflows(workflows.filter(w => w.id !== id));
        Swal.fire(
          'Deleted!',
          'Your workflow has been deleted.',
          'success'
        );
      } catch (error) {
        console.error('Failed to delete workflow:', error);
        Swal.fire({
          icon: 'error',
          title: 'Error',
          text: 'Failed to delete workflow.',
        });
      }
    }
  };

  const getTemplateName = (templateId: string | null) => {
    if (!templateId) return null;
    const template = templates.find(t => t.id === templateId);
    return template ? template.name : templateId;
  };

  const getTriggerLabel = (trigger: string) => {
    const labels: Record<string, string> = {
      'direct_message': 'On Direct Message',
      'new_lead': 'On New Lead',
      'scheduler': 'Scheduler'
    };
    return labels[trigger] || trigger;
  };

  const getActionLabel = (action: string) => {
    const labels: Record<string, string> = {
      'send_template': 'Send Template Message',
      'assign_agent': 'Assign to Agent',
      'add_tag': 'Add Tag'
    };
    return labels[action] || action;
  };

  return (
    <div className="p-8 max-w-7xl mx-auto">
      {/* Header */}
      <PageHeader
        title="WhatsApp Workflows"
        subtitle="Automate your WhatsApp conversations and lead management."
        icon="fab fa-whatsapp"
        actions={
          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 bg-green-500 hover:bg-green-600 text-white px-6 py-3 rounded-xl font-medium transition-all shadow-lg hover:shadow-green-500/30 active:scale-95"
          >
            <i className="fas fa-plus"></i>
            <span>Create Workflow</span>
          </button>
        }
      />

      
      {workflows.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm border border-neutral-200 p-12 text-center">
          <div className="w-20 h-20 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-6">
            <i className="fas fa-project-diagram text-green-500 text-3xl"></i>
          </div>
          <h3 className="text-xl font-bold text-neutral-800 mb-2">No workflows yet</h3>
          <p className="text-neutral-500 max-w-md mx-auto mb-8">
            Create your first workflow to automate responses, tag leads, or assign conversations based on incoming messages.
          </p>
          <button
            onClick={() => setIsModalOpen(true)}
            className="text-green-600 font-semibold hover:text-green-700 hover:underline"
          >
            Create your first workflow
          </button>
        </div>
      ) : (
        <div className="grid gap-4">
          {workflows.map((workflow) => {
            const metadata = workflow.metadata as { action?: string; template_id?: string };
            const action = metadata?.action || '';
            const templateId = metadata?.template_id;

            return (
              <div key={workflow.id} className="bg-white p-6 rounded-xl shadow-sm border border-neutral-200 flex flex-wrap items-center justify-between gap-3 hover:border-green-500/50 transition-all">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center text-green-600">
                    <i className="fas fa-bolt"></i>
                  </div>
                  <div>
                    <h3 className="font-bold text-neutral-800">{workflow.name}</h3>
                    <div className="flex flex-wrap items-center gap-2 text-sm text-neutral-500 mt-1">
                      <span className="bg-neutral-100 px-2 py-0.5 rounded text-xs border border-neutral-200">
                        {getTriggerLabel(workflow.trigger_type)}
                      </span>
                      <i className="fas fa-arrow-right text-xs text-neutral-300"></i>
                      <span className="bg-blue-50 text-blue-600 px-2 py-0.5 rounded text-xs border border-blue-100">
                        {getActionLabel(action)}
                      </span>
                      {templateId && (
                        <span className="text-xs text-neutral-400">
                          ({getTemplateName(templateId)})
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-4 relative">
                  <span className={`px-3 py-1 rounded-full text-xs font-bold ${workflow.is_active ? 'bg-green-100 text-green-700' : 'bg-neutral-100 text-neutral-600'
                    }`}>
                    {workflow.is_active ? 'ACTIVE' : 'INACTIVE'}
                  </span>
                  <button
                    onClick={() => navigate(`/integrations/whatsapp/workflow/${workflow.id}`)}
                    className="p-2 hover:bg-neutral-100 rounded-lg text-neutral-400 hover:text-blue-600 transition-colors"
                    title="View/Edit Workflow"
                  >
                    <i className="fas fa-eye"></i>
                  </button>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteWorkflow(workflow.id);
                    }}
                    className="p-2 hover:bg-red-50 rounded-lg text-neutral-400 hover:text-red-600 transition-colors"
                    title="Delete Workflow"
                  >
                    <i className="fas fa-trash-alt"></i>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      
      {isModalOpen && (
        <Modal
          isOpen
          onClose={() => setIsModalOpen(false)}
          title="Create New Workflow"
          hideCloseButton
          size="md"
        >
          <form onSubmit={handleCreateWorkflow} className="space-y-3">
              
            <FormField label="Workflow Name">
              <Input
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g. Welcome Message"
                autoFocus
                required
              />
            </FormField>

              
            <FormField label="Trigger">
              <Select
                value={formData.trigger}
                onChange={(e) => setFormData({ ...formData, trigger: e.target.value })}
              >
                <option value="direct_message">On Direct Message</option>
                <option value="new_lead">On New Lead</option>
                <option value="scheduler">Scheduler</option>
              </Select>
            </FormField>

              
            <FormField label="Action">
              <Select
                value={formData.action}
                onChange={(e) => setFormData({ ...formData, action: e.target.value })}
              >
                <option value="send_template">Send Template Message</option>
                <option value="assign_agent">Assign to Agent</option>
                <option value="add_tag">Add Tag</option>
              </Select>
            </FormField>

              
            {formData.action === 'send_template' && (
              <FormField
                label="Select Template"
                hint="Select a pre-approved WhatsApp template to send."
              >
                {loadingTemplates ? (
                  <div className="text-sm text-neutral-500 flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-green-500 border-t-transparent rounded-full animate-spin"></div>
                    Loading templates...
                  </div>
                ) : (
                  <Select
                    value={formData.templateId}
                    onChange={(e) => setFormData({ ...formData, templateId: e.target.value })}
                    required={formData.action === 'send_template'}
                  >
                    <option value="">Select a template...</option>
                    {templates.map(template => (
                      <option key={template.id} value={template.id}>
                        {template.name} ({template.language})
                      </option>
                    ))}
                  </Select>
                )}
              </FormField>
            )}

            <div className="flex gap-3 justify-end pt-2 border-t border-neutral-100">
              <Button
                type="button"
                onClick={() => setIsModalOpen(false)}
                variant="secondary" size="sm"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={!formData.name.trim() || (formData.action === 'send_template' && !formData.templateId)}
                size="sm"
              >
                Create Workflow
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
