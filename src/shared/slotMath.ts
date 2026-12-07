import { WeeklySchedule, BreakWindow } from '../client/components/StaffRosterManager';

export interface TimeInterval {
  startMin: number;
  endMin: number;
}

export interface ExistingAppointmentInterval {
  staffId: string;
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  bufferBeforeMin?: number;
  bufferAfterMin?: number;
}

export interface BookableSlot {
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
  availableStaffIds: string[];
  recommendedStaffId: string;
  recommendedStaffName: string;
}

export function timeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr || 0);
  const m = Number(mStr || 0);
  return h * 60 + m;
}

export function minutesToTime(totalMin: number): string {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.floor(totalMin)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getDayOfWeekKey(
  dateStr: string
): 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday' {
  // Parse YYYY-MM-DD in UTC so day-of-week is deterministic across server timezones
  const [y, m, d] = dateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12, 0, 0));
  const dayIndex = utcDate.getUTCDay(); // 0 = Sunday .. 6 = Saturday
  const keys: Array<
    'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday'
  > = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  return keys[dayIndex];
}

export function intervalsOverlap(a: TimeInterval, b: TimeInterval): boolean {
  return a.startMin < b.endMin && b.startMin < a.endMin;
}

/**
 * Pure mathematical slot generator for a single specialist on a given targetDate.
 * Intersects:
 *  - Specialist's working hours on targetDate's weekday
 *  - Specialist's daily break windows
 *  - Service duration + bufferBeforeMin + bufferAfterMin
 *  - Existing non-cancelled bookings (including their buffers)
 */
export function computeSpecialistSlotsForDate(params: {
  targetDate: string;
  workingHours: Partial<WeeklySchedule>;
  breakTimes: BreakWindow[];
  durationMin: number;
  bufferBeforeMin: number;
  bufferAfterMin: number;
  existingBookings: ExistingAppointmentInterval[];
  stepMinutes?: number;
}): { startTime: string; endTime: string }[] {
  const {
    targetDate,
    workingHours,
    breakTimes,
    durationMin,
    bufferBeforeMin,
    bufferAfterMin,
    existingBookings,
    stepMinutes = 30,
  } = params;

  const weekday = getDayOfWeekKey(targetDate);
  const shift = workingHours?.[weekday];
  if (!shift || !shift.isOpen) {
    return [];
  }

  const shiftStartMin = timeToMinutes(shift.start);
  const shiftEndMin = timeToMinutes(shift.end);
  if (shiftEndMin <= shiftStartMin) {
    return [];
  }

  // Convert breaks to minute intervals
  const blockedIntervals: TimeInterval[] = (Array.isArray(breakTimes) ? breakTimes : [])
    .map((brk) => ({
      startMin: timeToMinutes(brk.start),
      endMin: timeToMinutes(brk.end),
    }))
    .filter((i) => i.endMin > i.startMin);

  // Convert existing bookings (plus their pre/post buffers) to blocked intervals
  for (const bk of existingBookings) {
    const bkStart = timeToMinutes(bk.startTime) - (bk.bufferBeforeMin || 0);
    const bkEnd = timeToMinutes(bk.endTime) + (bk.bufferAfterMin || 0);
    if (bkEnd > bkStart) {
      blockedIntervals.push({ startMin: bkStart, endMin: bkEnd });
    }
  }

  const validSlots: { startTime: string; endTime: string }[] = [];

  for (
    let candidateStart = shiftStartMin;
    candidateStart + durationMin <= shiftEndMin;
    candidateStart += stepMinutes
  ) {
    const candidateEnd = candidateStart + durationMin;

    // Effective occupied window including pre and post service buffers
    const effectiveOccupied: TimeInterval = {
      startMin: candidateStart - bufferBeforeMin,
      endMin: candidateEnd + bufferAfterMin,
    };

    // Ensure pre-buffer doesn't start before shift opens, and post-buffer doesn't exceed shift end
    // (Wait: allow first appointment of the day at shiftStartMin even if bufferBeforeMin > 0,
    //  as long as it doesn't collide with any break or booking)
    const hasCollision = blockedIntervals.some((blocked) =>
      intervalsOverlap(effectiveOccupied, blocked)
    );

    if (!hasCollision) {
      validSlots.push({
        startTime: minutesToTime(candidateStart),
        endTime: minutesToTime(candidateEnd),
      });
    }
  }

  return validSlots;
}
