import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import { whatsappService } from '../../services/whatsappService';
import type { WhatsAppTemplate, WhatsAppWorkflow as DBWorkflow } from '../../services/whatsappService';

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

  /*
  const handleToggleActive = async (workflow: DBWorkflow) => {
    try {
      const updatedWorkflow = await whatsappService.updateWorkflow(workflow.id, {
        is_active: !workflow.is_active
      });
      
      if (updatedWorkflow) {
        setWorkflows(workflows.map(w => 
          w.id === workflow.id ? updatedWorkflow : w
        ));
      }
    } catch (error) {
      console.error('Failed to update workflow status:', error);
      Swal.fire({
        icon: 'error',
        title: 'Error',
        text: 'Failed to update workflow status.',
      });
    }
  };
  */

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
      <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center mb-2">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fab fa-whatsapp text-white text-xl"></i>
            </div>
            <h1 className="text-4xl font-bold text-neutral-800">WhatsApp Workflows</h1>
          </div>
          <p className="text-neutral-600 text-lg">Automate your WhatsApp conversations and lead management.</p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-2 bg-green-500 hover:bg-green-600 text-white px-6 py-3 rounded-xl font-medium transition-all shadow-lg hover:shadow-green-500/30 active:scale-95"
        >
          <i className="fas fa-plus"></i>
          <span>Create Workflow</span>
        </button>
      </div>

      {/* Content */}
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
              <div key={workflow.id} className="bg-white p-6 rounded-xl shadow-sm border border-neutral-200 flex items-center justify-between hover:border-green-500/50 transition-all">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center text-green-600">
                    <i className="fas fa-bolt"></i>
                  </div>
                  <div>
                    <h3 className="font-bold text-neutral-800">{workflow.name}</h3>
                    <div className="flex items-center gap-2 text-sm text-neutral-500 mt-1">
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

      {/* Create Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setIsModalOpen(false)} />
          <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 animate-in fade-in zoom-in duration-200 max-h-[90vh] overflow-y-auto">
            <h2 className="text-2xl font-bold text-neutral-800 mb-6">Create New Workflow</h2>
            <form onSubmit={handleCreateWorkflow}>
              {/* Name */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-neutral-700 mb-2">Workflow Name</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Welcome Message"
                  className="w-full px-4 py-3 rounded-xl border border-neutral-200 focus:ring-2 focus:ring-green-500/20 focus:border-green-500 outline-none transition-all"
                  autoFocus
                  required
                />
              </div>

              {/* Trigger */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-neutral-700 mb-2">Trigger</label>
                <select
                  value={formData.trigger}
                  onChange={(e) => setFormData({ ...formData, trigger: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl border border-neutral-200 focus:ring-2 focus:ring-green-500/20 focus:border-green-500 outline-none transition-all bg-white"
                >
                  <option value="direct_message">On Direct Message</option>
                  <option value="new_lead">On New Lead</option>
                  <option value="scheduler">Scheduler</option>
                </select>
              </div>

              {/* Action */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-neutral-700 mb-2">Action</label>
                <select
                  value={formData.action}
                  onChange={(e) => setFormData({ ...formData, action: e.target.value })}
                  className="w-full px-4 py-3 rounded-xl border border-neutral-200 focus:ring-2 focus:ring-green-500/20 focus:border-green-500 outline-none transition-all bg-white"
                >
                  <option value="send_template">Send Template Message</option>
                  <option value="assign_agent">Assign to Agent</option>
                  <option value="add_tag">Add Tag</option>
                </select>
              </div>

              {/* Template Selection (Conditional) */}
              {formData.action === 'send_template' && (
                <div className="mb-6 animate-in slide-in-from-top-2">
                  <label className="block text-sm font-medium text-neutral-700 mb-2">Select Template</label>
                  {loadingTemplates ? (
                    <div className="text-sm text-neutral-500 flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-green-500 border-t-transparent rounded-full animate-spin"></div>
                      Loading templates...
                    </div>
                  ) : (
                    <select
                      value={formData.templateId}
                      onChange={(e) => setFormData({ ...formData, templateId: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-neutral-200 focus:ring-2 focus:ring-green-500/20 focus:border-green-500 outline-none transition-all bg-white"
                      required={formData.action === 'send_template'}
                    >
                      <option value="">Select a template...</option>
                      {templates.map(template => (
                        <option key={template.id} value={template.id}>
                          {template.name} ({template.language})
                        </option>
                      ))}
                    </select>
                  )}
                  <p className="text-xs text-neutral-500 mt-2">
                    Select a pre-approved WhatsApp template to send.
                  </p>
                </div>
              )}

              <div className="flex gap-3 justify-end pt-4 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl text-neutral-600 font-medium hover:bg-neutral-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!formData.name.trim() || (formData.action === 'send_template' && !formData.templateId)}
                  className="px-5 py-2.5 rounded-xl bg-green-500 text-white font-medium hover:bg-green-600 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-green-500/20"
                >
                  Create Workflow
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
