import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, Role } from '@prisma/client';
import { createHash, randomUUID } from 'node:crypto';
import { compare, hash } from 'bcryptjs';
import { PrismaService } from '../prisma/prisma.service';
import { requiredEnv } from '../common/config';
import { LoginDto, RegisterDto } from './auth.dto';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService, private readonly jwt: JwtService) {}

  async register(dto: RegisterDto) {
    if (dto.role === Role.ADMIN) throw new BadRequestException('Admin registration is unavailable');
    try {
      const user = await this.prisma.user.create({ data: {
        email: dto.email.toLowerCase().trim(), firstName: dto.firstName.trim(), lastName: dto.lastName.trim(),
        passwordHash: await hash(dto.password, 12), role: dto.role,
      } });
      return this.issueTokens(user.id, user.role);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new ConflictException('An account with this email already exists');
      throw error;
    }
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email.toLowerCase().trim() } });
    if (!user || !user.isActive || !(await compare(dto.password, user.passwordHash))) throw new UnauthorizedException('Email or password is incorrect');
    return this.issueTokens(user.id, user.role);
  }

  async refresh(token: string | undefined) {
    if (!token) throw new UnauthorizedException('Refresh token is missing');
    let payload: { sub: string; type: string };
    try { payload = await this.jwt.verifyAsync(token, { secret: requiredEnv('JWT_REFRESH_SECRET') }); }
    catch { throw new UnauthorizedException('Session expired. Sign in again'); }
    if (payload.type !== 'refresh') throw new UnauthorizedException('Invalid refresh token');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const saved = await this.prisma.refreshToken.findUnique({ where: { tokenHash }, include: { user: true } });
    if (!saved || saved.revokedAt || saved.expiresAt < new Date() || !saved.user.isActive) throw new UnauthorizedException('Session expired. Sign in again');
    const revoked = await this.prisma.refreshToken.updateMany({ where: { id: saved.id, revokedAt: null }, data: { revokedAt: new Date() } });
    if (revoked.count !== 1) throw new UnauthorizedException('Session expired. Sign in again');
    return this.issueTokens(saved.userId, saved.user.role);
  }

  async logout(token: string | undefined) {
    if (token) await this.prisma.refreshToken.updateMany({ where: { tokenHash: createHash('sha256').update(token).digest('hex'), revokedAt: null }, data: { revokedAt: new Date() } });
    return { success: true };
  }

  private async issueTokens(userId: string, role: Role) {
    const accessToken = await this.jwt.signAsync({ sub: userId, role, type: 'access' }, { secret: requiredEnv('JWT_SECRET'), expiresIn: '15m' });
    const refreshToken = await this.jwt.signAsync({ sub: userId, type: 'refresh', jti: randomUUID() }, { secret: requiredEnv('JWT_REFRESH_SECRET'), expiresIn: '7d' });
    await this.prisma.refreshToken.create({ data: {
      userId, tokenHash: createHash('sha256').update(refreshToken).digest('hex'),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    } });
    return { accessToken, refreshToken, user: await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, email: true, firstName: true, lastName: true, role: true } }) };
  }
}
