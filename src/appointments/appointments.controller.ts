import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
} from '@nestjs/common';
import { AppointmentsService } from './appointments.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';
import { FilterAppointmentDto } from './dto/filter-appointment.dto';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { ActiveUser } from '@/common/decorators/active-user.decorator';
import { UserActiveInterface } from '@/common/interfaces/user-active.interface';
import { Auth } from '@/auth/decorators/auth.decorator';
import { Role } from '@/common/enums/rol.enum';
import { IsDateString } from 'class-validator';

class SlotsQueryDto {
  @IsDateString()
  date: string;
}

@Auth([Role.ADMIN, Role.EMPLEADO])
@ApiTags('appointments')
@ApiBearerAuth('jwt')
@Controller('appointments')
export class AppointmentsController {
  constructor(private readonly appointmentsService: AppointmentsService) {}

  @Post()
  create(
    @Body() createAppointmentDto: CreateAppointmentDto,
    @ActiveUser() user: UserActiveInterface,
  ) {
    return this.appointmentsService.create(createAppointmentDto, user);
  }

  @Get()
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiQuery({ name: 'customerName', required: false, type: String })
  @ApiQuery({ name: 'status', required: false, type: String })
  @ApiQuery({ name: 'date', required: false, type: String })
  @ApiQuery({ name: 'from', required: false, type: String })
  @ApiQuery({ name: 'to', required: false, type: String })
  findAll(
    @Query() filterAppointmentDto: FilterAppointmentDto,
    @ActiveUser() user: UserActiveInterface,
  ) {
    return this.appointmentsService.findAll(filterAppointmentDto, user);
  }

  @Get('slots')
  @ApiQuery({ name: 'date', required: true, type: String })
  getAvailableSlots(
    @Query() query: SlotsQueryDto,
    @ActiveUser() user: UserActiveInterface,
  ) {
    return this.appointmentsService.getAvailableSlots(query.date, user);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @ActiveUser() user: UserActiveInterface) {
    return this.appointmentsService.findOne(+id, user);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() updateAppointmentDto: UpdateAppointmentDto,
    @ActiveUser() user: UserActiveInterface,
  ) {
    return this.appointmentsService.update(+id, updateAppointmentDto, user);
  }

  @Patch(':id/cancel')
  cancel(@Param('id') id: string, @ActiveUser() user: UserActiveInterface) {
    return this.appointmentsService.cancel(+id, user);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @ActiveUser() user: UserActiveInterface) {
    return this.appointmentsService.remove(+id, user);
  }
}
