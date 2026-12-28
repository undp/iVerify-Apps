import { Args, Query, Resolver } from '@nestjs/graphql';
import { RequirePermissions } from '../common/decorators';
import { PageInput } from '../common/paging';
import { AuditService } from './audit.service';
import {
  AuditEventFilter,
  AuditEventPageType,
  SecurityEventFilter,
  SecurityEventPageType,
  toAuditEventType,
  toSecurityEventType,
} from './dto/audit.types';
import { SecurityLogService } from './security-log.service';

@Resolver()
export class AuditResolver {
  constructor(
    private readonly audit: AuditService,
    private readonly securityLog: SecurityLogService,
  ) {}

  /** Who changed what, newest first. Needs the audit.view permission. */
  @RequirePermissions('audit.view')
  @Query(() => AuditEventPageType)
  async auditEvents(
    @Args('filter', { nullable: true }) filter?: AuditEventFilter,
    @Args('page', { nullable: true }) page?: PageInput,
  ): Promise<AuditEventPageType> {
    const { items, total } = await this.audit.list(filter, page);
    return { items: items.map(toAuditEventType), total };
  }

  /** Logins, blocks and password changes, newest first. Needs the security.view permission. */
  @RequirePermissions('security.view')
  @Query(() => SecurityEventPageType)
  async securityEvents(
    @Args('filter', { nullable: true }) filter?: SecurityEventFilter,
    @Args('page', { nullable: true }) page?: PageInput,
  ): Promise<SecurityEventPageType> {
    const { items, total } = await this.securityLog.list(filter, page);
    return { items: items.map(toSecurityEventType), total };
  }
}
