import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { toast } from 'react-toastify';
import { hospitalDoctorApi } from '@shared/api/hospitalApi';
import { UserService } from '@shared/api/userService';
import type { CrmUserProfile } from '@shared/types/user';
import type { HmsDepartment, HmsDoctor } from '@hospital/types';
import EmptyState from '@shared/components/ui/EmptyState';
import ClinicalProfileFields from './ClinicalProfileFields';
import {
  EMPTY_CLINICAL_FORM,
  clinicalFormToPayload,
  type ClinicalProfileFormState,
} from './clinicalProfileForm';
import { initialsOf } from './doctorFormat';

interface AddDoctorModalProps {
  isOpen: boolean;
  departments: HmsDepartment[];
  /** User ids that already carry a clinical profile, so they can be greyed out. */
  existingDoctorUserIds: string[];
  onClose: () => void;
  onCreated: (doctor: HmsDoctor) => void;
}

function matchesQuery(user: CrmUserProfile, query: string): boolean {
  if (!query) return true;
  const haystack = [user.name, user.full_name, user.email, user.phone, user.designation]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .join(' ')
    .toLowerCase();
  return haystack.includes(query);
}

/**
 * "Add Doctor" is an attach flow, not a sign-up flow: it picks an existing
 * `users` row and gives it an `hms_doctors` clinical profile. No name, e-mail
 * or password is ever collected here.
 */
export default function AddDoctorModal({
  isOpen,
  departments,
  existingDoctorUserIds,
  onClose,
  onCreated,
}: AddDoctorModalProps) {
  const [users, setUsers] = useState<CrmUserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedUser, setSelectedUser] = useState<CrmUserProfile | null>(null);
  const [form, setForm] = useState<ClinicalProfileFormState>(EMPTY_CLINICAL_FORM);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    setQuery('');
    setSelectedUser(null);
    setForm(EMPTY_CLINICAL_FORM);
    setConflict(null);

    let cancelled = false;
    const loadUsers = async () => {
      setLoadingUsers(true);
      try {
        const result = await UserService.listUsers({ status: 'active' });
        if (!cancelled) setUsers(result);
      } catch (err) {
        if (!cancelled) {
          setUsers([]);
          toast.error(err instanceof Error ? err.message : 'Something went wrong');
        }
      } finally {
        if (!cancelled) setLoadingUsers(false);
      }
    };

    void loadUsers();
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const alreadyDoctors = useMemo(
    () => new Set(existingDoctorUserIds),
    [existingDoctorUserIds]
  );

  const filteredUsers = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return users.filter((user) => matchesQuery(user, needle)).slice(0, 50);
  }, [users, query]);

  if (!isOpen) return null;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setConflict(null);

    if (!selectedUser) {
      toast.error('Select a staff member first');
      return;
    }

    const result = clinicalFormToPayload(form);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    setSaving(true);
    try {
      const created = await hospitalDoctorApi.create({
        ...result.payload,
        user_id: selectedUser.id,
      });
      toast.success(`${selectedUser.name || 'Staff member'} is now registered as a doctor`);
      onCreated(created);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Something went wrong';
      // The server answers 409 when the chosen user already has a profile.
      if (/already has a doctor profile|already in use/i.test(message)) {
        setConflict(message);
      }
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[9000] bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-doctor-title"
    >
      <div className="bg-white w-full sm:max-w-3xl rounded-t-2xl sm:rounded-2xl shadow-2xl border border-neutral-200 max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-neutral-200">
          <div className="min-w-0">
            <h2 id="add-doctor-title" className="text-base font-bold text-neutral-900">
              Register a doctor
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Select a staff member to register as a doctor. This attaches a clinical profile to an
              existing account -- it never creates a new login.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-neutral-400 hover:text-neutral-700 cursor-pointer p-1 rounded-lg shrink-0"
          >
            <i className="fa-solid fa-xmark text-lg" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-4 sm:px-5 py-4 space-y-5">
          <section>
            <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-500 mb-2">
              1. Staff member
            </h3>

            {selectedUser ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border border-primary-200 bg-primary-50 px-3 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {selectedUser.profile_image ? (
                    <img
                      src={selectedUser.profile_image}
                      alt=""
                      className="h-10 w-10 rounded-full object-cover border border-primary-200"
                    />
                  ) : (
                    <span
                      className="h-10 w-10 rounded-full bg-white text-primary border border-primary-200 flex items-center justify-center text-xs font-bold"
                      aria-hidden="true"
                    >
                      {initialsOf(selectedUser.name)}
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-neutral-900 truncate">
                      {selectedUser.name}
                    </span>
                    <span className="block text-[11px] text-neutral-600 truncate">
                      {selectedUser.email}
                      {selectedUser.designation ? ` · ${selectedUser.designation}` : ''}
                    </span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedUser(null);
                    setConflict(null);
                  }}
                  className="shrink-0 px-2.5 py-1 rounded-md border border-primary-200 bg-white text-[11px] font-semibold text-primary hover:bg-primary-50 cursor-pointer"
                >
                  Change
                </button>
              </div>
            ) : (
              <div className="rounded-xl border border-neutral-200 overflow-hidden">
                <div className="relative border-b border-neutral-100">
                  <i
                    className="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-[11px] text-neutral-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search staff by name, e-mail or phone"
                    aria-label="Search staff members"
                    className="w-full pl-8 pr-3 py-2.5 text-sm focus:outline-none"
                  />
                </div>

                <div className="max-h-56 overflow-y-auto divide-y divide-neutral-100">
                  {loadingUsers ? (
                    <p className="px-3 py-6 text-center text-xs text-neutral-500">
                      <i className="fa-solid fa-circle-notch fa-spin mr-1.5" aria-hidden="true" />
                      Loading staff accounts...
                    </p>
                  ) : filteredUsers.length === 0 ? (
                    <EmptyState
                      compact
                      icon="fa-user-slash"
                      title="No staff member matches"
                      description="Only existing user accounts can become doctors. Create the account first, then register it here."
                    />
                  ) : (
                    filteredUsers.map((user) => {
                      const taken = alreadyDoctors.has(user.id);
                      return (
                        <button
                          key={user.id}
                          type="button"
                          disabled={taken}
                          onClick={() => setSelectedUser(user)}
                          className={`w-full text-left px-3 py-2.5 flex items-center gap-2.5 transition-colors ${
                            taken
                              ? 'opacity-50 cursor-not-allowed bg-neutral-50'
                              : 'hover:bg-primary-50 cursor-pointer'
                          }`}
                        >
                          {user.profile_image ? (
                            <img
                              src={user.profile_image}
                              alt=""
                              className="h-8 w-8 rounded-full object-cover border border-neutral-200 shrink-0"
                            />
                          ) : (
                            <span
                              className="h-8 w-8 rounded-full bg-neutral-100 text-neutral-600 flex items-center justify-center text-[11px] font-bold shrink-0"
                              aria-hidden="true"
                            >
                              {initialsOf(user.name)}
                            </span>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-neutral-900 truncate">
                              {user.name}
                            </span>
                            <span className="block text-[11px] text-neutral-500 truncate">
                              {user.email}
                              {user.designation ? ` · ${user.designation}` : ''}
                            </span>
                          </span>
                          {taken && (
                            <span className="text-[10px] font-bold uppercase text-neutral-500 shrink-0">
                              Already a doctor
                            </span>
                          )}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {conflict && (
              <p
                role="alert"
                className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900"
              >
                <i className="fa-solid fa-triangle-exclamation mt-0.5" aria-hidden="true" />
                <span>
                  {conflict} Open that doctor from the list to edit the existing clinical profile
                  instead.
                </span>
              </p>
            )}
          </section>

          <section>
            <h3 className="text-xs font-bold uppercase tracking-wide text-neutral-500 mb-2">
              2. Clinical profile
            </h3>
            <ClinicalProfileFields
              value={form}
              onChange={setForm}
              departments={departments}
              idPrefix="add-doctor"
              disabled={!selectedUser}
            />
          </section>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 rounded-lg cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !selectedUser}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving && <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" />}
              <span>Attach clinical profile</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
