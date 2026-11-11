import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { whatsappService, type WhatsAppWorkflow, type WhatsAppWorkflowStep } from '@crm/integrations/api/whatsappService';
import { mockWorkflows, mockSteps } from './demo';

interface ChatMessage {
  id: string;
  sender: 'customer' | 'bot' | 'system';
  message: string;
  timestamp: string;
  templateName?: string;
  buttons?: Array<{ type: string; text: string; url?: string; phone_number?: string }>;
  headerUrl?: string;
  isInteractive?: boolean;
}

type WorkflowStepButton = {
  type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER';
  text: string;
  action?: string;
  url?: string;
  phone_number?: string;
  next_workflow_id?: string;
};

type WorkflowStepMetadata = {
  body?: string;
  image_header_url?: string;
  buttons?: WorkflowStepButton[];
  next_step_index?: number;
  completion_message?: string;
};

export default function WhatsAppDemoChat() {
  const navigate = useNavigate();
  const workflows: WhatsAppWorkflow[] = mockWorkflows;

  const [selectedWorkflow, setSelectedWorkflow] = useState<WhatsAppWorkflow | null>(mockWorkflows[0]);
  const [workflowSteps, setWorkflowSteps] = useState<WhatsAppWorkflowStep[]>([]);

  // Simulation State
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(-1);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [isWaitingDelay, setIsWaitingDelay] = useState<boolean>(false);
  const [remainingDelay, setRemainingDelay] = useState<number>(0);
  const [inputValue, setInputValue] = useState<string>('');

  // Mode selection & AI typing state
  const [chatMode, setChatMode] = useState<'workflow' | 'ai'>('workflow');
  const [isAiTyping, setIsAiTyping] = useState<boolean>(false);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const delayTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory]);

  // Reset chat history and state when mode changes
  useEffect(() => {
    resetSimulation();
    if (chatMode === 'ai') {
      setChatHistory([
        {
          id: 'sys-start',
          sender: 'system',
          message: 'AI Chatbot mode activated. Send a greeting to start chatting.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    }
  }, [chatMode]);

  // Load steps when selected workflow changes
  useEffect(() => {
    if (!selectedWorkflow) return;

    const steps = mockSteps[selectedWorkflow.id] || [];
    setWorkflowSteps(steps);
    console.log(`[Demo Simulator] Loaded workflow "${selectedWorkflow.name}" with ${steps.length} steps.`);

    // Programmatic transition: continue chat flow with new steps without clearing history
    if (isSimulating) {
      setCurrentStepIndex(0);
      setTimeout(() => {
        const firstStep = steps[0];
        if (!firstStep) return;
        const details = getStepDetails(firstStep);
        const botMsg: ChatMessage = {
          id: `bot-msg-${firstStep.id || 0}-${Date.now()}`,
          sender: 'bot',
          message: details.body,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          templateName: firstStep.template_name,
          buttons: details.buttons as ChatMessage['buttons'],
          headerUrl: details.headerUrl,
          isInteractive: true
        };
        setChatHistory(prev => [...prev, botMsg]);
      }, 1000);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedWorkflow]);

  // Automatically start simulation only for new lead events; otherwise wait for user input greeting
  useEffect(() => {
    if (workflowSteps.length > 0) {
      if (!isSimulating) {
        if (selectedWorkflow?.trigger_type === 'new_lead') {
          const timer = setTimeout(() => {
            startSimulation('new_lead');
          }, 500);
          return () => clearTimeout(timer);
        } else {
          // Message triggers start in a clean state waiting for customer "hi"
          resetSimulation();
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workflowSteps]);

  // Clean timer on unmount
  useEffect(() => {
    return () => {
      if (delayTimerRef.current) clearInterval(delayTimerRef.current);
    };
  }, []);

  const getStepDetails = (step: WhatsAppWorkflowStep) => {
    const metadata = (step.metadata || {}) as WorkflowStepMetadata;
    return {
      body: metadata.body || `[Workflow step: ${step.template_name}]`,
      buttons: metadata.buttons || [],
      headerUrl: metadata.image_header_url || ''
    };
  };

  const resetSimulation = () => {
    setChatHistory([]);
    setCurrentStepIndex(-1);
    setIsSimulating(false);
    setIsWaitingDelay(false);
    setRemainingDelay(0);
    if (delayTimerRef.current) {
      clearInterval(delayTimerRef.current);
      delayTimerRef.current = null;
    }
  };

  const startSimulation = (trigger: 'direct_message' | 'new_lead') => {
    resetSimulation();
    setIsSimulating(true);
    console.log(`[Demo Simulator] Simulation started with trigger: ${trigger}`);

    setChatHistory([
      {
        id: 'sys-start',
        sender: 'system',
        message: `Trigger: ${trigger === 'direct_message' ? 'Incoming customer message' : 'New Lead joined CRM'}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);

    if (workflowSteps.length === 0) {
      console.warn('[Demo Simulator] No steps to simulate.');
      setIsSimulating(false);
      return;
    }

    // Execute first step
    setTimeout(() => {
      executeStep(0);
    }, 800);
  };

  const executeStep = (stepIndex: number) => {
    if (stepIndex >= workflowSteps.length) {
      console.log('[Demo Simulator] Simulation finished successfully.');
      setChatHistory(prev => [
        ...prev,
        {
          id: `sys-end-${Date.now()}`,
          sender: 'system',
          message: 'Workflow completed successfully.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      setIsSimulating(false);
      return;
    }

    const step = workflowSteps[stepIndex];
    setCurrentStepIndex(stepIndex);
    console.log(`[Demo Simulator] Executing step ${stepIndex + 1} (${step.template_name})`);

    const delay = step.delay_minutes || 0;
    if (delay > 0) {
      setIsWaitingDelay(true);
      setRemainingDelay(delay * 60);

      if (delayTimerRef.current) clearInterval(delayTimerRef.current);

      let count = delay * 60;
      delayTimerRef.current = setInterval(() => {
        count -= 1;
        setRemainingDelay(count);
        if (count <= 0) {
          if (delayTimerRef.current) clearInterval(delayTimerRef.current);
          setIsWaitingDelay(false);
          sendStepMessage(step, stepIndex);
        }
      }, 1000);
    } else {
      sendStepMessage(step, stepIndex);
    }
  };

  const skipDelay = () => {
    if (!isWaitingDelay) return;
    if (delayTimerRef.current) {
      clearInterval(delayTimerRef.current);
      delayTimerRef.current = null;
    }
    setIsWaitingDelay(false);

    const step = workflowSteps[currentStepIndex];
    sendStepMessage(step, currentStepIndex);
  };

  const sendStepMessage = (step: WhatsAppWorkflowStep, stepIndex: number) => {
    const details = getStepDetails(step);

    const botMsg: ChatMessage = {
      id: `bot-msg-${step.id || stepIndex}-${Date.now()}`,
      sender: 'bot',
      message: details.body || `[Workflow step: ${step.template_name}]`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      templateName: step.template_name,
      buttons: details.buttons as ChatMessage['buttons'],
      headerUrl: details.headerUrl || undefined,
      isInteractive: true
    };

    setChatHistory(prev => [...prev, botMsg]);

    const hasButtons = details.buttons && details.buttons.length > 0;
    if (!hasButtons) {
      setTimeout(() => {
        executeStep(stepIndex + 1);
      }, 1500);
    }
  };

  const getFallbackAiReply = (userInput: string) => {
    const text = userInput.toLowerCase();

    if (text.includes('hi') || text.includes('hello') || text.includes('namaste') || text.includes('hey')) {
      return "Namaste! 👋 I am the Vishray Group AI Assistant. I can help with premium residential plots, farmhouses, project details near Noida International Airport/Jewar Airport, or site-visit booking. What would you like to know today?";
    }

    if (text.includes('plot') || text.includes('project') || text.includes('location') || text.includes('jewar') || text.includes('airport') || text.includes('where') || text.includes('anugrah') || text.includes('brij') || text.includes('vrinda') || text.includes('farm') || text.includes('skyline')) {
      return "Vishray Group offers premium residential plots and farmhouse options near Noida International Airport/Jewar Airport, with project references including Anugrah Homes, Brij Vrinda, The Club Farm, and Skyline Aero Homes. Would you like project details, a brochure, or a site visit?";
    }

    if (text.includes('price') || text.includes('rate') || text.includes('cost') || text.includes('payment') || text.includes('plan') || text.includes('money') || text.includes('lakh')) {
      return "Pricing depends on the selected project, plot size, and current inventory. Share the project you are interested in and your preferred budget range, and our team can send the latest price list and payment plan.";
    }

    if (text.includes('visit') || text.includes('book') || text.includes('appointment') || text.includes('schedule') || text.includes('call') || text.includes('meet') || text.includes('contact')) {
      return "Sure, we can help book a site visit. Please share your name, contact number, preferred project, and whether Saturday or Sunday works better for you.";
    }

    return "Thanks for your message. Vishray Group can help with premium plots, farmhouses, project locations, brochures, pricing, payment plans, and site visits near Jewar/Noida International Airport. What would you like to explore first?";
  };

  const simulateAiResponse = async (userInput: string, historyOverride?: ChatMessage[]) => {
    setIsAiTyping(true);

    try {
      const response = await whatsappService.generateAiAssistantReply(
        userInput,
        (historyOverride || chatHistory).map(item => ({ sender: item.sender, message: item.message }))
      );
      const reply = response.reply || getFallbackAiReply(userInput);

      setIsAiTyping(false);
      const botMsg: ChatMessage = {
        id: `ai-msg-${Date.now()}`,
        sender: 'bot',
        message: reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setChatHistory(prev => [...prev, botMsg]);
    } catch (error) {
      console.error('Failed to generate AI assistant reply:', error);
      setTimeout(() => {
        setIsAiTyping(false);
        const botMsg: ChatMessage = {
          id: `ai-fallback-${Date.now()}`,
          sender: 'bot',
          message: getFallbackAiReply(userInput),
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };
        setChatHistory(prev => [...prev, botMsg]);
      }, 600);
    }
  };

  const handleSendMessage = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputValue.trim()) return;

    const userText = inputValue;
    setInputValue('');

    const customerMsg: ChatMessage = {
      id: `customer-msg-${Date.now()}`,
      sender: 'customer',
      message: userText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    if (chatMode === 'ai') {
      const nextHistory = [...chatHistory, customerMsg];
      setChatHistory(nextHistory);
      simulateAiResponse(userText, nextHistory);
    } else {
      if (!isSimulating) {
        setIsSimulating(true);
        setChatHistory([
          {
            id: 'sys-start',
            sender: 'system',
            message: 'Trigger: Incoming customer message',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          },
          customerMsg
        ]);

        if (workflowSteps.length > 0) {
          setTimeout(() => {
            executeStep(0);
          }, 1000);
        }
      } else {
        const nextHistory = [...chatHistory, customerMsg];
        setChatHistory(nextHistory);
        simulateAiResponse(userText, nextHistory);
      }
    }
  };

  const handleButtonClick = (button: { type: string; text: string; url?: string; phone_number?: string }) => {
    const customerMsg: ChatMessage = {
      id: `btn-reply-${Date.now()}`,
      sender: 'customer',
      message: button.text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setChatHistory(prev => [...prev, customerMsg]);

    if (button.type === 'URL') {
      window.open(button.url || 'https://google.com', '_blank');
      return;
    }

    if (button.type === 'PHONE_NUMBER') {
      return;
    }

    if (chatMode === 'ai') {
      simulateAiResponse(button.text, [...chatHistory, customerMsg]);
      return;
    }

    if (!isSimulating) return;

    const currentStep = workflowSteps[currentStepIndex];
    const stepMetadata = (currentStep.metadata || {}) as WorkflowStepMetadata;
    const selectedButton = getStepDetails(currentStep).buttons.find(b => b.text === button.text);
    const action = selectedButton?.action || 'Continue Workflow';

    if (action === 'End Conversation' || action === 'end_conversation') {
      setChatHistory(prev => [
        ...prev,
        {
          id: `sys-end-${Date.now()}`,
          sender: 'system',
          message: stepMetadata.completion_message || 'Workflow ended by user choice.',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      setIsSimulating(false);
    } else if (selectedButton?.next_workflow_id) {
      setTimeout(() => {
        const nextWorkflow = workflows.find(w => w.id === selectedButton.next_workflow_id) || workflows[0];
        setSelectedWorkflow(nextWorkflow);
      }, 1000);
    } else if (typeof stepMetadata.next_step_index === 'number') {
      setTimeout(() => {
        executeStep(stepMetadata.next_step_index || currentStepIndex + 1);
      }, 1000);
    } else {
      setTimeout(() => {
        executeStep(currentStepIndex + 1);
      }, 1000);
    }
  };

  return (
    <div className="px-6 py-5 max-w-7xl mx-auto min-h-[calc(100vh-3.5rem)] flex flex-col font-sans text-neutral-800">

      {/* Header section to match other WhatsApp pages */}
      <div className="mb-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center mb-1">
            <div className="w-10 h-10 bg-green-500 rounded-xl flex items-center justify-center mr-3 shadow-lg shadow-green-500/20">
              <i className="fab fa-whatsapp text-white text-lg"></i>
            </div>
            <h1 className="text-2xl font-bold text-neutral-800">Demo Chat</h1>
          </div>
        </div>

        {/* Mode Selector */}
        <div className="flex bg-neutral-100 p-1 rounded-xl border border-neutral-200 shadow-sm self-start md:self-auto">
          <button
            onClick={() => setChatMode('workflow')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${chatMode === 'workflow'
                ? 'bg-white text-neutral-800 shadow-sm'
                : 'text-neutral-500 hover:text-neutral-800'
              }`}
          >
            <i className="fas fa-project-diagram text-[10px]"></i>
            Workflow Mode
          </button>
          <button
            onClick={() => setChatMode('ai')}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${chatMode === 'ai'
                ? 'bg-green-500 text-white shadow-sm'
                : 'text-neutral-500 hover:text-neutral-800'
              }`}
          >
            <i className="fas fa-robot text-[10px] animate-pulse"></i>
            AI Assistant
          </button>
        </div>
      </div>

      {/* Main container wrapper matching CRM style - centered Phone Mockup */}
      <div className="flex flex-1 bg-white rounded-2xl shadow-xl overflow-auto border border-neutral-200 min-h-[680px] max-h-[calc(100vh-155px)] justify-center items-center px-6 py-8 bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:16px_16px]">

        {/* Visual Chat (WhatsApp Phone Mockup) */}
        <div className="w-[340px] h-[640px] max-h-[calc(100vh-230px)] min-h-[560px] bg-neutral-800 rounded-[3rem] p-3 shadow-2xl relative border-4 border-neutral-750 flex flex-col overflow-hidden shrink-0">
          {/* Notch */}
          <div className="absolute top-0 left-1/2 transform -translate-x-1/2 w-32 h-5 bg-neutral-900 rounded-b-xl z-20"></div>

          {/* iPhone interior screen container */}
          <div className="w-full h-full bg-[#efeae2] rounded-[2.2rem] overflow-hidden flex flex-col relative border border-neutral-900">

            {/* Status bar */}
            <div className="h-8 bg-[#005e54] w-full flex items-end px-6 pb-1 justify-between text-white/95 text-[9px] select-none font-bold z-20">
              <span>9:41</span>
              <div className="flex gap-1 items-center">
                <i className="fas fa-signal"></i>
                <i className="fas fa-wifi"></i>
                <i className="fas fa-battery-full"></i>
              </div>
            </div>

            {/* Chat Header */}
            <div className="h-14 bg-[#075e54] flex items-center px-4 gap-3 shadow-sm z-20 relative">
              <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center overflow-hidden text-white border border-white/10">
                <i className="fab fa-whatsapp text-base"></i>
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-white text-xs font-bold leading-tight truncate">Vishray CRM Bot</div>
                <div className="text-green-300 text-[9px] font-medium flex items-center gap-1 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-green-400 inline-block animate-pulse"></span>
                  online
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    if (chatMode === 'ai') {
                      resetSimulation();
                      setChatHistory([
                        {
                          id: 'sys-start',
                          sender: 'system',
                          message: 'AI Chatbot mode activated. Send a greeting to start chatting.',
                          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        }
                      ]);
                    } else {
                      startSimulation(selectedWorkflow?.trigger_type as 'direct_message' | 'new_lead' || 'direct_message');
                    }
                  }}
                  className="text-white/80 hover:text-white text-xs p-1"
                  title="Restart Chat"
                >
                  <i className="fas fa-redo text-sm"></i>
                </button>
                <button
                  onClick={() => navigate('/integrations/whatsapp/workflow')}
                  className="text-white/80 hover:text-white text-xs p-1"
                  title="Go to Workflows"
                >
                  <i className="fas fa-times text-base"></i>
                </button>
              </div>
            </div>

            {/* Chat Body (WhatsApp WallPaper Style) */}
            <div
              className="flex-1 p-4 overflow-y-auto space-y-4 flex flex-col custom-scrollbar relative"
              style={{
                backgroundImage: 'url("https://user-images.githubusercontent.com/15075759/28719144-86dc0f70-73b1-11e7-911d-60d70fcded21.png")',
                backgroundRepeat: 'repeat',
                opacity: 0.96
              }}
            >
              {chatHistory.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center p-6 text-neutral-500 select-none">
                  <div className="w-14 h-14 rounded-full bg-white flex items-center justify-center text-green-500 mb-3 shadow-md">
                    <i className="fab fa-whatsapp text-2xl"></i>
                  </div>
                  <h4 className="text-xs font-bold text-neutral-850">WhatsApp Sandbox</h4>
                  <p className="text-[10px] mt-1 max-w-[180px] leading-relaxed text-neutral-500">
                    {selectedWorkflow?.trigger_type === 'new_lead'
                      ? 'This flow triggers automatically as a New Lead event.'
                      : 'Type "hi" in the input below to trigger the Welcome Bot.'}
                  </p>
                </div>
              ) : (
                chatHistory.map((msg) => {
                  if (msg.sender === 'system') {
                    return (
                      <div key={msg.id} className="flex justify-center my-1">
                        <span className="bg-[#fff5c4] text-neutral-600 text-[9px] px-2.5 py-1 rounded-full shadow-sm border border-[#ffe082] text-center font-medium leading-tight">
                          {msg.message}
                        </span>
                      </div>
                    );
                  }

                  const isBot = msg.sender === 'bot';
                  return (
                    <div key={msg.id} className={`flex flex-col ${isBot ? 'items-start' : 'items-end'} w-full`}>

                      {/* Message Bubble */}
                      <div
                        className={`max-w-[85%] rounded-lg shadow-sm p-2 relative ${isBot
                            ? 'bg-white text-neutral-800 rounded-tl-none'
                            : 'bg-[#d9fdd3] text-neutral-800 rounded-tr-none'
                          }`}
                      >
                        {/* Header Image if template has it */}
                        {msg.headerUrl && (
                          <div className="rounded overflow-hidden mb-1 relative h-24 bg-neutral-100">
                            <img src={msg.headerUrl} alt="Header" className="w-full h-full object-cover" />
                          </div>
                        )}

                        <p className="text-[11.5px] leading-relaxed whitespace-pre-wrap">{msg.message}</p>

                        <div className="flex justify-end items-center gap-0.5 mt-0.5 opacity-55">
                          <span className="text-[8px] text-neutral-400">{msg.timestamp}</span>
                          {!isBot && <i className="fas fa-check-double text-[8px] text-sky-400"></i>}
                        </div>
                      </div>

                      {/* Interactive Template Buttons */}
                      {isBot && msg.buttons && msg.buttons.length > 0 && (
                        <div className="w-[85%] mt-1 space-y-0.5">
                          {msg.buttons.map((btn, btnIdx) => (
                            <button
                              key={btnIdx}
                              onClick={() => handleButtonClick(btn)}
                              className="w-full bg-white hover:bg-neutral-50 active:bg-neutral-100 border border-neutral-200/50 rounded-lg py-2 px-3 text-center text-blue-500 font-semibold text-xs shadow-sm transition-all"
                            >
                              {btn.type === 'PHONE_NUMBER' && <i className="fas fa-phone-alt mr-1.5 text-[9px]"></i>}
                              {btn.type === 'URL' && <i className="fas fa-external-link-alt mr-1.5 text-[9px]"></i>}
                              {btn.type === 'QUICK_REPLY' && <i className="fas fa-reply mr-1.5 text-[9px]"></i>}
                              {btn.text}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}

              {/* AI Typing Indicator */}
              {isAiTyping && (
                <div className="flex flex-col items-start w-full">
                  <div className="bg-white text-neutral-800 rounded-lg rounded-tl-none shadow-sm p-3 relative max-w-[85%]">
                    <div className="flex items-center gap-1.5 py-1">
                      <span className="w-1.5 h-1.5 bg-neutral-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                      <span className="w-1.5 h-1.5 bg-neutral-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                      <span className="w-1.5 h-1.5 bg-neutral-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                    </div>
                  </div>
                </div>
              )}

              {/* Delay Waiting indicator */}
              {isWaitingDelay && (
                <div className="bg-white border border-neutral-200 rounded-xl p-3 flex items-center justify-between shadow-lg max-w-[95%] mx-auto sticky bottom-2">
                  <div className="flex items-center gap-2">
                    <div className="relative w-6 h-6 flex items-center justify-center">
                      <div className="absolute inset-0 rounded-full border border-neutral-200"></div>
                      <div className="absolute inset-0 rounded-full border border-t-green-500 animate-spin"></div>
                      <i className="far fa-clock text-[9px] text-green-600"></i>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-neutral-800 leading-tight">Bot is waiting...</div>
                      <div className="text-[8px] text-neutral-400">Next step in {remainingDelay}s</div>
                    </div>
                  </div>
                  <button
                    onClick={skipDelay}
                    className="bg-green-500 hover:bg-green-600 active:scale-95 text-white font-bold text-[9px] px-2.5 py-1 rounded transition-all shadow-sm"
                  >
                    ⚡ Skip
                  </button>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Chat Footer Input */}
            <form onSubmit={handleSendMessage} className="p-2.5 bg-[#f0f2f5] flex items-center gap-2 border-t border-neutral-200">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Type a message..."
                disabled={isWaitingDelay}
                className="flex-1 bg-white border border-neutral-200 rounded-lg px-3 py-2 text-[11px] text-neutral-700 placeholder-neutral-400 focus:outline-none focus:border-green-500 disabled:opacity-50 disabled:cursor-not-allowed shadow-inner"
              />
              <button
                type="submit"
                disabled={!inputValue.trim() || isWaitingDelay}
                className="w-8 h-8 rounded-full bg-green-500 hover:bg-green-600 active:scale-95 text-white flex items-center justify-center shadow transition-all disabled:opacity-40 disabled:pointer-events-none"
              >
                <i className="fas fa-paper-plane text-[10px] translate-x-[0.5px]"></i>
              </button>
            </form>

          </div>
        </div>

      </div>

      {/* Embedded styles for styling custom-scrollbar */}
      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 5px;
          height: 5px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #d1d5db;
          border-radius: 9999px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #9ca3af;
        }
      `}</style>
    </div>
  );
}
