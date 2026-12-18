import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BookingStatus, Prisma, Role, SlotStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser } from '../auth/auth.guard';
import { CreateBookingDto } from './bookings.dto';

const bookingInclude = { service: { select: { id: true, name: true, durationMinutes: true } }, provider: { select: { id: true, businessName: true, city: true, timezone: true } }, slot: { select: { id: true, startTime: true, endTime: true } } } as const;

@Injectable()
export class BookingsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(user: AuthUser, dto: CreateBookingDto, key: string) {
    if (user.role !== Role.CUSTOMER) throw new ForbiddenException('Only customer accounts can make bookings');
    if (typeof key !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)) throw new BadRequestException('Idempotency-Key must be a UUID');
    try {
      return await this.prisma.$transaction(async (tx) => {
        const previous = await tx.booking.findUnique({ where: { idempotencyKey: key }, include: bookingInclude });
        if (previous) return this.validateRetry(previous, user, dto);

        // The row lock serializes every competing request for this slot.
        const locked = await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM "Slot" WHERE id = ${dto.slotId}::uuid FOR UPDATE`;
        if (!locked.length) throw new NotFoundException('Slot not found');

        // Recheck after waiting on the lock: another request may have used this key.
        const afterLock = await tx.booking.findUnique({ where: { idempotencyKey: key }, include: bookingInclude });
        if (afterLock) return this.validateRetry(afterLock, user, dto);

        const slot = await tx.slot.findUniqueOrThrow({ where: { id: dto.slotId }, include: { service: true, provider: true } });
        if (slot.status !== SlotStatus.AVAILABLE) throw new ConflictException({ error: 'SLOT_ALREADY_BOOKED', message: 'This time is no longer available. Choose another slot.' });
        if (slot.startTime <= new Date()) throw new ConflictException({ error: 'SLOT_EXPIRED', message: 'This appointment time has passed.' });
        if (!slot.service.isActive || !slot.provider.isPublished) throw new ConflictException({ error: 'SERVICE_UNAVAILABLE', message: 'This appointment is currently unavailable.' });

        const booking = await tx.booking.create({ data: {
          customerId: user.id, providerId: slot.providerId, serviceId: slot.serviceId,
          slotId: slot.id, amountPaise: slot.service.pricePaise, notes: dto.notes,
          idempotencyKey: key, status: BookingStatus.CONFIRMED,
        }, include: bookingInclude });
        await tx.slot.update({ where: { id: slot.id }, data: { status: SlotStatus.BOOKED } });
        return booking;
      }, { maxWait: 30000, timeout: 30000 });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const previous = await this.prisma.booking.findUnique({ where: { idempotencyKey: key }, include: bookingInclude });
        if (previous) return this.validateRetry(previous, user, dto);
        throw new ConflictException({ error: 'SLOT_ALREADY_BOOKED', message: 'This time is no longer available. Choose another slot.' });
      }
      throw error;
    }
  }

  async mine(user: AuthUser) {
    return this.prisma.booking.findMany({ where: { customerId: user.id }, include: bookingInclude, orderBy: { createdAt: 'desc' }, take: 100 });
  }

  async providerBookings(user: AuthUser) {
    if (user.role !== Role.PROVIDER) throw new ForbiddenException();
    return this.prisma.booking.findMany({ where: { provider: { userId: user.id } }, include: { ...bookingInclude, customer: { select: { id: true, firstName: true, lastName: true } } }, orderBy: { createdAt: 'desc' }, take: 100 });
  }

  async cancel(user: AuthUser, id: string) {
    const existing = await this.prisma.booking.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Booking not found');
    if (existing.customerId !== user.id && !(user.role === Role.PROVIDER && await this.prisma.providerProfile.findFirst({ where: { id: existing.providerId, userId: user.id } }))) throw new ForbiddenException('You cannot cancel this booking');
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "Slot" WHERE id = ${existing.slotId}::uuid FOR UPDATE`;
      const booking = await tx.booking.findUniqueOrThrow({ where: { id }, include: bookingInclude });
      if (booking.status !== BookingStatus.CONFIRMED) throw new ConflictException('Only confirmed bookings can be cancelled');
      if (booking.slot.startTime.getTime() - Date.now() < 2 * 60 * 60 * 1000) throw new ConflictException('Appointments must be cancelled at least two hours in advance');
      const result = await tx.booking.update({ where: { id }, data: { status: BookingStatus.CANCELLED }, include: bookingInclude });
      await tx.slot.update({ where: { id: booking.slotId }, data: { status: SlotStatus.AVAILABLE } });
      return result;
    }, { maxWait: 30000, timeout: 30000 });
  }

  private validateRetry<T extends { customerId: string; slotId: string }>(booking: T, user: AuthUser, dto: CreateBookingDto): T {
    if (booking.customerId !== user.id || booking.slotId !== dto.slotId) throw new ConflictException({ error: 'IDEMPOTENCY_KEY_REUSED', message: 'Use a new request key for a different booking.' });
    return booking;
  }
}
