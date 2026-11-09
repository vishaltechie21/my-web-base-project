import React, { useState } from "react";
import type {
  CreateTimelineEventData,
  TimelineEventType,
  TimelineEventSubtype,
  TimelineEventOutcome,
} from "@crm/activities/types";
import { useProfile } from "@shared/hooks/useProfile";
import { NumberInput } from "@shared/components/NumberInput";

interface AddTimelineEventProps {
  leadId: string;
  eventType: TimelineEventType;
  eventSubtype?: TimelineEventSubtype;
  onSave: (data: CreateTimelineEventData) => void;
  onCancel: () => void;
  className?: string;
}

export default function AddTimelineEvent({
  leadId,
  eventType,
  eventSubtype,
  onSave,
  onCancel,
  className: _className = "",
}: AddTimelineEventProps) {
  const { data: profile } = useProfile();
  const [formData, setFormData] = useState<CreateTimelineEventData>({
    lead_id: leadId,
    event_type: eventType,
    event_subtype: eventSubtype || (eventType === 'call' ? 'outbound_call' : (eventType === 'task' ? 'task_created' : (eventType === 'status_change' ? 'status_updated' : 'outbound_call' as TimelineEventSubtype))),
    title: "",
    description: "",
    outcome: undefined,
    priority: "normal",
    is_private: false,
    duration: undefined,
    agent_id: profile?.id || "", // Will be set from user session
    organization_id: profile?.organization_id || "", // Will be set from user session
  });

  const [isSubmitting, setIsSubmitting] = useState(false);

  const getDefaultTitle = (
    eventType: TimelineEventType,
    eventSubtype?: TimelineEventSubtype
  ) => {
    switch (eventType) {
      case "call":
        return eventSubtype === "inbound_call"
          ? "Inbound Call"
          : "Outbound Call";
      case "email":
        return eventSubtype === "email_sent" ? "Email Sent" : "Email Received";
      case "meeting":
        return eventSubtype === "meeting_scheduled"
          ? "Meeting Scheduled"
          : "Meeting Completed";
      case "status_change":
        return "Status Updated";
      case "task":
        return eventSubtype === "task_created"
          ? "Task Created"
          : "Task Completed";
      case "document":
        return "Document Uploaded";
      case "assignment":
        return eventSubtype === "lead_assigned"
          ? "Lead Assigned"
          : "Lead Reassigned";
      default:
        return "Activity";
    }
  };

  const getOutcomeOptions = (
    eventType: TimelineEventType
  ): TimelineEventOutcome[] => {
    switch (eventType) {
      case "call":
        return [
          "interested",
          "not_interested",
          "callback_requested",
          "no_response",
          "wrong_number",
          "busy",
          "missed",
          "other",
        ];
      case "email":
        return [
          "interested",
          "not_interested",
          "callback_requested",
          "no_response",
          "other",
        ];
      case "meeting":
        return [
          "interested",
          "not_interested",
          "callback_requested",
          "completed",
          "other",
        ];
      case "task":
        return ["completed", "other"];
      default:
        return ["completed", "other"];
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      // Set default title if not provided
      const title = formData.title || getDefaultTitle(eventType, eventSubtype);

      await onSave({
        ...formData,
        title,
        agent_id: profile?.id || "",
        organization_id: profile?.organization_id || "",
      });
    } catch (error) {
      console.error("Error saving timeline event:", error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleInputChange = (
    field: keyof CreateTimelineEventData,
    value: string | number | boolean | undefined | Record<string, unknown>
  ) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const outcomeOptions = getOutcomeOptions(eventType);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      
      <div
        className="fixed inset-0 bg-black bg-opacity-50 backdrop-blur-sm"
        onClick={onCancel}
      ></div>

      
      <div className="flex min-h-full items-center justify-center p-4">
        <div className="relative bg-white rounded-lg border border-gray-200 p-6 w-full max-w-md shadow-xl">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">
              Add {getDefaultTitle(eventType, eventSubtype)}
            </h3>
            <button
              onClick={onCancel}
              className="text-gray-400 hover:text-gray-600 text-xl"
            >
              <i className="fas fa-times"></i>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Title
              </label>
              <input
                type="text"
                value={formData.title}
                onChange={(e) => handleInputChange("title", e.target.value)}
                placeholder={getDefaultTitle(eventType, eventSubtype)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                required
              />
            </div>

            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description
              </label>
              <textarea
                value={formData.description}
                onChange={(e) =>
                  handleInputChange("description", e.target.value)
                }
                maxLength={200}
                placeholder="Add details about this activity..."
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            
            {(eventType === "call" || eventType === "meeting") && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Duration (minutes)
                </label>
                <NumberInput
                  value={
                    formData.duration ? Math.floor(formData.duration / 60) : ""
                  }
                  onChange={(e) =>
                    handleInputChange(
                      "duration",
                      e.target.value ? parseInt(e.target.value) * 60 : undefined
                    )
                  }
                  placeholder="Enter duration in minutes"
                  min="0"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            )}

            
            {outcomeOptions.length > 0 && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Outcome
                </label>
                <select
                  value={formData.outcome || ""}
                  onChange={(e) =>
                    handleInputChange("outcome", e.target.value || undefined)
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="">Select outcome...</option>
                  {outcomeOptions.map((outcome) => (
                    <option key={outcome} value={outcome}>
                      {outcome
                        .replace("_", " ")
                        .replace(/\b\w/g, (l) => l.toUpperCase())}
                    </option>
                  ))}
                </select>
              </div>
            )}

            
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Priority
              </label>
              <select
                value={formData.priority}
                onChange={(e) =>
                  handleInputChange(
                    "priority",
                    e.target.value as "low" | "normal" | "high" | "urgent"
                  )
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>

            
            <div className="flex items-center">
              <input
                type="checkbox"
                id="is_private"
                checked={formData.is_private}
                onChange={(e) =>
                  handleInputChange("is_private", e.target.checked)
                }
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
              />
              <label
                htmlFor="is_private"
                className="ml-2 block text-sm text-gray-700"
              >
                Private note (only visible to you)
              </label>
            </div>

            
            <div className="flex justify-end space-x-3 pt-4">
              <button
                type="button"
                onClick={onCancel}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 border border-transparent rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? "Saving..." : "Save Activity"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
