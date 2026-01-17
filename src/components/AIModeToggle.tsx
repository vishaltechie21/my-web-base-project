import { useState, useEffect } from 'react';
import { useProfile } from '../hooks/useProfile';

const AIMODE_STORAGE_KEY = 'ai_mode_enabled';

export function useAIMode() {
  const [aiModeEnabled, setAiModeEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem(AIMODE_STORAGE_KEY);
    return saved === 'true';
  });

  const toggleAIMode = () => {
    const newValue = !aiModeEnabled;
    setAiModeEnabled(newValue);
    localStorage.setItem(AIMODE_STORAGE_KEY, String(newValue));
  };

  return { aiModeEnabled, toggleAIMode };
}

interface AIModeToggleProps {
  className?: string;
}

export default function AIModeToggle({ className = '' }: AIModeToggleProps) {
  const { data: profile } = useProfile();
  const { aiModeEnabled, toggleAIMode } = useAIMode();

  // Only show for agents
  if (profile?.role !== 'agent') {
    return null;
  }

  return (
    <button
      onClick={toggleAIMode}
      className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer ${
        aiModeEnabled
          ? 'bg-blue-600 text-white shadow-md hover:bg-blue-700'
          : 'bg-neutral-100 text-neutral-700 hover:bg-neutral-200'
      } ${className}`}
      title={aiModeEnabled ? 'AI Mode: ON - Calls will use AI agent' : 'AI Mode: OFF - Calls will use Tata Tele'}
    >
      <i className={`fas ${aiModeEnabled ? 'fa-robot' : 'fa-phone'} text-sm`}></i>
      <span className="hidden sm:inline">AI Mode</span>
      {aiModeEnabled && (
        <span className="hidden sm:inline ml-1 px-1.5 py-0.5 bg-white/20 rounded text-xs">ON</span>
      )}
    </button>
  );
}
