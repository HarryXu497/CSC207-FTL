import { Link, useLocation } from 'react-router';

type NavBarProps = {
  className?: string;
};

export default function NavBar({ className = '' }: NavBarProps) {
  const { pathname } = useLocation();

  const isImportActive = pathname === '/calls/new';
  const isDocumentsActive = pathname === '/documents';
  const isCallsActive = !isImportActive && !isDocumentsActive;

  return (
    <header className={`navBar ${className}`}>
      <div className="text-2xl font-bold px-6 py-4 align-left flex flex-row gap-8 items-center justify-between">
        <Link to="/calls" style={{ fontFamily: 'Montserrat, sans-serif' }}>
          ReCall
          <span style={{ color: 'var(--color-brand)', fontSize: '1.5em', lineHeight: 0 }}>.</span>
        </Link>
        <nav aria-label="Main navigation" className="flex gap-1 text-sm font-medium">
          <Link to="/calls" className={isCallsActive ? 'navLinkActive' : 'navLinkInactive'}>
            Calls
          </Link>
          <Link to="/calls/new" className={isImportActive ? 'navLinkActive' : 'navLinkInactive'}>
            Import call
          </Link>

          {/* Match the other links' padding and highlight the documents page. */}
          <Link
            to="/documents"
            className={isDocumentsActive ? 'navLinkActive' : 'navLinkInactive'}>
            Documents
          </Link>
        </nav>
      </div>
    </header>
  );
}
