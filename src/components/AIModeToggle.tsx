import { useState, useEffect } from 'react';
import { useProfile } from '../hooks/useProfile';

const AIMODE_STORAGE_KEY = 'ai_mode_enabled';

export function useAIMode() {
  const [aiModeEnabled, setAiModeEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem(AIMODE_STORAGE_KEY);
    return saved === 'true';
  });

  // Listen to localStorage changes from other components
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === AIMODE_STORAGE_KEY) {
        setAiModeEnabled(e.newValue === 'true');
      }
    };

    // Listen to storage events from other tabs/windows
    window.addEventListener('storage', handleStorageChange);

    // Also listen to custom events for same-page updates
    const handleCustomChange = (e: CustomEvent) => {
      setAiModeEnabled(e.detail === 'true');
    };

    window.addEventListener('ai-mode-change' as any, handleCustomChange as any);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('ai-mode-change' as any, handleCustomChange as any);
    };
  }, []);

  const toggleAIMode = () => {
    const newValue = !aiModeEnabled;
    setAiModeEnabled(newValue);
    localStorage.setItem(AIMODE_STORAGE_KEY, String(newValue));
    
    // Dispatch custom event to notify other components in the same page
    window.dispatchEvent(new CustomEvent('ai-mode-change', { detail: String(newValue) }));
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
      className={`w-10 h-10 rounded-full font-medium text-sm flex items-center justify-center transition-all duration-200 cursor-pointer shadow-lg ${
        aiModeEnabled
          ? 'bg-info text-white hover:bg-info-dark hover:shadow-xl hover:scale-105'
          : 'bg-neutral-200 text-neutral-700 hover:bg-neutral-300 hover:scale-105'
      } ${className}`}
      title={aiModeEnabled ? 'AI Mode: ON - Calls will use AI agent (Deeksha)' : 'AI Mode: OFF - Calls will use regular calling'}
    >
      <i className={`fas ${aiModeEnabled ? 'fa-robot' : 'fa-phone-slash'} text-lg`}></i>
    </button>
  );
}
