import { useProfile } from '@shared/hooks/useProfile';
import { useAIMode } from '@crm/calls/hooks/useAIMode';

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
      title={aiModeEnabled ? 'AI Mode: ON - Calls will use AI agent (Shalini)' : 'AI Mode: OFF - Calls will use regular calling'}
    >
      <i className={`fas ${aiModeEnabled ? 'fa-robot' : 'fa-phone-slash'} text-lg`}></i>
    </button>
  );
}
