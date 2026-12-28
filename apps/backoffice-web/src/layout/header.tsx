import { Link } from 'react-router';
import { Logo } from '../components/logo';
import { LanguagePicker } from './language-picker';
import { NotificationsMenu } from './notifications-menu';
import { UserMenu } from './user-menu';

/** The top bar: the logo on the left, the interface language and the signed-in person's menu on the right. */
export function Header() {
  return (
    <header className="sticky top-0 z-20 flex h-header shrink-0 items-center justify-between gap-3 border-b border-line bg-white px-4 sm:px-6">
      <Link to="/" aria-label="iVerify Fact-Checking Portal">
        <Logo className="w-24 sm:w-30" />
      </Link>
      <div className="flex items-center gap-3 sm:gap-6">
        <LanguagePicker />
        <NotificationsMenu />
        <UserMenu />
      </div>
    </header>
  );
}
