import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { HealthController } from './health.controller';
import { InfrastructureModule } from './infrastructure.module';
import { AuthModule } from './auth/auth.module';
import { ProvidersModule } from './providers/providers.module';
import { ServicesModule } from './services/services.module';
import { SlotsModule } from './slots/slots.module';
import { BookingsModule } from './bookings/bookings.module';

@Module({
  imports: [JwtModule.register({ global: true }), InfrastructureModule, AuthModule, ProvidersModule, ServicesModule, SlotsModule, BookingsModule],
  controllers: [HealthController],
})
export class AppModule {}
