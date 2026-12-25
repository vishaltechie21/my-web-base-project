import { StatTile } from '@hospital/shared/components/StatTile';
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { hospitalDepartmentApi, hospitalDoctorApi } from '@shared/api/hospitalApi';
import { buildPublicDoctorUrl } from '@shared/api/publicHospitalDoctorApi';
import type { HmsDepartment, HmsDoctor } from '@hospital/types';
import PageHeader from '@shared/components/ui/PageHeader';
import StatusBadge from '@shared/components/ui/StatusBadge';
import EmptyState from '@shared/components/ui/EmptyState';
import ConfirmDialog from '@shared/components/ui/ConfirmDialog';
import Loader from '@shared/components/Loader';
import ClinicalProfileFields from '@hospital/doctors/components/ClinicalProfileFields';
import {
  clinicalFormFromDoctor,
  clinicalFormToPayload,
  EMPTY_CLINICAL_FORM,
  type ClinicalProfileFormState,
} from '@hospital/doctors/components/clinicalProfileForm';
import {
  doctorIdentity,
  formatDate,
  formatMoney,
  initialsOf,
} from '@hospital/doctors/components/doctorFormat';

export default function DoctorDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [doctor, setDoctor] = useState<HmsDoctor | null>(null);
  const [departments, setDepartments] = useState<HmsDepartment[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ClinicalProfileFormState>(EMPTY_CLINICAL_FORM);
  const [saving, setSaving] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [deactivating, setDeactivating] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  const loadDoctor = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const result = await hospitalDoctorApi.getById(id);
      setDoctor(result);
      setForm(clinicalFormFromDoctor(result));
      setNotFound(false);
    } catch (err) {
      setDoctor(null);
      setNotFound(true);
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDoctor();
  }, [loadDoctor]);

  useEffect(() => {
    const loadDepartments = async () => {
      try {
        const result = await hospitalDepartmentApi.list({ limit: 100 });
        setDepartments(result.data);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Something went wrong');
      }
    };
    void loadDepartments();
  }, []);

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!doctor) return;

    const result = clinicalFormToPayload(form);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }

    setSaving(true);
    try {
      const updated = await hospitalDoctorApi.update(doctor.id, result.payload);
      setDoctor(updated);
      setForm(clinicalFormFromDoctor(updated));
      setEditing(false);
      toast.success('Clinical profile updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async () => {
    if (!doctor) return;
    setDeactivating(true);
    try {
      await hospitalDoctorApi.remove(doctor.id);
      toast.success('Doctor deactivated');
      setConfirmDeactivate(false);
      await loadDoctor();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setDeactivating(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-5xl pb-6">
        <Loader embedded label="Loading doctor profile..." />
      </div>
    );
  }

  if (notFound || !doctor) {
    return (
      <div className="mx-auto w-full max-w-5xl pb-6">
        <EmptyState
          icon="fa-user-doctor"
          title="Doctor not found"
          description="This clinical profile may have been removed, or it belongs to another organization."
          actionLabel="Back to doctors"
          onAction={() => navigate('/hospital/doctors')}
        />
      </div>
    );
  }

  const identity = doctorIdentity(doctor);
  const publicUrl = buildPublicDoctorUrl(doctor.id);
  const qualifications = doctor.qualifications ?? [];
  const languages = doctor.languages ?? [];
  const shareWhatsAppUrl = `https://wa.me/?text=${encodeURIComponent(
    `View Dr. ${identity.name}'s profile & consultation timings: ${publicUrl}`
  )}`;

  const handleCopyPublicLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
    } catch {
      const input = document.createElement('input');
      input.value = publicUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    setLinkCopied(true);
    toast.success('Public profile link copied');
    window.setTimeout(() => setLinkCopied(false), 2000);
  };

  return (
    <div className="mx-auto w-full max-w-5xl pb-6">
      <PageHeader
        title={identity.name}
        subtitle={doctor.specialization || 'No specialization set'}
        icon="fa-solid fa-user-doctor"
        breadcrumbs={[
          { label: 'Hospital', href: '/hospital/dashboard' },
          { label: 'Doctors', href: '/hospital/doctors' },
          { label: identity.name },
        ]}
        actions={
          <>
            {doctor.is_active && (
              <a
                href={publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-primary/30 bg-primary-50/70 hover:bg-primary-100/70 text-xs font-semibold text-primary-800 cursor-pointer"
              >
                <i className="fa-solid fa-arrow-up-right-from-square text-[10px]" aria-hidden="true" />
                <span>Public profile</span>
              </a>
            )}
            <Link
              to={`/hospital/doctors/${doctor.id}/schedule`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-neutral-200 bg-white hover:bg-neutral-50 text-xs font-semibold text-neutral-700 cursor-pointer"
            >
              <i className="fa-solid fa-calendar-days text-[11px]" aria-hidden="true" />
              <span>Schedule &amp; leave</span>
            </Link>
            {doctor.is_active && (
              <button
                type="button"
                onClick={() => setConfirmDeactivate(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-800 cursor-pointer"
              >
                <i className="fa-solid fa-power-off text-[11px]" aria-hidden="true" />
                <span>Deactivate</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (editing) setForm(clinicalFormFromDoctor(doctor));
                setEditing(!editing);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold shadow-2xs cursor-pointer"
            >
              <i
                className={`fa-solid ${editing ? 'fa-xmark' : 'fa-pen'} text-[11px]`}
                aria-hidden="true"
              />
              <span>{editing ? 'Cancel edit' : 'Edit clinical profile'}</span>
            </button>
          </>
        }
      />

      {/* Identity -- owned by the linked user account, never editable here. */}
      <section className="rounded-2xl border border-neutral-200/80 bg-white shadow-2xs overflow-hidden mb-4">
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
          {identity.image ? (
            <img
              src={identity.image}
              alt=""
              className="h-16 w-16 rounded-full object-cover border border-neutral-200 shrink-0"
            />
          ) : (
            <span
              className="h-16 w-16 rounded-full bg-primary-50 text-primary border border-primary-100 flex items-center justify-center text-lg font-bold shrink-0"
              aria-hidden="true"
            >
              {initialsOf(identity.name)}
            </span>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-neutral-900 truncate">{identity.name}</h2>
              <StatusBadge status={doctor.is_active ? 'active' : 'inactive'} />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-600">
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <i className="fa-solid fa-envelope text-[10px] text-neutral-400" aria-hidden="true" />
                <span className="truncate">{identity.email || 'No e-mail on file'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="fa-solid fa-phone text-[10px] text-neutral-400" aria-hidden="true" />
                <span>{identity.phone || 'No phone on file'}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <i className="fa-solid fa-sitemap text-[10px] text-neutral-400" aria-hidden="true" />
                <span>{identity.departmentName || 'Unassigned'}</span>
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-neutral-400">
              Identity comes from the linked staff account. Change a name, e-mail or phone in user
              management, not here.
            </p>
          </div>

          <div className="sm:text-right shrink-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
              Registration no
            </p>
            <p className="font-mono text-sm font-semibold text-neutral-900">
              {doctor.registration_no || '—'}
            </p>
            <p className="mt-1 text-[11px] text-neutral-400">
              Registered {formatDate(doctor.created_at)}
            </p>
          </div>
        </div>

        {doctor.is_active && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 bg-neutral-50/80 px-4 py-2 sm:px-5">
            <div className="flex min-w-0 flex-1 items-center gap-2 text-xs">
              <i className="fa-solid fa-globe text-[11px] text-primary shrink-0" aria-hidden="true" />
              <span className="shrink-0 font-semibold text-neutral-700">Public link:</span>
              <code className="truncate rounded bg-white px-2 py-0.5 font-mono text-[11px] text-neutral-600 border border-neutral-200">
                {publicUrl}
              </code>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleCopyPublicLink()}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-neutral-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100"
              >
                <i
                  className={`fa-solid ${linkCopied ? 'fa-check text-emerald-600' : 'fa-copy'} text-[10px]`}
                  aria-hidden="true"
                />
                <span>{linkCopied ? 'Copied!' : 'Copy'}</span>
              </button>
              <a
                href={shareWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100"
              >
                <i className="fa-brands fa-whatsapp text-[11px]" aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
              <a
                href={publicUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-primary-50"
              >
                <i className="fa-solid fa-arrow-up-right-from-square text-[10px]" aria-hidden="true" />
                <span>Open</span>
              </a>
            </div>
          </div>
        )}
      </section>

      {editing ? (
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-neutral-200/80 bg-white shadow-2xs p-4 sm:p-5"
        >
          <h3 className="text-sm font-bold text-neutral-900 mb-1">Clinical profile</h3>
          <p className="text-xs text-neutral-500 mb-4">
            Only clinical fields are editable. The doctor&apos;s identity stays with the linked user
            account.
          </p>

          <ClinicalProfileFields
            value={form}
            onChange={setForm}
            departments={departments}
            idPrefix="doctor-edit"
            disabled={saving}
          />

          <div className="flex items-center justify-end gap-2 mt-5 pt-4 border-t border-neutral-100">
            <button
              type="button"
              onClick={() => {
                setForm(clinicalFormFromDoctor(doctor));
                setEditing(false);
              }}
              disabled={saving}
              className="px-3.5 py-2 text-xs font-semibold text-neutral-700 hover:bg-neutral-100 rounded-lg cursor-pointer disabled:opacity-50"
            >
              Discard changes
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary hover:bg-primary-dark text-white text-xs font-semibold shadow-2xs cursor-pointer disabled:opacity-50"
            >
              {saving && <i className="fa-solid fa-circle-notch fa-spin" aria-hidden="true" />}
              <span>Save clinical profile</span>
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
            <StatTile
              variant="compact"
              label="Consultation"
              value={formatMoney(doctor.consultation_fee)}
              icon="fa-indian-rupee-sign"
            />
            <StatTile
              variant="compact"
              label="Follow-up"
              value={formatMoney(doctor.follow_up_fee)}
              icon="fa-rotate-left"
            />
            <StatTile
              variant="compact"
              label="Follow-up window"
              value={`${doctor.follow_up_window_days ?? 0} days`}
              icon="fa-calendar-check"
            />
            <StatTile
              variant="compact"
              label="Slot length"
              value={doctor.default_slot_minutes == null ? '—' : `${doctor.default_slot_minutes} min`}
              icon="fa-stopwatch"
            />
            <StatTile
              variant="compact"
              label="Experience"
              value={doctor.experience_years == null ? '—' : `${doctor.experience_years} yrs`}
              icon="fa-award"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-2xl border border-neutral-200/80 bg-white shadow-2xs p-4">
              <h3 className="text-sm font-bold text-neutral-900 mb-3">Qualifications</h3>
              {qualifications.length === 0 ? (
                <p className="text-xs text-neutral-500">No qualifications recorded.</p>
              ) : (
                <ul className="space-y-2">
                  {qualifications.map((qualification, index) => (
                    <li key={index} className="flex items-start gap-2.5">
                      <i
                        className="fa-solid fa-graduation-cap text-[11px] text-primary mt-1"
                        aria-hidden="true"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-neutral-900">
                          {qualification.degree}
                        </span>
                        <span className="block text-[11px] text-neutral-500">
                          {[qualification.institution, qualification.year]
                            .filter(Boolean)
                            .join(' · ') || 'No institution recorded'}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <h3 className="text-sm font-bold text-neutral-900 mt-5 mb-2">Languages</h3>
              {languages.length === 0 ? (
                <p className="text-xs text-neutral-500">No languages recorded.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {languages.map((language) => (
                    <span
                      key={language}
                      className="inline-flex items-center rounded-full border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] font-medium text-neutral-700"
                    >
                      {language}
                    </span>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-neutral-200/80 bg-white shadow-2xs p-4">
              <h3 className="text-sm font-bold text-neutral-900 mb-3">Profile</h3>
              {doctor.bio ? (
                <p className="text-xs leading-relaxed text-neutral-700 whitespace-pre-line">
                  {doctor.bio}
                </p>
              ) : (
                <p className="text-xs text-neutral-500">No bio written yet.</p>
              )}

              <div className="mt-5 pt-4 border-t border-neutral-100">
                <Link
                  to={`/hospital/doctors/${doctor.id}/schedule`}
                  className="inline-flex items-center gap-2 text-xs font-semibold text-primary hover:underline"
                >
                  <i className="fa-solid fa-calendar-days text-[11px]" aria-hidden="true" />
                  <span>Manage weekly availability, leave and slots</span>
                  <i className="fa-solid fa-arrow-right text-[10px]" aria-hidden="true" />
                </Link>
              </div>
            </section>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmDeactivate}
        title="Deactivate this doctor?"
        message="The clinical profile stays on record but the doctor stops appearing for new appointments. The staff account itself is untouched."
        confirmLabel="Deactivate"
        variant="warning"
        loading={deactivating}
        onConfirm={() => void handleDeactivate()}
        onCancel={() => setConfirmDeactivate(false)}
      />
    </div>
  );
}
