import { BadRequestException, Body, ConflictException, Controller, Delete, Get, NotFoundException, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma, Role, SlotStatus } from '@prisma/client';
import { DateTime } from 'luxon';
import { isUUID } from 'class-validator';
import { AuthRequest, Protected } from '../auth/auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { AvailabilityDto, CreateSlotDto, GenerateSlotsDto } from './slots.dto';

@ApiTags('Availability and slots')
@Controller()
export class SlotsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('availability/provider/:providerId')
  listAvailability(@Param('providerId', ParseUUIDPipe) providerId: string) {
    return this.prisma.availability.findMany({ where: { providerId, isActive: true }, orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] });
  }

  @Post('availability') @ApiBearerAuth() @Protected(Role.PROVIDER)
  async addAvailability(@Req() request: AuthRequest, @Body() dto: AvailabilityDto) {
    if (dto.endTime <= dto.startTime) throw new BadRequestException('End time must be after start time');
    const provider = await this.ownedProvider(request);
    const overlapping = await this.prisma.availability.findFirst({ where: { providerId: provider.id, dayOfWeek: dto.dayOfWeek, isActive: true, startTime: { lt: dto.endTime }, endTime: { gt: dto.startTime } } });
    if (overlapping) throw new ConflictException('These working hours overlap an existing window');
    return this.prisma.availability.create({ data: { ...dto, providerId: provider.id } });
  }

  @Delete('availability/:id') @ApiBearerAuth() @Protected(Role.PROVIDER)
  async removeAvailability(@Req() request: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    const item = await this.prisma.availability.findFirst({ where: { id, provider: { userId: request.user.id } } });
    if (!item) throw new NotFoundException('Availability not found');
    await this.prisma.availability.update({ where: { id }, data: { isActive: false } });
    return { success: true };
  }

  @Get('slots')
  async list(@Query('providerId') providerId: string, @Query('serviceId') serviceId: string, @Query('date') date?: string) {
    if (!providerId || !serviceId) throw new BadRequestException('providerId and serviceId are required');
    if (!isUUID(providerId) || !isUUID(serviceId)) throw new BadRequestException('providerId and serviceId must be UUIDs');
    const where: Prisma.SlotWhereInput = { providerId, serviceId, status: SlotStatus.AVAILABLE, startTime: { gt: new Date() }, provider: { isPublished: true }, service: { isActive: true } };
    if (date) {
      const provider = await this.prisma.providerProfile.findFirst({ where: { id: providerId, isPublished: true }, select: { timezone: true } });
      if (!provider) throw new NotFoundException('Provider not found');
      const day = DateTime.fromISO(date, { zone: provider.timezone });
      if (!day.isValid || day.toISODate() !== date) throw new BadRequestException('Use a valid date in YYYY-MM-DD format');
      where.startTime = { gte: day.startOf('day').toUTC().toJSDate(), lt: day.plus({ days: 1 }).startOf('day').toUTC().toJSDate(), gt: new Date() };
    }
    return this.prisma.slot.findMany({ where, select: { id: true, startTime: true, endTime: true, serviceId: true, providerId: true }, orderBy: { startTime: 'asc' }, take: 100 });
  }

  @Post('slots') @ApiBearerAuth() @Protected(Role.PROVIDER)
  async create(@Req() request: AuthRequest, @Body() dto: CreateSlotDto) {
    const provider = await this.ownedProvider(request);
    const service = await this.prisma.service.findFirst({ where: { id: dto.serviceId, providerId: provider.id, isActive: true } });
    if (!service) throw new NotFoundException('Service not found');
    const start = DateTime.fromISO(dto.startTime, { setZone: true });
    if (!start.isValid || start.toMillis() < Date.now()) throw new BadRequestException('Start time must be in the future');
    try { return await this.prisma.slot.create({ data: { providerId: provider.id, serviceId: service.id, startTime: start.toUTC().toJSDate(), endTime: start.plus({ minutes: service.durationMinutes }).toUTC().toJSDate() } }); }
    catch (error) { this.rethrowOverlap(error); }
  }

  @Post('slots/generate') @ApiBearerAuth() @Protected(Role.PROVIDER)
  async generate(@Req() request: AuthRequest, @Body() dto: GenerateSlotsDto) {
    const provider = await this.ownedProvider(request);
    const service = await this.prisma.service.findFirst({ where: { id: dto.serviceId, providerId: provider.id, isActive: true } });
    if (!service) throw new NotFoundException('Service not found');
    const day = DateTime.fromISO(dto.date, { zone: provider.timezone });
    if (!day.isValid || day.toISODate() !== dto.date) throw new BadRequestException('Use a valid date in YYYY-MM-DD format');
    if (day.endOf('day').toMillis() < Date.now() || day.diffNow('days').days > 90) throw new BadRequestException('Choose a date within the next 90 days');
    const windows = await this.prisma.availability.findMany({ where: { providerId: provider.id, dayOfWeek: day.weekday % 7, isActive: true } });
    if (!windows.length) throw new BadRequestException('No working hours are set for this day');
    const data: Prisma.SlotCreateManyInput[] = [];
    for (const window of windows) {
      let cursor = DateTime.fromISO(`${dto.date}T${window.startTime}`, { zone: provider.timezone });
      const end = DateTime.fromISO(`${dto.date}T${window.endTime}`, { zone: provider.timezone });
      while (cursor.plus({ minutes: service.durationMinutes }) <= end) {
        const next = cursor.plus({ minutes: service.durationMinutes });
        if (cursor.toMillis() > Date.now()) data.push({ providerId: provider.id, serviceId: service.id, startTime: cursor.toUTC().toJSDate(), endTime: next.toUTC().toJSDate() });
        cursor = next;
      }
    }
    if (!data.length) return { created: 0, attempted: 0 };
    try {
      const result = await this.prisma.slot.createMany({ data, skipDuplicates: true });
      return { created: result.count, attempted: data.length };
    } catch (error) { this.rethrowOverlap(error); }
  }

  @Post('slots/:id/block') @ApiBearerAuth() @Protected(Role.PROVIDER)
  async block(@Req() request: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    const result = await this.prisma.slot.updateMany({ where: { id, provider: { userId: request.user.id }, status: SlotStatus.AVAILABLE }, data: { status: SlotStatus.BLOCKED } });
    if (!result.count) throw new ConflictException('Only your available slots can be blocked');
    return { success: true };
  }

  @Post('slots/:id/unblock') @ApiBearerAuth() @Protected(Role.PROVIDER)
  async unblock(@Req() request: AuthRequest, @Param('id', ParseUUIDPipe) id: string) {
    const result = await this.prisma.slot.updateMany({ where: { id, provider: { userId: request.user.id }, status: SlotStatus.BLOCKED, startTime: { gt: new Date() } }, data: { status: SlotStatus.AVAILABLE } });
    if (!result.count) throw new ConflictException('Only your upcoming blocked slots can be reopened');
    return { success: true };
  }

  private async ownedProvider(request: AuthRequest) {
    const provider = await this.prisma.providerProfile.findUnique({ where: { userId: request.user.id } });
    if (!provider) throw new NotFoundException('Create your provider profile first');
    return provider;
  }

  private rethrowOverlap(error: unknown): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && (['P2002', 'P2004', 'P2010'].includes(error.code) || error.meta?.code === '23P01')) {
      throw new ConflictException('This time overlaps an existing slot');
    }
    if (error instanceof Prisma.PrismaClientUnknownRequestError && /23P01|Slot_no_overlap|exclusion constraint/i.test(error.message)) {
      throw new ConflictException('This time overlaps an existing slot');
    }
    throw error;
  }
}
