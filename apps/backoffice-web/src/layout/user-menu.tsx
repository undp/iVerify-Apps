import * as RadixMenu from '@radix-ui/react-dropdown-menu';
import { ChevronDown, LogOut, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import { useAuth } from '../auth/auth-context';
import { Avatar } from '../components/avatar';

const ITEM =
  'flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm text-text outline-none data-[highlighted]:bg-surface [&>svg]:size-4';

/** The signed-in person in the top bar: a menu with their profile and a way to log out. */
export function UserMenu() {
  const { t } = useTranslation();
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  if (!user) return null;
  return (
    <RadixMenu.Root>
      <RadixMenu.Trigger
        aria-label={t('account.menu')}
        className="flex items-center gap-1 rounded-lg p-1 sm:gap-3 text-left outline-none hover:bg-surface focus-visible:ring-2 focus-visible:ring-primary data-[state=open]:bg-surface"
      >
        <Avatar name={user.name} src={user.avatarUrl} />
        {/* A long name or role is cut short with the whole of it as a tip, and does not widen the top bar */}
        <span className="hidden max-w-44 min-w-0 flex-col text-ink-soft sm:flex">
          <span
            className="truncate text-sm leading-5 font-semibold"
            title={user.name}
          >
            {user.name}
          </span>
          <span className="truncate text-xs leading-4" title={user.roleName}>
            {user.roleName}
          </span>
        </span>
        <ChevronDown aria-hidden="true" className="size-4 text-ink-soft" />
      </RadixMenu.Trigger>
      <RadixMenu.Portal>
        <RadixMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 min-w-[180px] rounded-lg border border-line bg-white p-1 shadow-menu"
        >
          <RadixMenu.Item
            className={ITEM}
            onSelect={() => navigate('/profile')}
          >
            <User aria-hidden="true" />
            {t('account.profile')}
          </RadixMenu.Item>
          <RadixMenu.Item className={ITEM} onSelect={() => void signOut()}>
            <LogOut aria-hidden="true" />
            {t('account.logout')}
          </RadixMenu.Item>
        </RadixMenu.Content>
      </RadixMenu.Portal>
    </RadixMenu.Root>
  );
}
