import { Provider } from '@nestjs/common';
import { JsonScalar } from '../common/json.scalar';
import { AuditResolver } from './audit.resolver';
import { AuditService } from './audit.service';
import { SecurityLogService } from './security-log.service';

/** The audit log (changes made by users) and the security log (logins and blocks). */
export const auditProviders: Provider[] = [
  AuditService,
  SecurityLogService,
  AuditResolver,
  JsonScalar,
];
