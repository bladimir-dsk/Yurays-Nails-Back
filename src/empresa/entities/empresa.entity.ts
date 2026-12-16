import { Category } from '@/category/entities/category.entity';
import { Product } from '@/product/entities/product.entity';
import { Sale } from '@/sale/entities/sale.entity';
import { User } from '@/users/entities/user.entity';
import { CajaDiaria } from '@/caja/entities/caja-diaria.entity';
import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Appointment } from '@/appointments/entities/appointment.entity';

@Entity('empresas')
export class Empresa {
  @PrimaryGeneratedColumn()
  id_empresa: number;

  @Column({ nullable: false, default: 'sin name' })
  name: string;

  @Column({ nullable: true })
  rfc: string;

  @OneToMany(() => User, (user) => user.empresa)
  users: User[];

  @CreateDateColumn()
  createdAt: Date;

  @OneToMany(() => Category, (category) => category.empresa)
  categories: Category[];

  @OneToMany(() => Product, (product) => product.empresa)
  products: Product[];

  @OneToMany(() => Sale, (sale) => sale.empresa)
  sales: Sale[];

  @OneToMany(() => CajaDiaria, (caja) => caja.empresa)
  cajas: CajaDiaria[];

  @OneToMany(() => Appointment, (appointment) => appointment.empresa)
  appointments: Appointment[];
}
