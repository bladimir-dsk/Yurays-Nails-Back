import { StatusAppoinment } from '@/common/enums/statusAppoinment.enum';
import { Empresa } from '@/empresa/entities/empresa.entity';
import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('appointments')
export class Appointment {
  @PrimaryGeneratedColumn()
  id_appointment: number;

  @Column({ nullable: false })
  customerName: string;

  @Column({ nullable: true })
  customerPhone: string;

  @Column({ nullable: false })
  date: Date;

  @Column({ nullable: false })
  time: string;

  @Column({ enum: StatusAppoinment, default: StatusAppoinment.PENDING })
  status: StatusAppoinment;

  @Column({ nullable: true })
  notes: string;

  @CreateDateColumn()
  created_at: Date;

  @ManyToOne(() => Empresa, (empresa) => empresa.appointments)
  @JoinColumn({ name: 'id_empresa' })
  empresa: Empresa;

  @Column({ nullable: true })
  creatorUser: string;

  @Column({ nullable: true })
  creatorName: string;
}
