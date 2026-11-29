import { Link } from 'react-router';

type NavBarProps = {
  className?: string;
};

export default function NavBar({ className = '' }: NavBarProps) {
  return (
    <header className={`navBar ${className}`}>
      <div className="text-2xl font-bold p-4 align-left flex flex-row gap-8 items-center justify-between">
        <Link to="/calls">ReCall</Link>
        <nav aria-label="Main navigation" className="flex gap-4 text-sm font-medium">
          <Link to="/calls" className="hover:underline">
            Calls
          </Link>
          <Link to="/calls/new" className="hover:underline">
            Import call
          </Link>
        </nav>
      </div>
    </header>
  );
}
