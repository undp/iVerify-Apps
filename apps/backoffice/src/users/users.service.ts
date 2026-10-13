import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../database/entities/user.entity';

export interface CreateUserData {
  email: string;
  name: string;
  roleId: string;
  passwordHash?: string | null;
}

export const normaliseEmail = (email: string): string =>
  email.trim().toLowerCase();

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  findById(id: string): Promise<User | null> {
    return this.users.findOne({ where: { id } });
  }

  findByEmail(email: string): Promise<User | null> {
    return this.users.findOne({ where: { email: normaliseEmail(email) } });
  }

  count(): Promise<number> {
    return this.users.count();
  }

  async create(data: CreateUserData): Promise<User> {
    const email = normaliseEmail(data.email);
    if (await this.users.exists({ where: { email } })) {
      throw new ConflictException('A user with this email already exists');
    }
    const user = await this.users.save(
      this.users.create({
        ...data,
        email,
        passwordHash: data.passwordHash ?? null,
      }),
    );
    return this.findById(user.id);
  }

  async markLoggedIn(id: string): Promise<void> {
    await this.users.update({ id }, { lastLoginAt: new Date() });
  }
}
