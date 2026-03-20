import { useState, useEffect, useCallback } from "react";
import { TaskService } from "../services/taskService";
import type { TaskWithDetails, TaskStatus } from "../types/timeline";

interface TaskListModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTaskClick: (task: TaskWithDetails) => void;
  leadId: string;
  status: TaskStatus;
  title: string;
}

export default function TaskListModal({
  isOpen,
  onClose,
  onTaskClick,
  leadId,
  status,
  title,
}: TaskListModalProps) {
  const [tasks, setTasks] = useState<TaskWithDetails[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load tasks when modal opens
  const loadTasks = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const taskData = await TaskService.getTasksForLead(leadId, status);
      setTasks(taskData);
    } catch (err) {
      console.error("Error loading tasks:", err);
      setError("Failed to load tasks");
    } finally {
      setLoading(false);
    }
  }, [leadId, status]);

  // Load tasks when modal opens
  useEffect(() => {
    if (isOpen) {
      loadTasks();
    }
  }, [isOpen, loadTasks]);

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener("keydown", handleEscape);
      document.body.style.overflow = "hidden";
    }

    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = "unset";
    };
  }, [isOpen, onClose]);



  const getTaskTypeIcon = (taskType: string) => {
    switch (taskType) {
      case "call":
        return "fas fa-phone";
      case "meeting":
        return "fas fa-calendar-alt";
      case "email":
        return "fas fa-envelope";
      default:
        return "fas fa-tasks";
    }
  };

  const getTaskTypeColor = (taskType: string) => {
    switch (taskType) {
      case "call":
        return "text-primary bg-primary/10";
      case "meeting":
        return "text-green-600 bg-green-100";
      case "email":
        return "text-purple-600 bg-purple-100";
      default:
        return "text-gray-600 bg-gray-100";
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "urgent":
        return "text-red-600 bg-red-100";
      case "high":
        return "text-orange-600 bg-orange-100";
      case "normal":
        return "text-primary bg-primary/10";
      case "low":
        return "text-gray-600 bg-gray-100";
      default:
        return "text-gray-600 bg-gray-100";
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const formatTime = (dateString: string) => {
    return new Date(dateString).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      {/* Background blur overlay */}
      <div
        className="fixed inset-0 bg-black/30 backdrop-blur-md transition-all duration-300"
        onClick={onClose}
      />

      {/* Modal container */}
      <div className="flex min-h-full items-center justify-center p-4 sm:p-6">
        <div className="relative bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[80vh] flex flex-col transform transition-all">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-gray-200 flex-shrink-0 p-4 sm:p-6">
            <div>
              <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <i
                  className={`fas ${status === "open"
                      ? "fa-folder-open text-yellow-600"
                      : "fa-check-circle text-green-600"
                    }`}
                />
                {title}
              </h3>
              <p className="text-sm text-gray-500 mt-1">
                {tasks.length} {tasks.length === 1 ? "task" : "tasks"} found
              </p>
            </div>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              <i className="fas fa-times text-xl" />
            </button>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <i className="fas fa-spinner fa-spin text-2xl text-gray-400 mb-3" />
                  <p className="text-gray-500">Loading tasks...</p>
                </div>
              </div>
            ) : error ? (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <i className="fas fa-exclamation-triangle text-2xl text-red-400 mb-3" />
                  <p className="text-red-600">{error}</p>
                  <button
                    onClick={loadTasks}
                    className="mt-3 min-h-[44px] px-4 py-2.5 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors"
                  >
                    Try Again
                  </button>
                </div>
              </div>
            ) : tasks.length === 0 ? (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <i
                    className={`fas ${status === "open" ? "fa-folder-open" : "fa-check-circle"
                      } text-4xl text-gray-300 mb-4`}
                  />
                  <h4 className="text-lg font-medium text-gray-900 mb-2">
                    No {status} tasks found
                  </h4>
                  <p className="text-gray-500">
                    {status === "open"
                      ? "All tasks for this lead have been completed or no tasks have been created yet."
                      : "No tasks have been completed for this lead yet."}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {tasks.map((task) => (
                  <div
                    key={task.id}
                    onClick={() => onTaskClick(task)}
                    className="p-4 border border-gray-200 rounded-lg hover:border-primary/30 hover:shadow-md transition-all duration-200 cursor-pointer group"
                  >
                    <div className="flex items-start justify-between">
                      {/* Task Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-2">
                          {/* Task Type Icon */}
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center ${getTaskTypeColor(
                              task.task_metadata.task_type
                            )}`}
                          >
                            <i
                              className={`${getTaskTypeIcon(
                                task.task_metadata.task_type
                              )} text-sm`}
                            />
                          </div>

                          {/* Task Subject */}
                          <h4 className="font-semibold text-gray-900 truncate group-hover:text-primary transition-colors">
                            {task.task_metadata.task_subject}
                          </h4>

                          {/* Priority Badge */}
                          <span
                            className={`px-2 py-1 rounded-full text-xs font-medium ${getPriorityColor(
                              task.task_metadata.task_priority
                            )}`}
                          >
                            {task.task_metadata.task_priority.toUpperCase()}
                          </span>
                        </div>

                        {/* Description */}
                        {task.description && (
                          <p className="text-sm text-gray-600 mb-2 line-clamp-2 break-words overflow-hidden">
                            {task.description}
                          </p>
                        )}

                        {/* Meeting Date/Time (for meeting tasks) */}
                        {task.task_metadata.task_type === "meeting" &&
                          task.task_metadata.meeting_date && (
                            <div className="flex items-center gap-2 text-sm text-gray-600 mb-2">
                              <i className="fas fa-calendar text-xs" />
                              <span>
                                {formatDate(task.task_metadata.meeting_date)}
                                {task.task_metadata.meeting_time &&
                                  ` at ${task.task_metadata.meeting_time}`}
                              </span>
                            </div>
                          )}

                        {/* Due Date */}
                        {task.task_metadata.due_date && (
                          <div className="flex items-center gap-2 text-sm text-gray-600 mb-2">
                            <i className="fas fa-clock text-xs" />
                            <span>
                              Due: {formatDate(task.task_metadata.due_date)}
                              {task.task_metadata.due_time &&
                                ` at ${task.task_metadata.due_time}`}
                            </span>
                          </div>
                        )}

                        {/* Creator and Date */}
                        <div className="flex items-center gap-4 text-xs text-gray-500">
                          <span>
                            Created by {task.creator_name} (
                            {task.creator_role.charAt(0).toUpperCase() +
                              task.creator_role.slice(1)}
                            )
                          </span>
                          <span>•</span>
                          <span>
                            {formatDate(task.created_at)} at{" "}
                            {formatTime(task.created_at)}
                          </span>
                        </div>
                      </div>

                      {/* Status and Action */}
                      <div className="flex items-center gap-2 ml-4">
                        {status === "closed" &&
                          task.task_metadata.completed_at && (
                            <div className="text-xs text-gray-500 text-right">
                              <div>Completed</div>
                              <div>
                                {formatDate(task.task_metadata.completed_at)}
                              </div>
                            </div>
                          )}
                        <i className="fas fa-chevron-right text-gray-400 group-hover:text-primary transition-colors" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-6 border-t border-gray-200 flex-shrink-0">
            <button
              onClick={onClose}
              className="w-full px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
