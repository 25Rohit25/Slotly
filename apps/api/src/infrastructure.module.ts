import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma/prisma.service';
import { CacheService } from './cache/cache.service';
import { AuthGuard } from './auth/auth.guard';

@Global()
@Module({ providers: [PrismaService, CacheService, AuthGuard], exports: [PrismaService, CacheService, AuthGuard] })
export class InfrastructureModule {}
