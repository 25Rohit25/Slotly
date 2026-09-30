import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException, applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@prisma/client';
import { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { requiredEnv } from '../common/config';

export type AuthUser = { id: string; role: Role; email: string };
export type AuthRequest = Request & { user: AuthUser };

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly prisma: PrismaService, private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const token = request.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
    if (!token) throw new UnauthorizedException('Sign in to continue');
    let payload: { sub: string; type: string };
    try { payload = await this.jwt.verifyAsync(token, { secret: requiredEnv('JWT_SECRET') }); }
    catch { throw new UnauthorizedException('Your session has expired. Sign in again'); }
    if (payload.type !== 'access') throw new UnauthorizedException('Invalid access token');
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, role: true, email: true, isActive: true } });
    if (!user || !user.isActive) throw new UnauthorizedException('Account is unavailable');
    request.user = { id: user.id, role: user.role, email: user.email };
    const roles = this.reflector.getAllAndOverride<Role[]>('roles', [context.getHandler(), context.getClass()]);
    if (roles && !roles.includes(user.role)) throw new ForbiddenException('Your account cannot perform this action');
    return true;
  }
}

export const Protected = (...roles: Role[]) => applyDecorators(SetMetadata('roles', roles.length ? roles : undefined), UseGuards(AuthGuard));
