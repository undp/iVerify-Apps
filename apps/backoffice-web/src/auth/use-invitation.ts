import { useQuery } from '@tanstack/react-query';
import { execute } from '../graphql/execute';
import { InvitationQuery } from './auth-api';

/** Whether the link in an invitation can still be used, and who it is for. Asked once: a link does not come back to life. */
export function useInvitation(token: string) {
  return useQuery({
    queryKey: ['invitation', token],
    queryFn: async () => (await execute(InvitationQuery, { token })).invitation,
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });
}
