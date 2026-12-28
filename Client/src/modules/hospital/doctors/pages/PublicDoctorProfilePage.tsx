import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { addDays, format } from 'date-fns';
import Loader from '@shared/components/Loader';
import { Alert } from '@shared/components/ui/Alert';
import { Button } from '@shared/components/ui/Button';
import {
  buildPublicDoctorUrl,
  publicHospitalDoctorApi,
  type PublicDoctorProfile,
  type PublicDoctorScheduleItem,
  type PublicDoctorSlot,
} from '@shared/api/publicHospitalDoctorApi';
import {
  DAY_NAMES,
  DAY_SHORT_NAMES,
  formatMoney,
  formatTimeOfDay,
  initialsOf,
} from '@hospital/doctors/components/doctorFormat';
import { PublicBookingModal } from '@hospital/doctors/components/PublicBookingModal';

const MODE_LABELS: Record<'opd' | 'online' | 'both', { label: string; icon: string; tone: string }> = {
  opd: {
    label: 'In-Clinic',
    icon: 'fa-hospital',
    tone: 'bg-sky-50 text-sky-700 border-sky-200/80',
  },
  online: {
    label: 'Online Video',
    icon: 'fa-video',
    tone: 'bg-purple-50 text-purple-700 border-purple-200/80',
  },
  both: {
    label: 'In-Clinic & Online',
    icon: 'fa-stethoscope',
    tone: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  },
};

function formatDoctorDisplayName(rawName: string): string {
  const trimmed = rawName.trim();
  if (!trimmed) return 'Doctor';
  return /^dr\.?\s/i.test(trimmed) ? trimmed : `Dr. ${trimmed}`;
}

function formatSlotTimeIST(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(ms));
}

function getSlotHourIST(iso: string): number {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 9;
  const hourStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    hour12: false,
  }).format(new Date(ms));
  const parsed = Number(hourStr);
  return Number.isFinite(parsed) ? parsed % 24 : 9;
}

function sanitizePhoneForTel(phone: string | null): string | null {
  if (!phone) return null;
  const cleaned = phone.replace(/[^\d+]/g, '');
  return cleaned.length >= 7 ? cleaned : null;
}

function buildWhatsAppUrl(
  phone: string | null,
  doctorName: string,
  dateLabel?: string,
  slotLabel?: string
): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  const normalizedPhone =
    digits.length === 10 ? `91${digits}` : digits.length >= 11 ? digits : '';
  const slotPart = dateLabel && slotLabel ? ` for ${dateLabel} at ${slotLabel}` : '';
  const text = encodeURIComponent(
    `Hello, I would like to book an appointment with ${doctorName}${slotPart}.`
  );
  return normalizedPhone
    ? `https://wa.me/${normalizedPhone}?text=${text}`
    : `https://wa.me/?text=${text}`;
}

function groupScheduleByDay(
  items: PublicDoctorScheduleItem[]
): Map<number, PublicDoctorScheduleItem[]> {
  const grouped = new Map<number, PublicDoctorScheduleItem[]>();
  for (const item of items) {
    const existing = grouped.get(item.day_of_week) ?? [];
    existing.push(item);
    grouped.set(item.day_of_week, existing);
  }
  return grouped;
}

export default function PublicDoctorProfilePage() {
  const { id = '' } = useParams<{ id: string }>();

  const [profile, setProfile] = useState<PublicDoctorProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const dateChoices = useMemo(() => {
    const base = new Date();
    return Array.from({ length: 14 }, (_, offset) => {
      const date = addDays(base, offset);
      return {
        value: format(date, 'yyyy-MM-dd'),
        dayShort: offset === 0 ? 'Today' : offset === 1 ? 'Tmrw' : format(date, 'EEE'),
        dayNum: format(date, 'd MMM'),
        dayOfWeek: date.getDay(),
      };
    });
  }, []);

  const [selectedDate, setSelectedDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [slots, setSlots] = useState<PublicDoctorSlot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<PublicDoctorSlot | null>(null);
  const [expandedPeriods, setExpandedPeriods] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState(false);
  const [bookingSlot, setBookingSlot] = useState<PublicDoctorSlot | null>(null);
  const [slotNotice, setSlotNotice] = useState<string | null>(null);
  const slotPickerRef = useRef<HTMLElement>(null);
  const slotRequest = useRef(0);

  const loadProfile = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await publicHospitalDoctorApi.getProfile(id);
      setProfile(data);
    } catch (err) {
      setProfile(null);
      setError(err instanceof Error ? err.message : 'Doctor profile not found');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (!profile) return;
    const displayName = formatDoctorDisplayName(profile.name);
    const spec = profile.specialization ? ` — ${profile.specialization}` : '';
    document.title = `${displayName}${spec} | ${profile.hospital.name}`;
  }, [profile]);

  const loadSlots = useCallback(
    async (date: string) => {
      if (!id || !profile) return;
      // Only the latest request may fill the list when dates are tapped quickly.
      const request = ++slotRequest.current;
      setSlotsLoading(true);
      setSlotsError(null);
      setSlotNotice(null);
      setSelectedSlot(null);
      try {
        const result = await publicHospitalDoctorApi.getSlots(id, date);
        if (request === slotRequest.current) setSlots(result);
      } catch (err) {
        if (request !== slotRequest.current) return;
        setSlots([]);
        setSlotsError(err instanceof Error ? err.message : 'Could not load slots');
      } finally {
        if (request === slotRequest.current) setSlotsLoading(false);
      }
    },
    [id, profile]
  );

  useEffect(() => {
    void loadSlots(selectedDate);
  }, [selectedDate, loadSlots]);

  const showSlots = () =>
    slotPickerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const openBooking = () => {
    if (selectedSlot) setBookingSlot(selectedSlot);
    else showSlots();
  };

  const publicUrl = buildPublicDoctorUrl(id);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const input = document.createElement('input');
      input.value = publicUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleShare = async () => {
    if (!profile) return;
    const title = `${formatDoctorDisplayName(profile.name)} — ${profile.hospital.name}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title,
          text: `View profile & consultation timings for ${formatDoctorDisplayName(profile.name)} at ${profile.hospital.name}`,
          url: publicUrl,
        });
        return;
      } catch {
        // User cancelled or share unsupported — fall back to copy
      }
    }
    await handleCopyLink();
  };

  const scheduleByDay = useMemo(
    () => groupScheduleByDay(profile?.weekly_schedule ?? []),
    [profile?.weekly_schedule]
  );

  const availableModes = useMemo(() => {
    const modes = new Set((profile?.weekly_schedule ?? []).map((item) => item.consultation_mode));
    if (modes.has('both') || (modes.has('opd') && modes.has('online'))) return 'both';
    if (modes.has('online')) return 'online';
    if (modes.has('opd')) return 'opd';
    return null;
  }, [profile?.weekly_schedule]);

  const groupedSlots = useMemo(() => {
    const morning: PublicDoctorSlot[] = [];
    const afternoon: PublicDoctorSlot[] = [];
    const evening: PublicDoctorSlot[] = [];

    for (const slot of slots) {
      if (!slot.is_available) continue;
      const hour = getSlotHourIST(slot.start_at);
      if (hour < 12) morning.push(slot);
      else if (hour < 17) afternoon.push(slot);
      else evening.push(slot);
    }
    return {
      morning,
      afternoon,
      evening,
      totalAvailable: morning.length + afternoon.length + evening.length,
    };
  }, [slots]);

  const nextWorkingDay = useMemo(() => {
    if (scheduleByDay.size === 0) return null;
    for (const choice of dateChoices) {
      if (choice.value > selectedDate && scheduleByDay.has(choice.dayOfWeek)) {
        return choice;
      }
    }
    return null;
  }, [dateChoices, scheduleByDay, selectedDate]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
        <Loader label="Loading doctor profile..." embedded />
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-rose-50 text-rose-600">
            <i className="fa-solid fa-user-doctor text-xl" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">Doctor profile unavailable</h1>
          <p className="mt-2 text-sm text-slate-500">
            {error || 'This link may be outdated or the doctor is currently not accepting public bookings.'}
          </p>
        </div>
      </div>
    );
  }

  const displayName = formatDoctorDisplayName(profile.name);
  const degreeSummary = profile.qualifications
    .map((q) => q.degree)
    .filter(Boolean)
    .join(', ');
  const telHref = sanitizePhoneForTel(profile.hospital.phone);
  const selectedDateLabel = dateChoices.find((d) => d.value === selectedDate)?.dayNum ?? selectedDate;
  const selectedSlotLabel = selectedSlot ? formatSlotTimeIST(selectedSlot.start_at) : undefined;
  const whatsappHref = buildWhatsAppUrl(
    profile.hospital.phone,
    displayName,
    selectedSlot ? selectedDateLabel : undefined,
    selectedSlotLabel
  );

  return (
    <div className="min-h-screen bg-slate-50 pb-24 text-slate-900 lg:pb-12">
      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            {profile.hospital.profile_image ? (
              <img
                src={profile.hospital.profile_image}
                alt=""
                className="h-8 w-8 shrink-0 rounded-lg border border-slate-200 object-cover"
              />
            ) : (
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary"
                aria-hidden="true"
              >
                <i className="fa-solid fa-hospital text-sm" />
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-slate-900">{profile.hospital.name}</p>
              <p className="flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                <i className="fa-solid fa-circle-check text-[10px]" aria-hidden="true" />
                <span>Verified Medical Profile</span>
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              aria-label={copied ? 'Public profile link copied' : 'Copy public profile link'}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <i
                className={`fa-solid ${copied ? 'fa-check text-emerald-600' : 'fa-link'} text-[11px]`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">{copied ? 'Copied!' : 'Copy Link'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-primary-dark"
            >
              <i className="fa-solid fa-share-nodes text-[11px]" aria-hidden="true" />
              <span>Share</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 pt-5 sm:px-6">
        {/* Hero Summary Card */}
        <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
          <div className="bg-gradient-to-r from-primary-50/90 via-white to-sky-50/60 p-5 sm:p-6">
            <div className="flex flex-wrap items-start gap-4 sm:flex-nowrap sm:gap-5">
              {profile.profile_image ? (
                <img
                  src={profile.profile_image}
                  alt={displayName}
                  className="h-16 w-16 shrink-0 rounded-2xl border-2 border-white object-cover shadow-md sm:h-28 sm:w-28"
                />
              ) : (
                <div
                  className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-white bg-primary text-xl sm:text-2xl font-bold text-white shadow-md sm:h-28 sm:w-28"
                  aria-hidden="true"
                >
                  {initialsOf(profile.name)}
                </div>
              )}

              <div className="min-w-0 flex-1 space-y-2.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-xl font-extrabold tracking-tight text-slate-900 sm:text-2xl">
                      {displayName}
                    </h1>
                    <span
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80"
                      title="Active verified doctor"
                    >
                      <i className="fa-solid fa-circle-check text-[11px]" aria-hidden="true" />
                      <span>Verified</span>
                    </span>
                  </div>

                  {(degreeSummary || profile.specialization) && (
                    <p className="mt-1 text-sm font-medium text-slate-700">
                      {[profile.specialization, degreeSummary].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>

                {/* Quick Trust Pills */}
                <div className="flex flex-wrap items-center gap-2">
                  {profile.department_name && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
                      <i className="fa-solid fa-sitemap text-[10px] text-primary" aria-hidden="true" />
                      <span>{profile.department_name}</span>
                    </span>
                  )}

                  {profile.experience_years !== null && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
                      <i className="fa-solid fa-award text-[10px] text-amber-600" aria-hidden="true" />
                      <span>{profile.experience_years}+ yrs experience</span>
                    </span>
                  )}

                  {profile.registration_no && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700">
                      <i className="fa-solid fa-id-card text-[10px] text-sky-600" aria-hidden="true" />
                      <span>Reg: {profile.registration_no}</span>
                    </span>
                  )}

                  {availableModes && (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${MODE_LABELS[availableModes].tone}`}
                    >
                      <i
                        className={`fa-solid ${MODE_LABELS[availableModes].icon} text-[10px]`}
                        aria-hidden="true"
                      />
                      <span>{MODE_LABELS[availableModes].label}</span>
                    </span>
                  )}
                </div>

                {profile.languages.length > 0 && (
                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                    <i className="fa-solid fa-language text-slate-400" aria-hidden="true" />
                    <span className="font-medium text-slate-500">Speaks:</span>
                    <span>{profile.languages.join(', ')}</span>
                  </p>
                )}
              </div>

              {/* Quick Fee Box on Desktop */}
              <div className="w-full shrink-0 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-left shadow-2xs sm:w-auto sm:p-4 sm:min-w-[180px] sm:text-right">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Consultation Fee
                </p>
                <p className="mt-0.5 text-2xl font-extrabold text-primary">
                  {formatMoney(profile.consultation_fee)}
                </p>
                {profile.follow_up_window_days > 0 && (
                  <p className="mt-1 text-[11px] text-slate-500">
                    Follow-up {profile.follow_up_fee > 0 ? formatMoney(profile.follow_up_fee) : 'Free'} within{' '}
                    {profile.follow_up_window_days} days
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Key Highlights Bar; left out on a phone so the times come first */}
          <div className="hidden grid-cols-4 divide-x divide-slate-100 border-t border-slate-100 bg-white sm:grid">
            <div className="px-4 py-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Experience
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                {profile.experience_years === null ? 'Specialist' : `${profile.experience_years} Years`}
              </p>
            </div>
            <div className="px-4 py-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Session Duration
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                {profile.default_slot_minutes} min
              </p>
            </div>
            <div className="px-4 py-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Follow-Up Fee
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                {profile.follow_up_fee > 0 ? formatMoney(profile.follow_up_fee) : 'Free'}
              </p>
            </div>
            <div className="px-4 py-3 text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Follow-Up Window
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                {profile.follow_up_window_days > 0 ? `${profile.follow_up_window_days} Days` : 'Standard'}
              </p>
            </div>
          </div>
        </section>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left: Bio, Qualifications, Timings, Policies */}
          <div className="space-y-5 lg:col-span-7">
            {/* About */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <i className="fa-solid fa-user-doctor text-primary" aria-hidden="true" />
                <span>About {displayName}</span>
              </h2>
              {profile.bio ? (
                <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                  {profile.bio}
                </p>
              ) : (
                <p className="mt-3 text-sm text-slate-500">
                  {displayName} practices in{' '}
                  {profile.department_name || profile.specialization || 'clinical care'} at{' '}
                  {profile.hospital.name}.
                </p>
              )}
            </section>

            {/* Qualifications */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <i className="fa-solid fa-graduation-cap text-primary" aria-hidden="true" />
                <span>Education &amp; Qualifications</span>
              </h2>
              {profile.qualifications.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  Qualifications details are verified directly with {profile.hospital.name}.
                </p>
              ) : (
                <ol className="mt-4 space-y-3 border-l-2 border-primary-100 pl-4">
                  {profile.qualifications.map((q, idx) => (
                    <li key={`${q.degree}-${idx}`} className="relative">
                      <span
                        className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-primary"
                        aria-hidden="true"
                      />
                      <p className="text-sm font-bold text-slate-900">{q.degree}</p>
                      <p className="text-xs text-slate-500">
                        {[q.institution, q.year].filter(Boolean).join(' · ') || 'Verified credential'}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {/* Weekly OPD Timings */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <i className="fa-solid fa-clock text-primary" aria-hidden="true" />
                <span>Weekly Consultation Timings</span>
              </h2>

              {profile.weekly_schedule.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  Consultation timings are available on request. Please call the hospital desk to
                  confirm availability.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-100">
                  {DAY_NAMES.map((dayName, dayIndex) => {
                    const dayItems = scheduleByDay.get(dayIndex);
                    const isToday = new Date().getDay() === dayIndex;
                    return (
                      <div
                        key={dayName}
                        className={`flex flex-col gap-1 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between ${
                          isToday ? 'bg-primary-50/50' : ''
                        }`}
                      >
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="whitespace-nowrap font-semibold text-slate-800 sm:min-w-[132px]">
                            {DAY_SHORT_NAMES[dayIndex]}
                            <span className="hidden sm:inline"> ({dayName})</span>
                          </span>
                          {isToday && (
                            <span className="rounded bg-primary-100 px-1.5 py-0.5 text-[10px] font-bold text-primary-800">
                              Today
                            </span>
                          )}
                        </div>
                        {dayItems && dayItems.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                            {dayItems.map((slot) => (
                              <span
                                key={slot.id}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700"
                              >
                                <span>
                                  {formatTimeOfDay(slot.start_time)} – {formatTimeOfDay(slot.end_time)}
                                </span>
                                {slot.location && (
                                  <span className="text-slate-400">· {slot.location}</span>
                                )}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[11px] font-medium text-slate-400">Not available</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Policies & Hospital Contact */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <i className="fa-solid fa-circle-info text-primary" aria-hidden="true" />
                <span>Clinic &amp; Patient Policies</span>
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-3 text-xs text-slate-600 sm:grid-cols-2">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="font-bold text-slate-800">Hospital / Clinic</p>
                  <p className="mt-1">{profile.hospital.name}</p>
                  {profile.hospital.phone && (
                    <a
                      href={telHref ?? undefined}
                      className="mt-1 inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
                    >
                      <i className="fa-solid fa-phone text-[10px]" aria-hidden="true" />
                      <span>{profile.hospital.phone}</span>
                    </a>
                  )}
                  {profile.hospital.email && (
                    <p className="mt-1 truncate text-slate-500">{profile.hospital.email}</p>
                  )}
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="font-bold text-slate-800">Follow-up &amp; Rescheduling</p>
                  <p className="mt-1 leading-relaxed">
                    {profile.follow_up_window_days > 0
                      ? `Revisits within ${profile.follow_up_window_days} days qualify for the follow-up fee (${
                          profile.follow_up_fee > 0
                            ? formatMoney(profile.follow_up_fee)
                            : 'Free'
                        }).`
                      : 'Please arrive 10 minutes before your scheduled slot.'}
                  </p>
                  <p className="mt-1 text-slate-500">
                    Contact reception to reschedule or cancel an existing appointment.
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* Right: Sticky Live Slot Picker & Booking CTA */}
          <aside className="order-first lg:order-none lg:col-span-5">
            <div className="space-y-4 lg:sticky lg:top-20">
              <section ref={slotPickerRef} className="scroll-mt-16 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
                <div className="border-b border-slate-100 bg-primary-50/60 px-5 py-3.5">
                  <h2 className="text-sm font-bold text-slate-900">Book an Appointment</h2>
                  <p className="text-xs text-slate-600">
                    Pick a date and time, then add the patient details.
                  </p>
                </div>

                <div className="space-y-4 p-5">
                  {/* Two-week strip; swipes sideways */}
                  <div className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 max-sm:[scrollbar-width:none]">
                    {dateChoices.map((choice) => {
                      const isSelected = choice.value === selectedDate;
                      return (
                        <button
                          key={choice.value}
                          type="button"
                          onClick={() => setSelectedDate(choice.value)}
                          className={`flex min-w-[54px] shrink-0 cursor-pointer flex-col items-center rounded-lg border px-1 py-2 text-center transition ${
                            isSelected
                              ? 'border-primary bg-primary text-white shadow-xs'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-primary/50 hover:bg-primary-50/40'
                          }`}
                        >
                          <span className={`text-[10px] font-bold uppercase ${isSelected ? 'text-white/85' : 'text-slate-500'}`}>
                            {choice.dayShort}
                          </span>
                          <span className="mt-0.5 whitespace-nowrap text-xs font-bold">{choice.dayNum}</span>
                        </button>
                      );
                    })}
                  </div>

                  {slotNotice && <Alert tone="warning">{slotNotice}</Alert>}

                  {/* Slots Area */}
                  <div className="min-h-[120px]">
                    {slotsLoading ? (
                      <div className="flex h-28 items-center justify-center text-xs text-slate-500">
                        <i className="fa-solid fa-circle-notch fa-spin mr-2 text-primary" aria-hidden="true" />
                        <span>Checking live availability...</span>
                      </div>
                    ) : slotsError ? (
                      <p className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">{slotsError}</p>
                    ) : groupedSlots.totalAvailable === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center">
                        <i className="fa-regular fa-calendar-xmark text-lg text-slate-400" aria-hidden="true" />
                        <p className="mt-1.5 text-xs font-semibold text-slate-700">
                          No available slots on {selectedDateLabel}
                        </p>
                        {nextWorkingDay && (
                          <button
                            type="button"
                            onClick={() => setSelectedDate(nextWorkingDay.value)}
                            className="mt-2 inline-flex cursor-pointer items-center gap-1 rounded-lg bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary-700 hover:bg-primary-100"
                          >
                            <span>Check {nextWorkingDay.dayShort} ({nextWorkingDay.dayNum})</span>
                            <i className="fa-solid fa-arrow-right text-[10px]" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {(
                          [
                            { label: 'Morning', icon: 'fa-sun', items: groupedSlots.morning },
                            { label: 'Afternoon', icon: 'fa-cloud-sun', items: groupedSlots.afternoon },
                            { label: 'Evening', icon: 'fa-moon', items: groupedSlots.evening },
                          ] as const
                        )
                          .filter((group) => group.items.length > 0)
                          .map((group) => {
                            const isExpanded = Boolean(expandedPeriods[group.label]);
                            const visibleItems = isExpanded ? group.items : group.items.slice(0, 9);
                            const remaining = group.items.length - visibleItems.length;
                            return (
                              <div key={group.label}>
                                <div className="mb-1.5 flex items-center justify-between gap-2">
                                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                                    <i className={`fa-solid ${group.icon} text-[10px] text-amber-500`} aria-hidden="true" />
                                    <span>{group.label}</span>
                                    <span className="font-normal text-slate-400">
                                      ({group.items.length} slots)
                                    </span>
                                  </p>
                                  {group.items.length > 9 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedPeriods((prev) => ({
                                          ...prev,
                                          [group.label]: !isExpanded,
                                        }))
                                      }
                                      className="cursor-pointer text-[11px] font-semibold text-primary hover:underline"
                                    >
                                      {isExpanded ? 'Show less' : `Show all (+${remaining})`}
                                    </button>
                                  )}
                                </div>
                                <div className="grid grid-cols-3 gap-1.5">
                                  {visibleItems.map((slot) => {
                                    const active = selectedSlot?.start_at === slot.start_at;
                                    return (
                                      <button
                                        key={slot.start_at}
                                        type="button"
                                        onClick={() => setSelectedSlot(slot)}
                                        className={`min-h-10 cursor-pointer rounded-lg border px-1 text-xs font-semibold transition ${
                                          active
                                            ? 'border-primary bg-primary text-white shadow-xs'
                                            : 'border-slate-200 bg-white text-slate-700 hover:border-primary hover:bg-primary-50/40'
                                        }`}
                                      >
                                        {formatSlotTimeIST(slot.start_at)}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>

                  {selectedSlot && (
                    <div className="rounded-xl border border-primary-200 bg-primary-50/70 px-3 py-2 text-xs text-primary-900">
                      Selected: <strong>{selectedDateLabel}</strong> at{' '}
                      <strong>{selectedSlotLabel}</strong> ({selectedSlot.slot_minutes} min)
                    </div>
                  )}

                  {/* Primary Conversion CTAs */}
                  <div className="space-y-2 pt-1">
                    <Button size="lg" fullWidth disabled={!selectedSlot} onClick={openBooking}>
                      {selectedSlot ? `Book ${selectedDateLabel}, ${selectedSlotLabel}` : 'Choose a time to book'}
                    </Button>
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 transition hover:bg-slate-50"
                    >
                      <i className="fa-brands fa-whatsapp text-base text-emerald-600" aria-hidden="true" />
                      <span>Ask on WhatsApp</span>
                    </a>

                    {telHref && (
                      <a
                        href={`tel:${telHref}`}
                        className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-800 transition hover:bg-slate-50"
                      >
                        <i className="fa-solid fa-phone text-xs text-primary" aria-hidden="true" />
                        <span>Call Hospital ({profile.hospital.phone})</span>
                      </a>
                    )}
                  </div>

                  <p className="text-center text-[11px] text-slate-400">
                    Consultation fee payable at hospital · {formatMoney(profile.consultation_fee)}
                  </p>
                </div>
              </section>
            </div>
          </aside>
        </div>
      </main>

      {/* Mobile Sticky Bottom CTA Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-slate-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur lg:hidden">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Consultation
          </p>
          <p className="text-base font-extrabold text-primary">
            {formatMoney(profile.consultation_fee)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {telHref && (
            <a
              href={`tel:${telHref}`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700"
              aria-label="Call hospital"
            >
              <i className="fa-solid fa-phone text-sm" aria-hidden="true" />
            </a>
          )}
          <Button size="lg" onClick={openBooking}>
            {selectedSlotLabel ? `Book ${selectedSlotLabel}` : 'Book now'}
          </Button>
        </div>
      </div>

      <PublicBookingModal
        doctorId={id}
        doctorName={displayName}
        hospitalName={profile.hospital.name}
        feeLabel={formatMoney(profile.consultation_fee)}
        whenLabel={bookingSlot ? `${selectedDateLabel} at ${formatSlotTimeIST(bookingSlot.start_at)}` : ''}
        slot={bookingSlot}
        onClose={() => setBookingSlot(null)}
        onBooked={() => void loadSlots(selectedDate)}
        onSlotTaken={(message) => {
          setBookingSlot(null);
          void loadSlots(selectedDate).then(() => {
            setSlotNotice(message);
            showSlots();
          });
        }}
      />

      {/* Footer */}
      <footer className="mx-auto mt-10 max-w-6xl border-t border-slate-200 px-4 pt-5 text-center text-xs text-slate-400 sm:px-6">
        <p>
          Profile provided by <strong className="text-slate-600">{profile.hospital.name}</strong>.
          For medical emergencies, please contact emergency services immediately.
        </p>
      </footer>
    </div>
  );
}
