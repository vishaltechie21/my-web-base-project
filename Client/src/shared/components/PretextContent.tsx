import React from 'react';

/**
 * A component to render text content.
 * Shared across the Lead Profile and other components.
 */
export const PretextContent: React.FC<{ 
    text: string; 
    className?: string;
    font?: string;
    lineHeight?: number;
    maxWidth?: number;
}> = ({ 
    text, 
    className, 
}) => {
    if (!text) return null;
    return (
        <span className={className} style={{ wordBreak: 'break-word', whiteSpace: 'normal' }}>
            {text}
        </span>
    );
};
