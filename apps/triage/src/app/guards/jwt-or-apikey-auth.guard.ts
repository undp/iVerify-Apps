import { createHash, timingSafeEqual } from 'crypto';
import {
  Injectable,
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { environment } from '../../environments/environment';

const equalsConstantTime = (a: string, b: string): boolean =>
  timingSafeEqual(
    createHash('sha256').update(a).digest(),
    createHash('sha256').update(b).digest(),
  );

@Injectable()
export class JwtOrApiKeyAuthGuard implements CanActivate {
  constructor(private jwtService: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();

    // Check for API key in headers first (only if it's a non-empty string)
    const rawKey = request.headers['x-api-key'] || request.headers['api-key'];
    const apiKey = typeof rawKey === 'string' ? rawKey : '';

    if (apiKey.trim() !== '') {
      // Validate API key
      const validApiKey = environment.apiKey;

      if (!validApiKey) {
        throw new HttpException(
          'API key validation is not configured',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      if (!equalsConstantTime(apiKey, validApiKey)) {
        throw new HttpException('Invalid API key', HttpStatus.UNAUTHORIZED);
      }

      return true; // API key is valid
    }

    // If no valid API key, check for JWT token
    const authHeader = request.headers.authorization;

    if (!authHeader || authHeader.trim() === '') {
      throw new HttpException(
        'Either API key (x-api-key header) or Authorization header is required',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const token = authHeader.replace('Bearer ', '');

    if (!token || token.trim() === '') {
      throw new HttpException(
        'Invalid authorization header format',
        HttpStatus.UNAUTHORIZED,
      );
    }

    try {
      // Verify JWT token
      const decoded = this.jwtService.verify(token);
      request.user = decoded;
      return true;
    } catch (error) {
      throw new HttpException('Invalid JWT token', HttpStatus.UNAUTHORIZED);
    }
  }
}
