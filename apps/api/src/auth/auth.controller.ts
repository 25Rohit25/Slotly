import { Body, Controller, Get, HttpCode, Post, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { AuthRequest, Protected } from './auth.guard';
import { AuthService } from './auth.service';
import { LoginDto, RegisterDto } from './auth.dto';
import { CacheService } from '../cache/cache.service';

const cookieName = 'slotly_refresh';
function cookieOptions() {
  return { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/auth' };
}
function readCookie(request: Request): string | undefined {
  const raw = request.headers.cookie?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  if (!raw) return undefined;
  try { return decodeURIComponent(raw); }
  catch { return undefined; }
}
function setCookie(response: Response, token: string) {
  response.cookie(cookieName, token, { ...cookieOptions(), maxAge: 7 * 24 * 60 * 60 * 1000 });
}

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly cache: CacheService) {}

  @Post('register')
  async register(@Body() dto: RegisterDto, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.cache.limit(`rate:register:${request.ip}`, 10, 60);
    const result = await this.auth.register(dto);
    setCookie(response, result.refreshToken);
    return { accessToken: result.accessToken, user: result.user };
  }

  @Post('login') @HttpCode(200)
  async login(@Body() dto: LoginDto, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.cache.limit(`rate:login:${request.ip}`, 5, 60);
    const result = await this.auth.login(dto);
    setCookie(response, result.refreshToken);
    return { accessToken: result.accessToken, user: result.user };
  }

  @Post('refresh') @HttpCode(200)
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    await this.cache.limit(`rate:refresh:${request.ip}`, 30, 60);
    const result = await this.auth.refresh(readCookie(request));
    setCookie(response, result.refreshToken);
    return { accessToken: result.accessToken, user: result.user };
  }

  @Post('logout') @HttpCode(200)
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response) {
    response.clearCookie(cookieName, cookieOptions());
    return this.auth.logout(readCookie(request));
  }

  @Get('me') @ApiBearerAuth() @Protected()
  me(@Req() request: AuthRequest) { return request.user; }
}
