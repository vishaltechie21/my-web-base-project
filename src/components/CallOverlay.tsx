import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useCall } from '../context/CallContext';

export default function CallOverlay() {
    const { currentCall, callStatus, endCall } = useCall();
    const [duration, setDuration] = useState(0);

    // Timer logic
    useEffect(() => {
        let interval: NodeJS.Timeout;
        if (callStatus === 'answered' && currentCall?.startTime) {
            // Calculate elapsed time from start
            interval = setInterval(() => {
                const now = Date.now();
                setDuration(Math.floor((now - currentCall.startTime!) / 1000));
            }, 1000);
        } else {
            setDuration(0);
        }
        return () => clearInterval(interval);
    }, [callStatus, currentCall]);

    if (!currentCall && callStatus === 'idle') return null;

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    const getStatusText = () => {
        switch (callStatus) {
            case 'dialing': return 'Dialing...';
            case 'ringing': return 'Ringing...';
            case 'answered': return 'Connected';
            case 'completed': return 'Call Ended';
            case 'failed': return 'Call Failed';
            default: return 'Connecting...';
        }
    };

    const getStatusColor = () => {
        switch (callStatus) {
            case 'dialing':
            case 'ringing': return 'bg-warning text-white animate-pulse';
            case 'answered': return 'bg-success text-white';
            case 'completed': return 'bg-neutral-500 text-white';
            case 'failed': return 'bg-error text-white';
            default: return 'bg-primary text-white';
        }
    };

    return createPortal(
        <div className="fixed bottom-6 right-6 z-[9999] animate-in slide-in-from-bottom-10 fade-in duration-300">
            <div className="bg-white rounded-2xl shadow-2xl border border-neutral-100 p-4 w-80 flex items-center gap-4 relative overflow-hidden group hover:shadow-3xl transition-all">

                {/* Status Indicator / Avatar Placeholder */}
                <div className={`w-12 h-12 rounded-full flex items-center justify-center shadow-inner ${getStatusColor()} transition-colors duration-500`}>
                    <i className={`fas ${callStatus === 'dialing' ? 'fa-spinner fa-spin' :
                            callStatus === 'ringing' ? 'fa-phone-volume animate-bounce' :
                                callStatus === 'answered' ? 'fa-microphone' :
                                    callStatus === 'failed' ? 'fa-times' :
                                        'fa-phone'
                        } text-lg`}></i>
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                    <h4 className="font-bold text-neutral-800 truncate text-base leading-tight">
                        {currentCall?.leadName || 'Unknown Lead'}
                    </h4>
                    <div className="flex items-center gap-2 mt-1">
                        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${callStatus === 'answered' ? 'bg-success/10 text-success' : 'bg-neutral-100 text-neutral-500'
                            }`}>
                            {getStatusText()}
                        </span>
                        {callStatus === 'answered' && (
                            <span className="text-xs font-mono text-neutral-600 font-semibold">
                                {formatTime(duration)}
                            </span>
                        )}
                    </div>
                </div>

                {/* Action Button (Hangup/Close) */}
                <button
                    onClick={endCall}
                    className="w-8 h-8 rounded-full bg-neutral-100 hover:bg-error hover:text-white text-neutral-400 transition-colors flex items-center justify-center absolute top-2 right-2 opacity-0 group-hover:opacity-100"
                    title="End Call / Close"
                >
                    <i className="fas fa-times text-xs"></i>
                </button>

                {/* Background decorative pulse for ringing */}
                {callStatus === 'ringing' && (
                    <div className="absolute inset-0 bg-warning/5 animate-pulse pointer-events-none"></div>
                )}
            </div>
        </div>,
        document.body
    );
}
