import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class ServiceDto {
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(100) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @ApiProperty({ description: 'Appointment duration in minutes' }) @IsInt() @Min(15) @Max(480) durationMinutes!: number;
  @ApiProperty({ description: 'Price in paise, not rupees' }) @IsInt() @Min(0) @Max(10000000) pricePaise!: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class UpdateServiceDto extends PartialType(ServiceDto) {}
