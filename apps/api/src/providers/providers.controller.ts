import { Body, ConflictException, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma, Role } from '@prisma/client';
import { AuthRequest, Protected } from '../auth/auth.guard';
import { CacheService } from '../cache/cache.service';
import { PrismaService } from '../prisma/prisma.service';
import { ProviderDto, UpdateProviderDto } from './providers.dto';

const publicSelect = { id: true, businessName: true, specialty: true, bio: true, city: true, address: true, timezone: true, services: { where: { isActive: true }, select: { id: true, name: true, description: true, durationMinutes: true, pricePaise: true } } } as const;
const PROVIDER_CACHE_TTL_SECONDS = 60;
const providerCacheKey = (id: string) => `provider:${id}`;

@ApiTags('Providers')
@Controller('providers')
export class ProvidersController {
  constructor(private readonly prisma: PrismaService, private readonly cache: CacheService) {}

  @Get()
  async list(@Query('city') city?: string, @Query('specialty') specialty?: string, @Query('q') q?: string, @Query('page') page = '1') {
    const pageNumber = Math.max(1, Math.min(10000, Number(page) || 1));
    const where: Prisma.ProviderProfileWhereInput = { isPublished: true };
    if (city) where.city = { contains: city.slice(0, 80), mode: 'insensitive' };
    if (specialty) where.specialty = { contains: specialty.slice(0, 60), mode: 'insensitive' };
    if (q) where.OR = [{ businessName: { contains: q.slice(0, 80), mode: 'insensitive' } }, { specialty: { contains: q.slice(0, 80), mode: 'insensitive' } }];
    const [items, total] = await this.prisma.$transaction([
      this.prisma.providerProfile.findMany({ where, select: publicSelect, orderBy: { createdAt: 'desc' }, skip: (pageNumber - 1) * 12, take: 12 }),
      this.prisma.providerProfile.count({ where }),
    ]);
    return { items, page: pageNumber, total, pages: Math.ceil(total / 12) };
  }

  @Get('mine') @ApiBearerAuth() @Protected(Role.PROVIDER)
  async mine(@Req() request: AuthRequest) {
    return this.prisma.providerProfile.findUnique({ where: { userId: request.user.id }, include: { services: true, availability: true } });
  }

  @Get(':id')
  async one(@Param('id', ParseUUIDPipe) id: string) {
    const cacheKey = providerCacheKey(id);
    const cached = await this.cache.get<Record<string, unknown>>(cacheKey);
    if (cached) return cached;
    const provider = await this.prisma.providerProfile.findFirst({ where: { id, isPublished: true }, select: publicSelect });
    if (!provider) throw new NotFoundException('Provider not found');
    await this.cache.set(cacheKey, provider, PROVIDER_CACHE_TTL_SECONDS);
    return provider;
  }

  @Post() @ApiBearerAuth() @Protected(Role.PROVIDER)
  async create(@Req() request: AuthRequest, @Body() dto: ProviderDto) {
    try { return await this.prisma.providerProfile.create({ data: { ...dto, userId: request.user.id } }); }
    catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('You already have a provider profile');
      throw error;
    }
  }

  @Patch('mine') @ApiBearerAuth() @Protected(Role.PROVIDER)
  async update(@Req() request: AuthRequest, @Body() dto: UpdateProviderDto) {
    const existing = await this.prisma.providerProfile.findUnique({ where: { userId: request.user.id } });
    if (!existing) throw new NotFoundException('Create your provider profile first');
    const updated = await this.prisma.providerProfile.update({ where: { id: existing.id }, data: dto });
    await this.cache.del(providerCacheKey(existing.id));
    return updated;
  }
}
