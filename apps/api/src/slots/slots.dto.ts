import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsInt, IsString, IsUUID, Matches, Max, Min } from 'class-validator';

export class AvailabilityDto {
  @ApiProperty({ description: '0 = Sunday, 6 = Saturday' }) @IsInt() @Min(0) @Max(6) dayOfWeek!: number;
  @ApiProperty({ example: '09:00' }) @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) startTime!: string;
  @ApiProperty({ example: '17:00' }) @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) endTime!: string;
}

export class GenerateSlotsDto {
  @ApiProperty() @IsUUID() serviceId!: string;
  @ApiProperty({ example: '2026-10-15' }) @Matches(/^\d{4}-\d{2}-\d{2}$/) date!: string;
}

export class CreateSlotDto {
  @ApiProperty() @IsUUID() serviceId!: string;
  @ApiProperty() @IsDateString() startTime!: string;
}
