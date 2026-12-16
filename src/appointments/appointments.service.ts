import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';
import { FilterAppointmentDto } from './dto/filter-appointment.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Appointment } from './entities/appointment.entity';
import { Repository } from 'typeorm';
import { Empresa } from '@/empresa/entities/empresa.entity';
import { UserActiveInterface } from '@/common/interfaces/user-active.interface';
import { StatusAppoinment } from '@/common/enums/statusAppoinment.enum';
import dayjs from 'dayjs';

// Horario laboral y duración de cada cita (en minutos)
const BUSINESS_START = '09:00';
const BUSINESS_END = '18:00';
const SLOT_MINUTES = 30;

@Injectable()
export class AppointmentsService {
  constructor(
    @InjectRepository(Appointment)
    private readonly appointmentRepository: Repository<Appointment>,
    @InjectRepository(Empresa)
    private readonly empresaRepository: Repository<Empresa>,
  ) {}

  async create(
    createAppointmentDto: CreateAppointmentDto,
    user: UserActiveInterface,
  ) {
    const empresa = await this.empresaRepository.findOne({
      where: { id_empresa: user.id_empresa },
    });
    if (!empresa) {
      throw new BadRequestException('Empresa no encontrada');
    }

    const date = this.validateDateTime(
      createAppointmentDto.date,
      createAppointmentDto.time,
    );
    await this.validateSlotAvailable(
      user.id_empresa,
      date,
      createAppointmentDto.time,
    );

    const appointment = this.appointmentRepository.create({
      ...createAppointmentDto,
      date,
      empresa,
      creatorUser: user.email,
      creatorName: user.name,
      status: createAppointmentDto.status ?? StatusAppoinment.PENDING,
    });
    return await this.appointmentRepository.save(appointment);
  }

  async findAll(
    filterAppointmentDto: FilterAppointmentDto,
    user: UserActiveInterface,
  ) {
    const { page, limit, customerName, status, date, from, to } =
      filterAppointmentDto;

    const query = this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoinAndSelect('appointment.empresa', 'empresa')
      .where('empresa.id_empresa = :id_empresa', {
        id_empresa: user.id_empresa,
      })
      .orderBy('appointment.date', 'ASC')
      .addOrderBy('appointment.time', 'ASC');

    if (customerName) {
      query.andWhere('appointment.customerName ILIKE :customerName', {
        customerName: `%${customerName}%`,
      });
    }

    if (status) {
      query.andWhere('appointment.status = :status', { status });
    }

    if (date) {
      const day = dayjs(date);
      if (!day.isValid()) {
        throw new BadRequestException(
          'Fecha inválida, usa el formato YYYY-MM-DD',
        );
      }
      query.andWhere(
        'appointment.date >= :dayStart AND appointment.date < :dayEnd',
        {
          dayStart: day.startOf('day').toDate(),
          dayEnd: day.add(1, 'day').startOf('day').toDate(),
        },
      );
    }

    if (from || to) {
      if (from) {
        const fromDay = dayjs(from);
        if (!fromDay.isValid()) {
          throw new BadRequestException(
            'Fecha "from" inválida, usa el formato YYYY-MM-DD',
          );
        }
        query.andWhere('appointment.date >= :from', {
          from: fromDay.startOf('day').toDate(),
        });
      }
      if (to) {
        const toDay = dayjs(to);
        if (!toDay.isValid()) {
          throw new BadRequestException(
            'Fecha "to" inválida, usa el formato YYYY-MM-DD',
          );
        }
        query.andWhere('appointment.date < :to', {
          to: toDay.add(1, 'day').startOf('day').toDate(),
        });
      }
    }

    const shouldPaginate = !!page && !!limit;

    if (shouldPaginate) {
      query.skip((page - 1) * limit).take(limit);
    }

    const [data, total] = await query.getManyAndCount();

    return {
      data,
      meta: {
        total,
        page: page ?? null,
        limit: limit ?? null,
        totalPages: shouldPaginate ? Math.ceil(total / limit) : null,
      },
    };
  }

  async findOne(id: number, user: UserActiveInterface) {
    const appointment = await this.getAppointmentOrFail(id, user);
    return appointment;
  }

  async update(
    id: number,
    updateAppointmentDto: UpdateAppointmentDto,
    user: UserActiveInterface,
  ) {
    const appointment = await this.getAppointmentOrFail(id, user);

    if (appointment.status === StatusAppoinment.COMPLETED) {
      throw new BadRequestException('No se puede editar una cita completada');
    }

    const dateChanged =
      updateAppointmentDto.date !== undefined &&
      !dayjs(updateAppointmentDto.date).isSame(dayjs(appointment.date), 'day');
    const timeChanged =
      updateAppointmentDto.time !== undefined &&
      updateAppointmentDto.time !== appointment.time;

    // Una cita cancelada solo puede reactivarse (cambiar de status), no moverla
    if (
      appointment.status === StatusAppoinment.CANCELLED &&
      (dateChanged || timeChanged)
    ) {
      throw new BadRequestException(
        'No se puede cambiar fecha u hora de una cita cancelada',
      );
    }

    let newDate = appointment.date;
    let newTime = appointment.time;

    if (
      updateAppointmentDto.date !== undefined ||
      updateAppointmentDto.time !== undefined
    ) {
      const dateInput = updateAppointmentDto.date ?? appointment.date;
      const timeInput = updateAppointmentDto.time ?? appointment.time;
      newDate = this.validateDateTime(dateInput, timeInput);
      newTime = timeInput;

      await this.validateSlotAvailable(user.id_empresa, newDate, newTime, id);
    }

    return await this.appointmentRepository.save({
      ...appointment,
      ...updateAppointmentDto,
      date: newDate,
      time: newTime,
    });
  }

  async cancel(id: number, user: UserActiveInterface) {
    const appointment = await this.getAppointmentOrFail(id, user);

    if (appointment.status === StatusAppoinment.COMPLETED) {
      throw new BadRequestException('No se puede cancelar una cita completada');
    }
    if (appointment.status === StatusAppoinment.CANCELLED) {
      throw new BadRequestException('La cita ya está cancelada');
    }

    appointment.status = StatusAppoinment.CANCELLED;
    return await this.appointmentRepository.save(appointment);
  }

  async remove(id: number, user: UserActiveInterface) {
    const appointment = await this.getAppointmentOrFail(id, user);

    if (appointment.status === StatusAppoinment.COMPLETED) {
      throw new BadRequestException('No se puede eliminar una cita completada');
    }

    return await this.appointmentRepository.remove(appointment);
  }

  /**
   * Devuelve los horarios disponibles de un día dentro del horario laboral.
   * Uso: GET /appointments/slots?date=YYYY-MM-DD
   */
  async getAvailableSlots(date: string, user: UserActiveInterface) {
    const day = dayjs(date, 'YYYY-MM-DD', true);
    if (!day.isValid()) {
      throw new BadRequestException(
        'Fecha inválida, usa el formato YYYY-MM-DD',
      );
    }

    const startOfDay = day.startOf('day').toDate();
    const endOfDay = day.add(1, 'day').startOf('day').toDate();

    const booked = await this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoin('appointment.empresa', 'empresa')
      .select('appointment.time', 'time')
      .where('empresa.id_empresa = :id_empresa', {
        id_empresa: user.id_empresa,
      })
      .andWhere(
        'appointment.date >= :startOfDay AND appointment.date < :endOfDay',
        {
          startOfDay,
          endOfDay,
        },
      )
      .andWhere('appointment.status != :cancelled', {
        cancelled: StatusAppoinment.CANCELLED,
      })
      .getRawMany<{ time: string }>();

    const bookedTimes = new Set(booked.map((b) => b.time));

    const slots: { time: string; available: boolean }[] = [];
    let cursor = dayjs(`${day.format('YYYY-MM-DD')} ${BUSINESS_START}`);
    const end = dayjs(`${day.format('YYYY-MM-DD')} ${BUSINESS_END}`);

    while (cursor.isBefore(end)) {
      const time = cursor.format('HH:mm');
      slots.push({ time, available: !bookedTimes.has(time) });
      cursor = cursor.add(SLOT_MINUTES, 'minute');
    }

    return { date: day.format('YYYY-MM-DD'), slots };
  }

  // ---------- helpers privados ----------

  private async getAppointmentOrFail(id: number, user: UserActiveInterface) {
    const appointment = await this.appointmentRepository.findOne({
      where: {
        id_appointment: id,
        empresa: { id_empresa: user.id_empresa },
      },
      relations: ['empresa'],
    });
    if (!appointment) {
      throw new NotFoundException('Cita no encontrada');
    }
    return appointment;
  }

  /**
   * Valida que la fecha no sea pasada y que la hora esté dentro del horario laboral.
   * Devuelve la fecha normalizada a inicio de día.
   */
  private validateDateTime(date: Date | string, time: string): Date {
    const day = dayjs(date);
    if (!day.isValid()) {
      throw new BadRequestException('Fecha inválida');
    }

    // No se permiten citas en días pasados
    if (day.isBefore(dayjs().startOf('day'))) {
      throw new BadRequestException(
        'No se pueden agendar citas en fechas pasadas',
      );
    }

    // La hora debe estar dentro del horario laboral
    const timeValue = dayjs(`${day.format('YYYY-MM-DD')} ${time}`);
    const start = dayjs(`${day.format('YYYY-MM-DD')} ${BUSINESS_START}`);
    const end = dayjs(`${day.format('YYYY-MM-DD')} ${BUSINESS_END}`);

    if (
      !timeValue.isValid() ||
      timeValue.isBefore(start) ||
      timeValue.isAfter(end)
    ) {
      throw new BadRequestException(
        `La hora debe estar entre ${BUSINESS_START} y ${BUSINESS_END}`,
      );
    }

    return day.startOf('day').toDate();
  }

  /**
   * Valida que el horario no esté ocupado por otra cita activa.
   */
  private async validateSlotAvailable(
    idEmpresa: number,
    date: Date,
    time: string,
    excludeId?: number,
  ) {
    const day = dayjs(date);
    const startOfDay = day.startOf('day').toDate();
    const endOfDay = day.add(1, 'day').startOf('day').toDate();

    const conflict = await this.appointmentRepository
      .createQueryBuilder('appointment')
      .leftJoin('appointment.empresa', 'empresa')
      .where('empresa.id_empresa = :idEmpresa', { idEmpresa })
      .andWhere(
        'appointment.date >= :startOfDay AND appointment.date < :endOfDay',
        {
          startOfDay,
          endOfDay,
        },
      )
      .andWhere('appointment.time = :time', { time })
      .andWhere('appointment.status != :cancelled', {
        cancelled: StatusAppoinment.CANCELLED,
      })
      .andWhere(
        excludeId ? 'appointment.id_appointment != :excludeId' : '1=1',
        {
          excludeId,
        },
      )
      .getOne();

    if (conflict) {
      throw new BadRequestException(
        `Ya existe una cita el ${day.format('YYYY-MM-DD')} a las ${time}`,
      );
    }
  }
}
