import { AuthUser } from './auth-user';

/** Who is making a request and from where, passed down so changes can be recorded in the audit log. */
export interface Caller {
  user: AuthUser;
  ip: string;
}
