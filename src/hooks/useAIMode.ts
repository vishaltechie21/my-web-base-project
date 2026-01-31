import { useState, useEffect } from 'react';

const AIMODE_STORAGE_KEY = 'ai_mode_enabled';

interface AIModeChangeEvent extends CustomEvent {
  detail: string;
}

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
    const handleCustomChange = (e: Event) => {
      const customEvent = e as AIModeChangeEvent;
      setAiModeEnabled(customEvent.detail === 'true');
    };

    window.addEventListener('ai-mode-change', handleCustomChange);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('ai-mode-change', handleCustomChange);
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
