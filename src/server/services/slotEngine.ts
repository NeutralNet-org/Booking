import { prisma } from '../lib/prisma';
import {
  computeSpecialistSlotsForDate,
  BookableSlot,
  ExistingAppointmentInterval,
} from '../../shared/slotMath';
import { DEFAULT_WORKING_HOURS, DEFAULT_BREAK_TIMES } from '../../shared/industryPacks';
import { WeeklySchedule, BreakWindow } from '../../client/components/StaffRosterManager';

export interface SlotGenerationInput {
  venueId: string;
  serviceId: string;
  targetDate: string; // YYYY-MM-DD
  staffId?: string | null; // Specific staff ID or undefined / 'ANY'
  stepMinutes?: number;
}

export interface SlotGenerationResult {
  venueId: string;
  serviceId: string;
  targetDate: string;
  timezone: string;
  durationMin: number;
  bufferBeforeMin: number;
  bufferAfterMin: number;
  slotStrings: string[];
  slots: BookableSlot[];
}

export const SlotGenerationService = {
  async generateAvailableSlots(input: SlotGenerationInput): Promise<SlotGenerationResult> {
    const { venueId, serviceId, targetDate, staffId, stepMinutes = 30 } = input;

    const [venue, service] = await Promise.all([
      prisma.venue.findUnique({
        where: { id: venueId },
        select: { id: true, timezone: true },
      }),
      prisma.service.findFirst({
        where: { id: serviceId, venueId, isActive: true },
      }),
    ]);

    if (!venue) {
      throw new Error('Venue not found');
    }
    if (!service) {
      throw new Error('Service not found or inactive');
    }

    // Fetch eligible active staff for this service
    const specificStaffFilter =
      staffId && staffId !== 'ANY' ? { id: staffId } : {};

    let candidateStaff = await prisma.staff.findMany({
      where: {
        venueId,
        isActive: true,
        ...specificStaffFilter,
        assignedServices: {
          some: { serviceId },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    // Fallback: if no explicit StaffService rows were linked for this service, allow any active venue staff
    if (candidateStaff.length === 0) {
      candidateStaff = await prisma.staff.findMany({
        where: {
          venueId,
          isActive: true,
          ...specificStaffFilter,
        },
        orderBy: { createdAt: 'asc' },
      });
    }

    if (candidateStaff.length === 0) {
      return {
        venueId,
        serviceId,
        targetDate,
        timezone: venue.timezone,
        durationMin: service.durationMin,
        bufferBeforeMin: service.bufferBeforeMin,
        bufferAfterMin: service.bufferAfterMin,
        slotStrings: [],
        slots: [],
      };
    }

    const staffIds = candidateStaff.map((s) => s.id);

    // Fetch existing non-cancelled bookings on targetDate for these specialists
    const activeBookings = await prisma.booking.findMany({
      where: {
        venueId,
        date: targetDate,
        staffId: { in: staffIds },
        status: {
          in: ['PENDING_PAYMENT', 'PAYMENT_REVIEW', 'CONFIRMED', 'RESCHEDULED', 'COMPLETED'],
        },
      },
      include: {
        service: {
          select: {
            bufferBeforeMin: true,
            bufferAfterMin: true,
          },
        },
      },
    });

    const bookingsByStaff = new Map<string, ExistingAppointmentInterval[]>();
    for (const bk of activeBookings) {
      const list = bookingsByStaff.get(bk.staffId) || [];
      list.push({
        staffId: bk.staffId,
        startTime: bk.startTime,
        endTime: bk.endTime,
        bufferBeforeMin: bk.service?.bufferBeforeMin ?? 0,
        bufferAfterMin: bk.service?.bufferAfterMin ?? 0,
      });
      bookingsByStaff.set(bk.staffId, list);
    }

    // Merge slots across all eligible staff
    const slotMap = new Map<
      string,
      {
        startTime: string;
        endTime: string;
        staffList: { id: string; name: string }[];
      }
    >();

    for (const st of candidateStaff) {
      const workingHours = {
        ...(DEFAULT_WORKING_HOURS as WeeklySchedule),
        ...((st.workingHours as Partial<WeeklySchedule>) || {}),
      };
      const breakTimes = Array.isArray(st.breakTimes)
        ? (st.breakTimes as unknown as BreakWindow[])
        : DEFAULT_BREAK_TIMES;

      const staffSlots = computeSpecialistSlotsForDate({
        targetDate,
        workingHours,
        breakTimes,
        durationMin: service.durationMin,
        bufferBeforeMin: service.bufferBeforeMin,
        bufferAfterMin: service.bufferAfterMin,
        existingBookings: bookingsByStaff.get(st.id) || [],
        stepMinutes,
      });

      for (const sl of staffSlots) {
        const existing = slotMap.get(sl.startTime);
        if (existing) {
          existing.staffList.push({ id: st.id, name: st.name });
        } else {
          slotMap.set(sl.startTime, {
            startTime: sl.startTime,
            endTime: sl.endTime,
            staffList: [{ id: st.id, name: st.name }],
          });
        }
      }
    }

    const sortedSlotEntries = Array.from(slotMap.values()).sort((a, b) =>
      a.startTime.localeCompare(b.startTime)
    );

    const slots: BookableSlot[] = sortedSlotEntries.map((entry) => ({
      startTime: entry.startTime,
      endTime: entry.endTime,
      availableStaffIds: entry.staffList.map((s) => s.id),
      recommendedStaffId: entry.staffList[0].id,
      recommendedStaffName: entry.staffList[0].name,
    }));

    return {
      venueId,
      serviceId,
      targetDate,
      timezone: venue.timezone,
      durationMin: service.durationMin,
      bufferBeforeMin: service.bufferBeforeMin,
      bufferAfterMin: service.bufferAfterMin,
      slotStrings: slots.map((s) => s.startTime),
      slots,
    };
  },
};
