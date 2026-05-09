import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import {
  useNavigate,
  useLocation,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useProfile } from "../../hooks/useProfile";
import { usePermissions } from "../../components/layout/permissions-context";
import { TaskService } from "../../services/taskService";
import TaskDetailsModal from "../../components/TaskDetailsModal";
import CreateTaskModal from "../../components/CreateTaskModal";
import { useDebounce } from "../../hooks/useDebounce";
import { useFilterClearGuard } from "../../hooks/useUnsavedChangesPrompt";
import Swal from "sweetalert2";
import ZohoStyleFilterPanel from "../../components/filters/FilterSlidebar";
import type {
  TaskWithDetails,
  TaskType,
  TaskStatus,
} from "../../types/timeline";
import type {
  ZohoFilterData,
  FieldFilter,
} from "../../components/filters/FilterSlidebar";
import { removeSingleZohoFilterValue } from "../../utils/zohoFilters";
import { FieldSelectionModal } from "../../components/modals/FieldSelectionModal";
import { ACTIVITY_EXPORT_FIELDS, ExportUtils } from "../../utils/exportUtils";

/**
 * Premium Activities Page for Maxpine CRM.
 * Redesigned with Neo-Aurora emerald theme, high-contrast typography, and modern cards.
 */
export default function Activities() {
  const { data: user } = useProfile();
  const { hasPermission } = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();
  const { taskId } = useParams<{ taskId?: string }>();
  const [searchParams] = useSearchParams();
  
  const isClosedTasksPage = useMemo(() => {
    const path = location.pathname;
    const normalizedPath = path.endsWith("/") ? path.slice(0, -1) : path;
    return normalizedPath.endsWith("/activities/closed") || normalizedPath.endsWith("/tasks/closed");
  }, [location.pathname]);
  
  const taskStatus: TaskStatus = isClosedTasksPage ? "closed" : "open";
  const isTaskDetailPage = !!taskId;
  const isCreateTaskPage = location.pathname.includes("/activities/new");
  const entityTypeForFilters = isClosedTasksPage ? "activities-closed" : "activities";

  const [tasks, setTasks] = useState<TaskWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [tableLoading, setTableLoading] = useState(false);
  const initialLoadDone = useRef(false);

  const [filter, setFilter] = useState<string>(() => sessionStorage.getItem(`${entityTypeForFilters}-taskType`) || "all");
  const [selectedTask, setSelectedTask] = useState<TaskWithDetails | null>(null);
  const [taskLoading, setTaskLoading] = useState(false);
  const [showZohoFilters, setShowZohoFilters] = useState(false);
  const [searchInput, setSearchInput] = useState(() => sessionStorage.getItem(`${entityTypeForFilters}-searchInput`) || "");
  const [zohoFilters, setZohoFilters] = useState<ZohoFilterData | null>(() => {
    const saved = sessionStorage.getItem(`${entityTypeForFilters}-zohoFilters`);
    return saved ? JSON.parse(saved) : null;
  });

  const debouncedSearchTerm = useDebounce(searchInput, 300);
  const leadId = searchParams.get("leadId") || sessionStorage.getItem("activitiesLeadId") || "";

  const loadTasks = useCallback(async () => {
    if (!user) return;
    try {
      if (!initialLoadDone.current) setLoading(true);
      else setTableLoading(true);
      const taskData = leadId
        ? await TaskService.getTasksForLead(leadId, taskStatus)
        : await TaskService.getTasksForUser(user.id, user.role, user.organization_id || user.id, taskStatus);
      setTasks(taskData);
    } catch (error) {
      console.error("Error loading tasks:", error);
    } finally {
      setLoading(false);
      setTableLoading(false);
      initialLoadDone.current = true;
    }
  }, [user, leadId, taskStatus]);

  useEffect(() => {
    if (user && !isTaskDetailPage && !isCreateTaskPage) loadTasks();
  }, [user, taskStatus, isTaskDetailPage, isCreateTaskPage, leadId, loadTasks]);

  const filteredTasks = useMemo(() => {
    let result = [...tasks];
    if (filter !== "all") {
      const targetType = filter === "calls" ? "call" : filter === "emails" ? "email" : "meeting";
      result = result.filter(t => t.task_metadata.task_type === targetType);
    }
    if (debouncedSearchTerm.trim()) {
      const s = debouncedSearchTerm.toLowerCase();
      result = result.filter(t => 
        t.task_metadata.task_subject?.toLowerCase().includes(s) || 
        t.lead_name?.toLowerCase().includes(s)
      );
    }
    return result;
  }, [tasks, filter, debouncedSearchTerm]);

  if (loading) {
    return (
      <div className="min-h-screen bg-neutral-50 flex items-center justify-center">
        <div className="flex flex-col items-center">
          <div className="w-16 h-16 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin"></div>
          <p className="mt-4 text-emerald-900 font-black uppercase tracking-widest text-xs">Initializing Vault...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50 pb-20">
      {/* Premium Header */}
      <div className="bg-white border-b border-neutral-100 px-8 py-10 shadow-sm relative overflow-hidden">
        <div className="absolute right-0 top-0 w-64 h-64 bg-emerald-50 rounded-full -translate-y-1/2 translate-x-1/2 blur-3xl opacity-50"></div>
        <div className="max-w-7xl mx-auto relative z-10">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-8">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className={`px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-[0.2em] ${isClosedTasksPage ? 'bg-neutral-100 text-neutral-500' : 'bg-emerald-50 text-emerald-600'}`}>
                  {isClosedTasksPage ? 'Archive' : 'Active Workspace'}
                </div>
              </div>
              <h1 className="text-5xl font-black text-neutral-900 tracking-tighter mb-2">
                {isClosedTasksPage ? 'Closed Tasks' : 'Pending Tasks'}
              </h1>
              <p className="text-neutral-500 font-bold text-lg">
                Manage your {isClosedTasksPage ? 'historical records' : 'upcoming activities'} with precision.
              </p>
            </div>

            <div className="flex items-center gap-4">
              <button
                onClick={() => navigate(isClosedTasksPage ? '/activities' : '/activities/closed')}
                className="px-8 py-4 bg-white border-2 border-neutral-100 rounded-2xl text-sm font-black text-neutral-600 hover:border-emerald-500 hover:text-emerald-600 transition-all shadow-sm"
              >
                Switch to {isClosedTasksPage ? 'Open' : 'Closed'}
              </button>
              {!isClosedTasksPage && (
                <button
                  onClick={() => navigate('/activities/new')}
                  className="px-8 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-2xl text-sm font-black shadow-xl shadow-emerald-200 hover:shadow-emerald-300 transition-all active:scale-95"
                >
                  <i className="fas fa-plus-circle mr-2"></i>
                  New Task
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-8 mt-12">
        {/* Stats Section */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-12">
          {[
            { label: 'All', count: tasks.length, type: 'all', icon: 'fa-layer-group', color: 'emerald' },
            { label: 'Calls', count: tasks.filter(t => t.task_metadata.task_type === 'call').length, type: 'calls', icon: 'fa-phone', color: 'emerald' },
            { label: 'Emails', count: tasks.filter(t => t.task_metadata.task_type === 'email').length, type: 'emails', icon: 'fa-envelope', color: 'teal' },
            { label: 'Meetings', count: tasks.filter(t => t.task_metadata.task_type === 'meeting').length, type: 'meetings', icon: 'fa-handshake', color: 'emerald' },
          ].map((stat) => (
            <button
              key={stat.type}
              onClick={() => setFilter(stat.type)}
              className={`p-8 rounded-[2rem] border transition-all duration-300 text-left group relative overflow-hidden ${
                filter === stat.type 
                  ? 'bg-emerald-600 border-emerald-500 shadow-2xl shadow-emerald-200 text-white' 
                  : 'bg-white border-neutral-100 text-neutral-900 hover:border-emerald-200 hover:shadow-xl'
              }`}
            >
              <div className="flex items-center justify-between mb-4">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${filter === stat.type ? 'bg-white/20' : 'bg-emerald-50'}`}>
                  <i className={`fas ${stat.icon} ${filter === stat.type ? 'text-white' : 'text-emerald-600'}`}></i>
                </div>
                <span className={`text-3xl font-black ${filter === stat.type ? 'text-white' : 'text-neutral-900'}`}>{stat.count}</span>
              </div>
              <h3 className={`text-sm font-black uppercase tracking-[0.15em] ${filter === stat.type ? 'text-white/80' : 'text-neutral-400'}`}>{stat.label}</h3>
            </button>
          ))}
        </div>

        {/* Task List */}
        <div className="bg-white rounded-[2.5rem] border border-neutral-100 shadow-2xl shadow-emerald-900/5 overflow-hidden">
          <div className="p-8 border-b border-neutral-50 bg-neutral-50/30 flex items-center justify-between">
            <h2 className="text-xl font-black text-neutral-800 tracking-tight">Active Activity Feed</h2>
            <div className="relative w-72">
              <i className="fas fa-search absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400 text-sm"></i>
              <input
                type="text"
                placeholder="Search anything..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full pl-12 pr-6 py-3 bg-white rounded-2xl border border-neutral-100 font-bold text-sm outline-none focus:border-emerald-500 transition-all shadow-sm"
              />
            </div>
          </div>

          <div className="p-8">
            {filteredTasks.length === 0 ? (
              <div className="py-24 text-center">
                <div className="w-24 h-24 bg-neutral-50 rounded-full flex items-center justify-center mx-auto mb-6">
                  <i className="fas fa-wind text-neutral-300 text-3xl"></i>
                </div>
                <h3 className="text-2xl font-black text-neutral-800 mb-2">Workspace clear.</h3>
                <p className="text-neutral-400 font-bold">No tasks matching your current filters were found.</p>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredTasks.map((task) => (
                  <div
                    key={task.id}
                    onClick={() => handleTaskClick(task)}
                    className="p-6 bg-white border border-neutral-100 rounded-3xl hover:border-emerald-500 hover:shadow-2xl hover:shadow-emerald-500/10 transition-all cursor-pointer group flex items-center justify-between"
                  >
                    <div className="flex items-center gap-6">
                      <div className="w-14 h-14 bg-emerald-50 rounded-2xl flex items-center justify-center border border-emerald-100 group-hover:bg-emerald-600 group-hover:border-emerald-500 transition-all">
                        <i className={`${getTaskTypeIcon(task.task_metadata.task_type)} text-emerald-600 group-hover:text-white`}></i>
                      </div>
                      <div>
                        <h4 className="text-lg font-black text-neutral-900 group-hover:text-emerald-600 transition-all mb-1">{task.task_metadata.task_subject}</h4>
                        <div className="flex items-center gap-4 text-xs font-bold text-neutral-400 uppercase tracking-widest">
                          <span className="flex items-center gap-1.5"><i className="fas fa-user-circle"></i> {task.lead_name || 'Individual'}</span>
                          <span className="flex items-center gap-1.5"><i className="fas fa-clock"></i> {new Date(task.created_at).toLocaleDateString()}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest ${
                        task.task_metadata.task_priority === 'high' ? 'bg-red-50 text-red-600 border border-red-100' : 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                      }`}>
                        {task.task_metadata.task_priority} Priority
                      </div>
                      <i className="fas fa-chevron-right text-neutral-300 group-hover:text-emerald-500 transition-all"></i>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  function getTaskTypeIcon(type: string) {
    switch (type) {
      case 'call': return 'fas fa-phone-alt';
      case 'email': return 'fas fa-envelope-open-text';
      case 'meeting': return 'fas fa-handshake';
      default: return 'fas fa-tasks';
    }
  }
}
