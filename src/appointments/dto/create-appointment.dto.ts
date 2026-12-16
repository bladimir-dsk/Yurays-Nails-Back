import { StatusAppoinment } from '@/common/enums/statusAppoinment.enum';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateAppointmentDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(150)
  customerName: string;

  @ApiProperty()
  @IsString()
  @IsOptional()
  @MinLength(10)
  @MaxLength(15)
  customerPhone: string;

  @ApiProperty({ example: '2026-12-20' })
  @IsDate()
  @Type(() => Date)
  date: Date;

  @ApiProperty({ example: '10:30' })
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, {
    message: 'El formato de hora debe ser HH:mm (24 horas)',
  })
  time: string;

  @IsEnum(StatusAppoinment)
  @ApiProperty({ enum: StatusAppoinment })
  @IsOptional()
  status?: StatusAppoinment;

  @ApiProperty()
  @IsString()
  @IsOptional()
  @MaxLength(500)
  notes?: string;
}
