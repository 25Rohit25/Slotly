import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { AuthRequest, Protected } from '../auth/auth.guard';
import { CacheService } from '../cache/cache.service';
import { CreateBookingDto } from './bookings.dto';
import { BookingsService } from './bookings.service';

@ApiTags('Bookings')
@ApiBearerAuth()
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService, private readonly cache: CacheService) {}
  @Post() @Protected(Role.CUSTOMER) @ApiHeader({ name: 'Idempotency-Key', description: 'New UUID per booking intention; reuse on retry' })
  async create(@Req() request: AuthRequest, @Body() dto: CreateBookingDto, @Headers('idempotency-key') key = '') {
    await this.cache.limit(`rate:booking:${request.user.id}`, 20, 60);
    return this.bookings.create(request.user, dto, key);
  }
  @Get('mine') @Protected(Role.CUSTOMER)
  mine(@Req() request: AuthRequest) { return this.bookings.mine(request.user); }
  @Get('provider') @Protected(Role.PROVIDER)
  provider(@Req() request: AuthRequest) { return this.bookings.providerBookings(request.user); }
  @Patch(':id/cancel') @Protected(Role.CUSTOMER, Role.PROVIDER)
  cancel(@Req() request: AuthRequest, @Param('id', ParseUUIDPipe) id: string) { return this.bookings.cancel(request.user, id); }
}
