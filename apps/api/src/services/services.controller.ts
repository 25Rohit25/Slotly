import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthRequest, Protected } from '../auth/auth.guard';
import { CacheService } from '../cache/cache.service';
import { PrismaService } from '../prisma/prisma.service';
import { ServiceDto, UpdateServiceDto } from './services.dto';

@ApiTags('Services')
@Controller('services')
export class ServicesController {
  constructor(private readonly prisma: PrismaService, private readonly cache: CacheService) {}
  @Get(':id')
  async one(@Param('id', ParseUUIDPipe) id: string) {
    const service = await this.prisma.service.findFirst({ where: { id, isActive: true, provider: { isPublished: true } }, include: { provider: { select: { id: true, businessName: true, city: true, timezone: true } } } });
    if (!service) throw new NotFoundException('Service not found');
    return service;
  }
  @Post() @ApiBearerAuth() @Protected(Role.PROVIDER)
  async create(@Req() request: AuthRequest, @Body() dto: ServiceDto) {
    const provider = await this.prisma.providerProfile.findUnique({ where: { userId: request.user.id } });
    if (!provider) throw new NotFoundException('Create your provider profile first');
    const created = await this.prisma.service.create({ data: { ...dto, providerId: provider.id } });
    await this.cache.del(`provider:${provider.id}`);
    return created;
  }
  @Patch(':id') @ApiBearerAuth() @Protected(Role.PROVIDER)
  async update(@Req() request: AuthRequest, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateServiceDto) {
    const service = await this.prisma.service.findFirst({ where: { id, provider: { userId: request.user.id } } });
    if (!service) throw new NotFoundException('Service not found');
    const updated = await this.prisma.service.update({ where: { id }, data: dto });
    await this.cache.del(`provider:${service.providerId}`);
    return updated;
  }
}
