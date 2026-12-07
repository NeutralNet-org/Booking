import React, { useState, useEffect } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  CalendarClock,
  CheckCircle2,
  Upload,
  Coffee,
  Users,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { DEFAULT_WORKING_HOURS, DEFAULT_BREAK_TIMES } from '../../shared/industryPacks';

export interface DayShift {
  isOpen: boolean;
  start: string;
  end: string;
}

export type WeeklySchedule = Record<
  'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday',
  DayShift
>;

export interface BreakWindow {
  start: string;
  end: string;
  label: string;
}

export interface StaffMemberItem {
  id: string;
  name: string;
  roleTitle: string;
  bio?: string | null;
  email?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  workingHours: WeeklySchedule;
  breakTimes: BreakWindow[];
  isActive: boolean;
  assignedServices?: {
    service: { id: string; name: string; durationMin: number; price: number };
  }[];
}

interface Props {
  venueId: string;
  services: { id: string; name: string }[];
  onRosterUpdated: () => void;
}

const DAYS_OF_WEEK: Array<keyof WeeklySchedule> = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

export const StaffRosterManager: React.FC<Props> = ({
  venueId,
  services,
  onRosterUpdated,
}) => {
  const [staffList, setStaffList] = useState<StaffMemberItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMemberItem | null>(null);
  const [name, setName] = useState('');
  const [roleTitle, setRoleTitle] = useState('Senior Specialist');
  const [bio, setBio] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarBase64, setAvatarBase64] = useState<string | null>(null);
  const [workingHours, setWorkingHours] = useState<WeeklySchedule>(
    DEFAULT_WORKING_HOURS as WeeklySchedule
  );
  const [breakTimes, setBreakTimes] = useState<BreakWindow[]>(DEFAULT_BREAK_TIMES);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const loadRoster = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ staff: StaffMemberItem[] }>(`/venues/${venueId}/staff`);
      setStaffList(res.staff);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load staff roster');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRoster();
  }, [venueId]);

  const openCreateModal = () => {
    setEditingStaff(null);
    setName('');
    setRoleTitle('Senior Specialist');
    setBio('');
    setEmail('');
    setPhone('');
    setAvatarUrl('');
    setAvatarBase64(null);
    setWorkingHours({ ...(DEFAULT_WORKING_HOURS as WeeklySchedule) });
    setBreakTimes([...DEFAULT_BREAK_TIMES]);
    setSelectedServiceIds(services.map((s) => s.id));
    setShowModal(true);
  };

  const openEditModal = (st: StaffMemberItem) => {
    setEditingStaff(st);
    setName(st.name);
    setRoleTitle(st.roleTitle);
    setBio(st.bio || '');
    setEmail(st.email || '');
    setPhone(st.phone || '');
    setAvatarUrl(st.avatarUrl || '');
    setAvatarBase64(null);
    setWorkingHours({
      ...(DEFAULT_WORKING_HOURS as WeeklySchedule),
      ...(st.workingHours || {}),
    });
    setBreakTimes(Array.isArray(st.breakTimes) ? st.breakTimes : [...DEFAULT_BREAK_TIMES]);
    setSelectedServiceIds(st.assignedServices?.map((a) => a.service.id) || []);
    setShowModal(true);
  };

  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAvatarBase64(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const updateDayShift = (day: keyof WeeklySchedule, patch: Partial<DayShift>) => {
    setWorkingHours((prev) => ({
      ...prev,
      [day]: {
        ...prev[day],
        ...patch,
      },
    }));
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        name,
        roleTitle,
        bio: bio || null,
        email: email || null,
        phone: phone || null,
        avatarUrl: avatarUrl || null,
        avatarBase64,
        workingHours,
        breakTimes,
        serviceIds: selectedServiceIds,
      };

      if (editingStaff) {
        await apiFetch(`/venues/${venueId}/staff/${editingStaff.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setFeedback(`Updated specialist "${name}" & weekly shift schedule.`);
      } else {
        await apiFetch(`/venues/${venueId}/staff`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setFeedback(`Added specialist "${name}" to venue roster.`);
      }

      setShowModal(false);
      await loadRoster();
      onRosterUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save specialist');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteStaff = async (staffId: string, staffName: string) => {
    try {
      await apiFetch(`/venues/${venueId}/staff/${staffId}`, {
        method: 'DELETE',
      });
      setFeedback(`Removed "${staffName}" from active roster.`);
      await loadRoster();
      onRosterUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete specialist');
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {feedback}
          </span>
          <button onClick={() => setFeedback(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">
          {error}
        </div>
      )}

      <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-brand-400" />
              Staff & Specialist Shift Roster ({staffList.length})
            </h3>
            <p className="text-xs text-slate-400">
              Manage resident artists, therapists, weekly working hours (Mon–Sun), break windows,
              and service assignments.
            </p>
          </div>
          <button
            onClick={openCreateModal}
            className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Specialist
          </button>
        </div>

        {loading ? (
          <div className="text-xs text-slate-400 py-4">Loading specialists...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {staffList.map((st) => {
              const openDays = DAYS_OF_WEEK.filter((d) => st.workingHours?.[d]?.isOpen).length;
              return (
                <div
                  key={st.id}
                  className="p-4 rounded-xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      {st.avatarUrl ? (
                        <img
                          src={st.avatarUrl}
                          alt={st.name}
                          className="w-12 h-12 rounded-full object-cover border border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-full bg-brand-600/20 text-brand-300 font-bold flex items-center justify-center shrink-0">
                          {st.name.charAt(0)}
                        </div>
                      )}
                      <div>
                        <div className="font-bold text-sm text-white">{st.name}</div>
                        <div className="text-xs text-brand-400">{st.roleTitle}</div>
                        <p className="text-xs text-slate-400 mt-1 line-clamp-2">{st.bio}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => openEditModal(st)}
                        className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800"
                        title="Edit Profile & Schedule"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteStaff(st.id, st.name)}
                        className="p-2 rounded-lg bg-slate-900 hover:bg-rose-950/60 text-rose-400 border border-slate-800"
                        title="Remove Specialist"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <span className="flex items-center gap-1">
                      <CalendarClock className="w-3.5 h-3.5 text-emerald-400" />
                      {openDays} active days/week
                    </span>
                    <span>
                      {st.assignedServices?.length || 0} assigned service
                      {(st.assignedServices?.length || 0) === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Specialist & Weekly Shift Scheduler Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/75 flex items-center justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-3xl w-full p-6 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">
                {editingStaff
                  ? `Configure Specialist & Schedule: ${editingStaff.name}`
                  : 'Add Specialist & Weekly Shift Roster'}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveStaff} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Sora Takahashi"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Specialty / Title</label>
                  <input
                    type="text"
                    required
                    value={roleTitle}
                    onChange={(e) => setRoleTitle(e.target.value)}
                    placeholder="Lead Fine-Line Artist"
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Specialist Bio</label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Avatar URL</label>
                  <input
                    type="text"
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Or Upload Avatar to Cloudinary
                  </label>
                  <label className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-950 border border-dashed border-slate-700 text-xs text-brand-300 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{avatarBase64 ? 'Avatar staged for upload' : 'Upload Portrait'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarFile}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Weekly Working Hours Scheduler */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                <div className="text-xs font-bold text-white flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-brand-400" />
                  Weekly Shift Roster (Monday – Sunday)
                </div>
                <div className="space-y-2">
                  {DAYS_OF_WEEK.map((day) => {
                    const shift = workingHours[day] || {
                      isOpen: false,
                      start: '09:00',
                      end: '18:00',
                    };
                    return (
                      <div
                        key={day}
                        className="flex flex-wrap items-center justify-between gap-2 py-1.5 border-b border-slate-900 last:border-0 text-xs"
                      >
                        <label className="flex items-center gap-2 w-32 capitalize text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={shift.isOpen}
                            onChange={(e) => updateDayShift(day, { isOpen: e.target.checked })}
                          />
                          <span className="font-medium">{day}</span>
                        </label>

                        {shift.isOpen ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="time"
                              value={shift.start}
                              onChange={(e) => updateDayShift(day, { start: e.target.value })}
                              className="px-2.5 py-1 rounded bg-slate-900 border border-slate-800 text-white text-xs"
                            />
                            <span className="text-slate-500">to</span>
                            <input
                              type="time"
                              value={shift.end}
                              onChange={(e) => updateDayShift(day, { end: e.target.value })}
                              className="px-2.5 py-1 rounded bg-slate-900 border border-slate-800 text-white text-xs"
                            />
                          </div>
                        ) : (
                          <span className="text-slate-500 italic">Off Day / Closed</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Daily Break Window */}
              <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white flex items-center gap-2">
                    <Coffee className="w-4 h-4 text-amber-400" />
                    Daily Lunch / Sanitization Break Window
                  </span>
                </div>
                {breakTimes.map((brk, idx) => (
                  <div key={idx} className="flex flex-wrap items-center gap-2 text-xs">
                    <input
                      type="text"
                      value={brk.label}
                      onChange={(e) => {
                        const next = [...breakTimes];
                        next[idx] = { ...brk, label: e.target.value };
                        setBreakTimes(next);
                      }}
                      className="px-2.5 py-1 rounded bg-slate-900 border border-slate-800 text-white flex-1"
                    />
                    <input
                      type="time"
                      value={brk.start}
                      onChange={(e) => {
                        const next = [...breakTimes];
                        next[idx] = { ...brk, start: e.target.value };
                        setBreakTimes(next);
                      }}
                      className="px-2.5 py-1 rounded bg-slate-900 border border-slate-800 text-white"
                    />
                    <span className="text-slate-500">to</span>
                    <input
                      type="time"
                      value={brk.end}
                      onChange={(e) => {
                        const next = [...breakTimes];
                        next[idx] = { ...brk, end: e.target.value };
                        setBreakTimes(next);
                      }}
                      className="px-2.5 py-1 rounded bg-slate-900 border border-slate-800 text-white"
                    />
                  </div>
                ))}
              </div>

              {/* Service-to-Staff Mapping */}
              <div>
                <label className="block text-xs text-slate-300 mb-1.5">
                  Assigned Services Provided by This Specialist ({selectedServiceIds.length})
                </label>
                <div className="flex flex-wrap gap-2">
                  {services.map((srv) => {
                    const checked = selectedServiceIds.includes(srv.id);
                    return (
                      <button
                        type="button"
                        key={srv.id}
                        onClick={() =>
                          setSelectedServiceIds((prev) =>
                            checked ? prev.filter((id) => id !== srv.id) : [...prev, srv.id]
                          )
                        }
                        className={`px-3 py-1.5 rounded-lg text-xs border transition ${
                          checked
                            ? 'bg-brand-600/20 border-brand-500 text-brand-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400'
                        }`}
                      >
                        {srv.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg bg-slate-800 text-slate-300 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-brand-600 hover:bg-brand-500 text-white text-xs font-semibold"
                >
                  {saving ? 'Saving...' : 'Save Specialist & Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
