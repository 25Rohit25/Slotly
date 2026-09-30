import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, IsTimeZone, MaxLength, MinLength } from 'class-validator';

export class ProviderDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(100) businessName!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(60) specialty!: string;
  @ApiProperty() @IsString() @MinLength(20) @MaxLength(1000) bio!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(80) city!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) address?: string;
  @ApiProperty({ example: 'Asia/Kolkata' }) @IsTimeZone() timezone!: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isPublished?: boolean;
}

export class UpdateProviderDto extends PartialType(ProviderDto) {}
