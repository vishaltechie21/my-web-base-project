import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import { whatsappService, type WhatsAppTemplate, type WhatsAppWorkflow, type WhatsAppWorkflowStepInsert, type WhatsAppButton } from '../../services/whatsappService';
import type { Json } from '../../../supabase/types/database.types';

export default function WhatsAppWorkflowBuilder() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  // State for workflow configuration
  const [workflow, setWorkflow] = useState<WhatsAppWorkflow | null>(null);
  type EditorStep = Omit<WhatsAppWorkflowStepInsert, 'workflow_id' | 'id' | 'created_at' | 'updated_at'>;
  type ButtonActionMeta = { [key: string]: Json | undefined };
  type StepMetadata = { language?: string; image_header_url?: string; buttons?: ButtonActionMeta[] } & {
    [key: string]: Json | undefined
  };
  const [steps, setSteps] = useState<EditorStep[]>([]);
  const [templates, setTemplates] = useState<WhatsAppTemplate[]>([]);
  // const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchTemplates();
    if (id) {
      fetchWorkflowDetails(id);
    }
    // eslint-disable-next-line
  }, [id]);

  const getTemplateContent = (templateName: string) => {
    if (!templateName) return 'Select a template...';
    const template = templates.find(t => t.name === templateName);
    if (!template) return templateName;
    const comp = template.components?.find((c) => c.type === 'BODY');
    return comp && comp.type === 'BODY' ? comp.text : templateName;
  };

  const getTemplateButtons = (templateName: string) => {
    if (!templateName) return [];
    const template = templates.find(t => t.name === templateName);
    if (!template) return [];
    const comp = template.components?.find((c) => c.type === 'BUTTONS');
    return comp && comp.type === 'BUTTONS' ? comp.buttons : [];
  };

  const handleAddStep = () => {
    const newStep: EditorStep = {
      template_name: '',
      delay_minutes: 0,
      step_order: steps.length,
      metadata: {
        language: 'en',
        image_header_url: ''
      }
    };
    setSteps([...steps, newStep]);
  };

  const fetchWorkflowDetails = async (workflowId: string) => {
    try {
      const wf = await whatsappService.getWorkflowById(workflowId);
      if (wf) {
        setWorkflow(wf);
        // Load steps
        const loadedSteps = await whatsappService.getWorkflowSteps(workflowId);
        if (loadedSteps && loadedSteps.length > 0) {
          setSteps(loadedSteps);
        } else {
          // Initialize with one empty step
          handleAddStep();
        }
      }
    } catch (error) {
      console.error('Failed to load workflow:', error);
      Swal.fire('Error', 'Failed to load workflow details', 'error');
    }
  };

  const handleUpdateStep = (index: number, field: string, value: string) => {
    const newSteps = [...steps];
    const step = { ...newSteps[index] };

    if (field === 'template_name') step.template_name = value;
    else if (field === 'delay_minutes') step.delay_minutes = Number(value);
    else if (field === 'language' || field === 'image_header_url') {
      step.metadata = { ...(step.metadata as StepMetadata), [field]: value };
    }

    newSteps[index] = step;
    setSteps(newSteps);
  };

  const handleUpdateButtonAction = (stepIndex: number, buttonIndex: number, field: string, value: string) => {
    const newSteps = [...steps];
    const step = { ...newSteps[stepIndex] };
    const metadata = { ...(step.metadata as StepMetadata) };
    const buttons: ButtonActionMeta[] = [...(metadata.buttons ?? [])];

    // Ensure the button object exists at this index
    if (!buttons[buttonIndex]) {
      buttons[buttonIndex] = {};
    }

    buttons[buttonIndex] = { ...(buttons[buttonIndex] as ButtonActionMeta), [field]: value };

    step.metadata = { ...metadata, buttons };
    newSteps[stepIndex] = step;
    setSteps(newSteps);
  };

  const handleDeleteStep = (index: number) => {
    if (steps.length === 1) {
      Swal.fire('Cannot delete', 'Workflow must have at least one step', 'warning');
      return;
    }
    const newSteps = steps.filter((_, i) => i !== index);
    // Reorder steps
    const reorderedSteps = newSteps.map((s, i) => ({ ...s, step_order: i }));
    setSteps(reorderedSteps);
  };

  const fetchTemplates = async () => {
    try {
      const response = await whatsappService.getTemplates();
      // Ensure we extract the array correctly based on response structure
      const templateData = response.data?.data || response.data || [];
      setTemplates(Array.isArray(templateData) ? templateData : []);
      // setLoading(false);
    } catch (error) {
      console.error('Failed to fetch templates:', error);
      // Fallback mocks
      setTemplates([
        {
          id: '1', name: 'jan_health_ins_offer', category: 'MARKETING', status: 'APPROVED', language: 'en', components: [
            { type: 'BODY', text: 'Hello! Here is your health insurance offer.' },
            {
              type: 'BUTTONS', buttons: [
                { type: 'QUICK_REPLY', text: 'Interested' },
                { type: 'QUICK_REPLY', text: 'Not Interested' }
              ]
            }
          ]
        },
        {
          id: '2', name: 'welcome_message', category: 'UTILITY', status: 'APPROVED', language: 'en', components: [
            { type: 'BODY', text: 'Welcome to Maxpine CRM! How can we help you today?' },
            {
              type: 'BUTTONS', buttons: [
                { type: 'PHONE_NUMBER', text: 'Call Support', phone_number: '+1234567890' },
                { type: 'URL', text: 'Visit Website', url: 'https://maxpine.com' }
              ]
            }
          ]
        },
      ]);
      // setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!id || steps.length === 0) return;

    setSaving(true);
    try {
      await whatsappService.saveWorkflowSteps(id, steps);

      Swal.fire({
        icon: 'success',
        title: 'Saved',
        text: 'Workflow steps saved successfully',
        timer: 1500,
        showConfirmButton: false
      }).then(() => {
        navigate('/integrations/whatsapp/workflow');
      });
    } catch (error) {
      console.error('Failed to save workflow:', error);
      Swal.fire('Error', 'Failed to save workflow steps', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteWorkflow = async () => {
    if (!id) return;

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
        Swal.fire({
          icon: 'success',
          title: 'Deleted!',
          text: 'Your workflow has been deleted.',
          timer: 1500,
          showConfirmButton: false
        }).then(() => {
          navigate('/integrations/whatsapp/workflow');
        });
      } catch (error) {
        console.error('Failed to delete workflow:', error);
        Swal.fire('Error', 'Failed to delete workflow', 'error');
      }
    }
  };

  const getTriggerLabel = (trigger: string) => {
    const labels: Record<string, string> = {
      'direct_message': 'On Direct Message',
      'new_lead': 'When a New Lead joins the CRM',
      'scheduler': 'Scheduler Trigger'
    };
    return labels[trigger] || trigger;
  };

  return (
    <div className="h-full flex flex-col bg-neutral-50">
      {/* Page Header */}
      <div className="px-8 py-4 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/integrations/whatsapp/workflow')}
            className="w-10 h-10 flex items-center justify-center bg-white border border-neutral-200 rounded-xl text-neutral-500 hover:text-neutral-700 hover:border-neutral-300 transition-all shadow-sm"
          >
            <i className="fas fa-arrow-left"></i>
          </button>
          <div>
            <h1 className="text-xl font-bold text-neutral-800">Edit Workflow: {workflow?.name}</h1>
            <p className="text-sm text-neutral-500">Configure your automation flow</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleDeleteWorkflow}
            className="px-4 py-2 bg-white border border-red-200 text-red-600 rounded-xl font-medium hover:bg-red-50 transition-colors"
          >
            Delete
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-6 py-2 bg-green-600 text-white rounded-xl font-medium hover:bg-green-700 transition-all shadow-lg shadow-green-600/20 disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {saving ? 'Saving...' : 'Save Workflow'}
          </button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden border-t border-neutral-200">
        {/* Left Configuration Panel */}
        <div className="flex-1 overflow-y-auto p-8 bg-neutral-50/50">
          <div className="max-w-3xl mx-auto space-y-8">

            {/* Trigger Card */}
            <div className="group relative">
              <div className="absolute left-6 top-full h-8 w-0.5 bg-neutral-300 -z-10"></div>
              <div className="bg-white rounded-xl border border-neutral-200 p-6 shadow-sm hover:shadow-md transition-shadow cursor-default relative overflow-hidden">
                <div className="absolute top-0 left-0 bottom-0 w-1 bg-blue-500 rounded-l-xl"></div>
                <div className="flex items-start gap-5">
                  <div className="w-12 h-12 rounded-xl bg-blue-50 flex items-center justify-center flex-shrink-0 border border-blue-100">
                    <i className="fas fa-bolt text-blue-500 text-lg"></i>
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-xs font-bold text-blue-600 uppercase tracking-wider bg-blue-50 px-2 py-0.5 rounded">Trigger</span>
                    </div>
                    <h3 className="text-lg font-bold text-neutral-800">
                      {workflow ? getTriggerLabel(workflow.trigger_type) : 'Loading...'}
                    </h3>
                    <p className="text-neutral-500 text-sm mt-1">This workflow starts automatically when this trigger occurs.</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Steps List */}
            {steps.map((step, index) => {
              const metadata = (step.metadata as StepMetadata) || {};
              return (
                <div key={index} className="group relative">
                  {/* Connecting line from previous */}
                  <div className="absolute left-6 -top-8 h-8 w-0.5 bg-neutral-300 -z-10"></div>
                  {/* Connecting line to next */}
                  <div className="absolute left-6 top-full h-8 w-0.5 bg-neutral-300 -z-10"></div>

                  <div className="bg-white rounded-xl border border-neutral-200 shadow-sm hover:shadow-md transition-shadow overflow-hidden mb-8">
                    <div className="p-6 border-b border-neutral-100 flex items-center justify-between bg-white">
                      <div className="flex items-center gap-4">
                        <div className="w-8 h-8 rounded-full bg-green-600 text-white flex items-center justify-center font-bold text-sm shadow-sm">{index + 1}</div>
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-green-50 rounded-lg">
                            <i className="fab fa-whatsapp text-green-600 text-lg"></i>
                          </div>
                          <h3 className="font-bold text-neutral-800 text-lg">Send WhatsApp Message</h3>
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeleteStep(index)}
                        className="text-neutral-400 hover:text-red-500 transition-colors p-2 hover:bg-red-50 rounded-lg"
                        title="Delete Step"
                      >
                        <i className="fas fa-trash-alt"></i>
                      </button>
                    </div>

                    <div className="p-6 space-y-8">
                      {/* Tabs */}
                      <div className="flex p-1 bg-neutral-100 rounded-xl w-fit">
                        <button className="px-4 py-2 text-sm font-semibold text-neutral-800 bg-white rounded-lg shadow-sm transition-all">Template</button>
                        <button className="px-4 py-2 text-sm font-medium text-neutral-500 hover:text-neutral-700 transition-all cursor-not-allowed" disabled>Custom Message</button>
                      </div>

                      {/* Form Fields */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2">
                          <label className="text-xs font-bold text-neutral-500 uppercase tracking-wide">Select Template</label>
                          <div className="relative">
                            <select
                              value={step.template_name}
                              onChange={(e) => handleUpdateStep(index, 'template_name', e.target.value)}
                              className="w-full pl-4 pr-10 py-3 rounded-xl border border-neutral-200 text-sm focus:ring-2 focus:ring-green-500/20 focus:border-green-500 outline-none appearance-none bg-white transition-all"
                            >
                              <option value="">Select a template...</option>
                              {templates.map(t => (
                                <option key={t.id} value={t.name}>{t.name}</option>
                              ))}
                              <option value="jan_health_ins_offer">jan_health_ins_offer</option>
                            </select>
                            <i className="fas fa-chevron-down absolute right-4 top-3.5 text-neutral-400 pointer-events-none"></i>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-xs font-bold text-neutral-500 uppercase tracking-wide">Language Code</label>
                          <input
                            type="text"
                            value={metadata.language ?? 'en'}
                            onChange={(e) => handleUpdateStep(index, 'language', e.target.value)}
                            className="w-full px-4 py-3 rounded-xl border border-neutral-200 text-sm focus:ring-2 focus:ring-green-500/20 focus:border-green-500 outline-none transition-all"
                          />
                        </div>

                        <div className="space-y-2">
                          <label className="text-xs font-bold text-neutral-500 uppercase tracking-wide">Wait Time (Min)</label>
                          <div className="relative">
                            <i className="far fa-clock absolute left-4 top-3.5 text-neutral-400"></i>
                            <input
                              type="number"
                              value={step.delay_minutes || 0}
                              onChange={(e) => handleUpdateStep(index, 'delay_minutes', e.target.value)}
                              className="w-full pl-10 pr-4 py-3 rounded-xl border border-neutral-200 text-sm focus:ring-2 focus:ring-green-500/20 focus:border-green-500 outline-none transition-all"
                            />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <label className="text-xs font-bold text-neutral-500 uppercase tracking-wide">Image Header URL</label>
                          <input
                            type="text"
                            value={metadata.image_header_url ?? ''}
                            onChange={(e) => handleUpdateStep(index, 'image_header_url', e.target.value)}
                            className="w-full px-4 py-3 rounded-xl border border-neutral-200 text-sm focus:ring-2 focus:ring-green-500/20 focus:border-green-500 outline-none text-blue-600 transition-all"
                          />
                        </div>
                      </div>

                      {/* Button Configuration */}
                      {getTemplateButtons(step.template_name).length > 0 && (
                        <div className="pt-6 border-t border-neutral-100">
                          <label className="text-xs font-bold text-neutral-500 uppercase tracking-wide mb-4 block">Template Buttons & Actions</label>
                          <div className="space-y-3">
                            {getTemplateButtons(step.template_name).map((btn: WhatsAppButton, i: number) => (
                              <div key={i} className="flex items-center gap-4 bg-neutral-50 p-3 rounded-xl border border-neutral-200">
                                <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center text-blue-500 border border-neutral-100 shadow-sm flex-shrink-0">
                                  {btn.type === 'PHONE_NUMBER' && <i className="fas fa-phone-alt"></i>}
                                  {btn.type === 'URL' && <i className="fas fa-external-link-alt"></i>}
                                  {btn.type === 'QUICK_REPLY' && <i className="fas fa-reply"></i>}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="text-sm font-bold text-neutral-800 truncate">{btn.text}</div>
                                  <div className="text-[10px] text-neutral-500 uppercase tracking-wider font-medium">{btn.type.replace('_', ' ')}</div>
                                </div>
                                {btn.type !== 'URL' && (
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs text-neutral-400 font-medium">Action:</span>
                                    <select
                                      value={typeof (metadata.buttons?.[i] as { action?: Json | undefined })?.action === 'string'
                                        ? (metadata.buttons?.[i] as { action?: Json | undefined })?.action as string
                                        : 'Continue Workflow'}
                                      onChange={(e) => handleUpdateButtonAction(index, i, 'action', e.target.value)}
                                      className="text-xs border border-neutral-200 rounded-lg px-3 py-2 bg-white outline-none focus:border-green-500 focus:ring-2 focus:ring-green-500/10 font-medium text-neutral-700"
                                    >
                                      <option value="Continue Workflow">Continue Workflow</option>
                                      <option value="Start New Workflow">Start New Workflow</option>
                                      <option value="End Conversation">End Conversation</option>
                                    </select>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Add Step Button */}
            <div className="flex justify-center pb-8">
              <button
                onClick={handleAddStep}
                className="group flex flex-col items-center gap-2 text-neutral-400 hover:text-green-600 transition-colors"
              >
                <div className="w-10 h-10 rounded-full border-2 border-dashed border-neutral-300 group-hover:border-green-500 flex items-center justify-center transition-all bg-white">
                  <i className="fas fa-plus"></i>
                </div>
                <span className="text-xs font-bold uppercase tracking-wide">Add Step</span>
              </button>
            </div>

          </div>
        </div>

        {/* Right Preview Panel */}
        <div className="w-[420px] bg-white border-l border-neutral-200 flex flex-col shadow-xl z-10">


          <div className="flex-1 bg-neutral-100 p-6 flex items-center justify-center overflow-y-auto">
            {/* Phone Mockup */}
            <div className="w-[320px] h-[640px] bg-neutral-900 rounded-[3rem] p-3 shadow-2xl relative border-4 border-neutral-800">
              {/* Notch/Camera */}
              <div className="absolute top-0 left-1/2 transform -translate-x-1/2 w-32 h-6 bg-neutral-900 rounded-b-xl z-10"></div>

              {/* Screen Content */}
              <div className="w-full h-full bg-[#E5DDD5] rounded-[2.5rem] overflow-hidden flex flex-col relative">
                {/* Status Bar */}
                <div className="h-10 bg-[#005e54] w-full flex items-end px-4 pb-1 justify-between text-white text-[10px] opacity-90">
                  <span>9:41</span>
                  <div className="flex gap-1">
                    <i className="fas fa-signal"></i>
                    <i className="fas fa-wifi"></i>
                    <i className="fas fa-battery-full"></i>
                  </div>
                </div>

                {/* App Header */}
                <div className="h-14 bg-[#075E54] flex items-center px-3 gap-3 shadow-sm z-10">
                  <div className="w-8 h-8 rounded-full bg-neutral-200 flex items-center justify-center overflow-hidden">
                    <i className="fas fa-user text-neutral-400"></i>
                  </div>
                  <div className="flex-1">
                    <div className="text-white text-sm font-medium leading-tight">Maxpine CRM</div>
                    <div className="text-white/70 text-[10px]">online</div>
                  </div>
                </div>

                {/* Chat Area */}
                <div className="flex-1 p-3 overflow-y-auto" style={{ backgroundImage: 'url("https://user-images.githubusercontent.com/15075759/28719144-86dc0f70-73b1-11e7-911d-60d70fcded21.png")', backgroundRepeat: 'repeat' }}>

                  {/* Date Badge */}
                  <div className="flex justify-center mb-4">
                    <span className="bg-[#dcf8c6] text-neutral-600 text-[10px] px-2 py-1 rounded shadow-sm font-medium">TODAY</span>
                  </div>

                  {/* System/Trigger Badge */}
                  <div className="flex justify-center mb-4">
                    <span className="bg-[#fff5c4] text-neutral-600 text-[10px] px-3 py-1 rounded-full shadow-sm border border-[#ffe082]">
                      Trigger: {workflow ? getTriggerLabel(workflow.trigger_type) : 'Loading...'}
                    </span>
                  </div>

                  {steps.map((step, i) => {
                    const content = getTemplateContent(step.template_name);
                    const metadata = step.metadata as StepMetadata || {};
                    const headerUrl = metadata.image_header_url;
                    const buttons = getTemplateButtons(step.template_name);

                    return (
                      <div key={i} className="mb-4 w-full">
                        {/* Delay Badge */}
                        {(step.delay_minutes || 0) > 0 && (
                          <div className="flex justify-center mb-2">
                            <span className="bg-neutral-200/80 text-neutral-600 text-[10px] px-2 py-0.5 rounded-full shadow-sm">
                              Wait {step.delay_minutes} min
                            </span>
                          </div>
                        )}

                        <div className="bg-white rounded-lg shadow-sm max-w-[90%] self-start p-1 relative ml-0 mr-auto">
                          {headerUrl && (
                            <div className="rounded-lg overflow-hidden mb-1 relative h-32 bg-neutral-100">
                              <img src={headerUrl} alt="Header" className="w-full h-full object-cover" />
                            </div>
                          )}
                          <div className="px-2 py-1">
                            <p className="text-[13px] text-neutral-800 leading-snug whitespace-pre-wrap">{content}</p>
                          </div>
                          <div className="flex justify-end px-2 pb-1 gap-1">
                            <span className="text-[10px] text-neutral-400">10:00 AM</span>
                          </div>
                        </div>

                        {/* Buttons */}
                        {buttons.length > 0 && (
                          <div className="max-w-[90%] ml-0 mr-auto mt-1 space-y-0.5">
                            {buttons.map((btn: WhatsAppButton, btnIndex: number) => (
                              <div key={btnIndex} className="bg-white rounded-lg shadow-sm p-2.5 text-center text-blue-500 font-medium text-sm hover:bg-neutral-50 cursor-pointer transition-colors">
                                {btn.type === 'PHONE_NUMBER' && <i className="fas fa-phone-alt mr-2 text-xs"></i>}
                                {btn.type === 'URL' && <i className="fas fa-external-link-alt mr-2 text-xs"></i>}
                                {btn.type === 'QUICK_REPLY' && <i className="fas fa-reply mr-2 text-xs"></i>}
                                {btn.text}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <div className="flex justify-end">
                    <button className="bg-[#F25C05] text-white w-8 h-8 rounded-full flex items-center justify-center shadow-lg">
                      <i className="fas fa-sync-alt text-xs"></i>
                    </button>
                  </div>

                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
