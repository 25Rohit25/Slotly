import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { CacheService } from './cache/cache.service';
import { PrismaService } from './prisma/prisma.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService, private readonly cache: CacheService) {}
  @Get()
  async check() {
    await this.prisma.$queryRaw`SELECT 1`;
    const cache = await this.cache.status();
    return { status: 'ok', database: 'ok', cache, timestamp: new Date().toISOString() };
  }
}
