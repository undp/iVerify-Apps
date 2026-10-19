import { Link } from 'react-router';
import { useAuth } from '../auth/auth-context';
import { Avatar } from '../components/avatar';
import { Logo } from '../components/logo';
import { LanguagePicker } from './language-picker';

/** The top bar: the logo on the left, the interface language and the signed-in person on the right. */
export function Header() {
  const { user } = useAuth();
  return (
    <header className="z-10 flex h-header shrink-0 items-center justify-between border-b border-line bg-white px-6">
      <Link to="/" aria-label="iVerify Back Office">
        <Logo className="w-30" />
      </Link>
      <div className="flex items-center gap-6">
        <LanguagePicker />
        {user && (
          <Link to="/profile" className="flex items-center gap-3">
            <Avatar name={user.name} />
            <span className="flex flex-col text-ink-soft">
              <span className="text-sm leading-5 font-semibold">
                {user.name}
              </span>
              <span className="text-xs leading-4">{user.roleName}</span>
            </span>
          </Link>
        )}
      </div>
    </header>
  );
}
