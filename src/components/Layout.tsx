import { useState, type ReactNode } from 'react';
import { Leaf, Menu, X } from 'lucide-react';
import type { PageRoute } from '../types';

interface LayoutProps {
  currentPage: PageRoute;
  onNavigate: (page: PageRoute) => void;
  children: ReactNode;
}

const NAV_ITEMS: { id: PageRoute; label: string; footerLabel: string }[] = [
  { id: 'home', label: 'Home', footerLabel: 'Home' },
  { id: 'farmer', label: 'Farmer Portal', footerLabel: 'Farmer' },
  { id: 'worker', label: 'Worker Portal', footerLabel: 'Worker' },
  { id: 'admin', label: 'Admin', footerLabel: 'Admin' },
];

export function Layout({ currentPage, onNavigate, children }: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (page: PageRoute) => {
    setMobileMenuOpen(false);
    onNavigate(page);
  };

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface font-body">
      {/* Shared Navigation Header */}
      <header className="bg-surface-container-lowest border-b border-outline-variant sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="flex items-center gap-2.5 text-primary whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded-[10px]"
          >
            <span className="inline-flex items-center justify-center w-9 h-9 rounded-[10px] bg-primary text-on-primary">
              <Leaf className="w-5 h-5" aria-hidden="true" />
            </span>
            <span className="font-headline text-title-lg text-on-surface">GreenHarvest</span>
          </button>

          {/* Desktop Navigation */}
          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-2">
            {NAV_ITEMS.map((item) => {
              const isActive = currentPage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`px-4 py-2 rounded-[10px] font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-120 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                    isActive
                      ? 'bg-secondary-container text-on-secondary-container'
                      : 'text-on-surface-variant hover:bg-surface-container-low'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-[10px] text-on-surface hover:bg-surface-container-low cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {mobileMenuOpen ? (
              <X className="w-6 h-6" aria-hidden="true" />
            ) : (
              <Menu className="w-6 h-6" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-t border-outline-variant bg-surface-container-lowest px-4 py-3 flex flex-col gap-1"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = currentPage === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full text-left px-4 py-2.5 rounded-[10px] font-label text-label-lg cursor-pointer ${
                    isActive
                      ? 'bg-secondary-container text-on-secondary-container'
                      : 'text-on-surface-variant hover:bg-surface-container-low'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        )}
      </header>

      {/* Page Content */}
      {children}

      {/* Shared Footer */}
      <footer className="bg-surface-container-lowest border-t border-outline-variant py-6 mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-on-surface-variant font-body text-body-md">
          <span>GreenHarvest Farmer Job Portal</span>
          <div className="flex items-center gap-4">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                className="hover:text-primary transition-colors cursor-pointer"
              >
                {item.footerLabel}
              </button>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
