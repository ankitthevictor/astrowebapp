import React, {useCallback, useEffect, useState} from 'react';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {api} from '../../lib/api';
import {auth} from '../../lib/firebase';
import type {ConsoleCounts} from '../../types/console';

const ADMIN_EMAIL = 'ankit.iitv@gmail.com';

export interface ConsoleAuthState {
  user: User | null;
  authReady: boolean;
  hasRole: boolean;
  canAccess: boolean;
  isDev: boolean;
}

export function useConsoleAuth(): ConsoleAuthState {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [hasRole, setHasRole] = useState(false);
  const isDev = import.meta.env.DEV;

  const checkClaims = useCallback(async (u: User | null) => {
    if (!u) {
      setHasRole(false);
      return;
    }
    try {
      const tokenRes = await u.getIdTokenResult();
      const claims = tokenRes.claims;
      const authorized =
        claims.role === 'admin' ||
        claims.role === 'guide' ||
        claims.admin === true ||
        claims.guide === true ||
        (u.email === ADMIN_EMAIL && u.emailVerified);
      setHasRole(authorized);
    } catch {
      setHasRole(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      await checkClaims(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, [checkClaims]);

  return {
    user,
    authReady,
    hasRole,
    canAccess: hasRole || isDev,
    isDev,
  };
}

export type ConsoleNavKey =
  | 'home'
  | 'review'
  | 'calls'
  | 'whatsapp'
  | 'clients'
  | 'safety'
  | 'dashboard'
  | 'content';

interface NavItem {
  key: ConsoleNavKey;
  label: string;
  href: string;
  badgeKey?: keyof ConsoleCounts;
}

const NAV_ITEMS: NavItem[] = [
  {key: 'home', label: 'Console Home', href: '/console'},
  {key: 'review', label: 'Review queue', href: '/console/review', badgeKey: 'inReviewPacks'},
  {key: 'calls', label: 'Calls', href: '/console/calls', badgeKey: 'callsNeedingScheduling'},
  {key: 'whatsapp', label: 'WhatsApp to send', href: '/console/whatsapp', badgeKey: 'pendingWhatsapp'},
  {key: 'clients', label: 'Clients', href: '/console/clients'},
  {key: 'safety', label: 'Safety lab', href: '/console/safety'},
  {key: 'dashboard', label: 'Dashboard', href: '/console/dashboard'},
  {key: 'content', label: 'Content', href: '/admin/content'},
];

interface ConsoleLayoutProps {
  activeNav: ConsoleNavKey;
  title: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  children: (ctx: {
    user: User | null;
    counts: ConsoleCounts;
    refreshCounts: () => Promise<void>;
  }) => React.ReactNode;
}

const EMPTY_COUNTS: ConsoleCounts = {
  inReviewPacks: 0,
  callsNeedingScheduling: 0,
  pendingWhatsapp: 0,
};

export const ConsoleLayout: React.FC<ConsoleLayoutProps> = ({
  activeNav,
  title,
  subtitle,
  headerRight,
  children,
}) => {
  const {user, authReady, canAccess, isDev, hasRole} = useConsoleAuth();
  const [counts, setCounts] = useState<ConsoleCounts>(EMPTY_COUNTS);

  const refreshCounts = useCallback(async () => {
    if (!canAccess) return;
    try {
      const idToken = user ? await user.getIdToken() : null;
      const res = await api.consoleGetCounts(idToken);
      setCounts(res.counts);
    } catch {
      // Non-blocking badge refresh
    }
  }, [canAccess, user]);

  useEffect(() => {
    if (authReady && canAccess) {
      void refreshCounts();
    }
  }, [authReady, canAccess, refreshCounts]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#FAF6F0] flex items-center justify-center text-[#5A5248] text-sm">
        Loading Divtara console…
      </div>
    );
  }

  if (!canAccess) {
    return (
      <div className="min-h-screen bg-[#FAF6F0] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E7DEC8] rounded-2xl p-6 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#9A6E32] mb-2">
            Divtara Ops Console
          </p>
          <h1 className="text-xl font-semibold text-[#1B1917] mb-2">Guide or admin access required</h1>
          <p className="text-sm text-[#6B6258] mb-5">
            Sign in with a guide or admin account to view the operations console.
          </p>
          <a
            href="/"
            className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-[#1B1917] text-white text-sm font-medium"
          >
            Return to app
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#1B1917] flex flex-col lg:flex-row">
      {/* Left Navigation Sidebar */}
      <aside className="w-full lg:w-64 lg:min-h-screen bg-[#F4EFE6] border-b lg:border-b-0 lg:border-r border-[#E5DCCB] flex-shrink-0">
        <div className="px-5 py-4 border-b border-[#E5DCCB] flex items-center justify-between lg:block">
          <div>
            <a href="/console" className="text-lg font-semibold tracking-tight text-[#1B1917]">
              Divtara Console
            </a>
            <p className="text-xs text-[#786E62] mt-0.5">
              {hasRole ? 'Guide / Admin' : isDev ? 'Preview mode' : 'Ops'}
            </p>
          </div>
          <a
            href="/"
            className="lg:hidden text-xs font-medium text-[#7A5B2B] underline underline-offset-2"
          >
            Open app
          </a>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible">
          {NAV_ITEMS.map((item) => {
            const active = item.key === activeNav;
            const badgeCount = item.badgeKey ? counts[item.badgeKey] : 0;
            return (
              <a
                key={item.key}
                href={item.href}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#1B1917] text-white font-medium shadow-xs'
                    : 'text-[#3F3932] hover:bg-[#EAE2D3]'
                }`}
              >
                <span>{item.label}</span>
                {item.badgeKey && (
                  <span
                    className={`min-w-[22px] h-[20px] px-1.5 rounded-full text-[11px] font-semibold inline-flex items-center justify-center tabular-nums ${
                      active
                        ? badgeCount > 0
                          ? 'bg-[#D99B43] text-[#1B1917]'
                          : 'bg-white/15 text-white/80'
                        : badgeCount > 0
                          ? 'bg-[#B47B34] text-white'
                          : 'bg-[#E5DCCB] text-[#6B6258]'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </a>
            );
          })}
        </nav>

        <div className="hidden lg:block px-5 py-4 mt-auto border-t border-[#E5DCCB]">
          <a
            href="/"
            className="text-xs font-medium text-[#6B6258] hover:text-[#1B1917] inline-flex items-center gap-1"
          >
            ← Back to member app
          </a>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0">
        <header className="bg-white/85 backdrop-blur border-b border-[#E5DCCB] px-5 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-[#1B1917]">{title}</h1>
            {subtitle && <p className="text-xs text-[#6B6258] mt-0.5">{subtitle}</p>}
          </div>
          {headerRight && <div className="flex items-center gap-2">{headerRight}</div>}
        </header>

        <main className="p-5 lg:p-8 max-w-6xl">
          {children({user, counts, refreshCounts})}
        </main>
      </div>
    </div>
  );
};

interface ConsoleSidebarShellProps {
  activeNav: ConsoleNavKey;
  children: React.ReactNode;
}

/**
 * Lightweight left-nav shell used to wrap existing console/admin screens
 * (/console/review, /console/calls, /console/whatsapp, /admin/content)
 * so every ops page shares the unified sidebar and live count badges.
 */
export const ConsoleSidebarShell: React.FC<ConsoleSidebarShellProps> = ({
  activeNav,
  children,
}) => {
  const {user, authReady, canAccess, hasRole, isDev} = useConsoleAuth();
  const [counts, setCounts] = useState<ConsoleCounts>(EMPTY_COUNTS);

  useEffect(() => {
    if (!authReady || !canAccess) return;
    let active = true;
    (async () => {
      try {
        const idToken = user ? await user.getIdToken() : null;
        const res = await api.consoleGetCounts(idToken);
        if (active) setCounts(res.counts);
      } catch {
        // Non-blocking badge refresh
      }
    })();
    return () => {
      active = false;
    };
  }, [authReady, canAccess, user]);

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#1B1917] flex flex-col lg:flex-row">
      <aside className="w-full lg:w-64 lg:min-h-screen bg-[#F4EFE6] border-b lg:border-b-0 lg:border-r border-[#E5DCCB] flex-shrink-0">
        <div className="px-5 py-4 border-b border-[#E5DCCB] flex items-center justify-between lg:block">
          <div>
            <a href="/console" className="text-lg font-semibold tracking-tight text-[#1B1917]">
              Divtara Console
            </a>
            <p className="text-xs text-[#786E62] mt-0.5">
              {hasRole ? 'Guide / Admin' : isDev ? 'Preview mode' : 'Ops'}
            </p>
          </div>
          <a
            href="/"
            className="lg:hidden text-xs font-medium text-[#7A5B2B] underline underline-offset-2"
          >
            Open app
          </a>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible">
          {NAV_ITEMS.map((item) => {
            const active = item.key === activeNav;
            const badgeCount = item.badgeKey ? counts[item.badgeKey] : 0;
            return (
              <a
                key={item.key}
                href={item.href}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#1B1917] text-white font-medium shadow-xs'
                    : 'text-[#3F3932] hover:bg-[#EAE2D3]'
                }`}
              >
                <span>{item.label}</span>
                {item.badgeKey && (
                  <span
                    className={`min-w-[22px] h-[20px] px-1.5 rounded-full text-[11px] font-semibold inline-flex items-center justify-center tabular-nums ${
                      active
                        ? badgeCount > 0
                          ? 'bg-[#D99B43] text-[#1B1917]'
                          : 'bg-white/15 text-white/80'
                        : badgeCount > 0
                          ? 'bg-[#B47B34] text-white'
                          : 'bg-[#E5DCCB] text-[#6B6258]'
                    }`}
                  >
                    {badgeCount}
                  </span>
                )}
              </a>
            );
          })}
        </nav>

        <div className="hidden lg:block px-5 py-4 mt-auto border-t border-[#E5DCCB]">
          <a
            href="/"
            className="text-xs font-medium text-[#6B6258] hover:text-[#1B1917] inline-flex items-center gap-1"
          >
            ← Back to member app
          </a>
        </div>
      </aside>

      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
};
