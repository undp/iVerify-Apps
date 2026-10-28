import logo from '../assets/logo.svg';

/**
 * The iVerify Fact-Checking Portal logo, as it comes from the design (160 x 52). Give it the width the screen wants
 * (the header uses 120 px, the sign-in screen 160 px) and the height follows.
 */
export function Logo({ className = 'w-40' }: { className?: string }) {
  return (
    <img
      src={logo}
      alt="iVerify Fact-Checking Portal"
      className={`h-auto ${className}`}
      width={160}
      height={52}
    />
  );
}
