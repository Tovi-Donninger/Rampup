'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { IconCard, IconChart, IconHome, IconMail, IconPeople, IconTasks, IconTeam, IconTemplate } from '@/components/icons';

type Item = { href: string; label: string; icon: (p: { size?: number }) => React.ReactNode; show?: (role: string) => boolean };

const manager = (r: string) => r === 'admin' || r === 'manager';
const GROUPS: { label: string; items: Item[] }[] = [
  {
    label: 'Work',
    items: [
      { href: '/dashboard', label: 'Home', icon: IconHome },
      { href: '/dashboard/tasks', label: 'My tasks', icon: IconTasks },
      { href: '/dashboard/onboardings', label: 'Onboardings', icon: IconPeople },
      { href: '/dashboard/templates', label: 'Templates', icon: IconTemplate },
      { href: '/dashboard/reports', label: 'Reports', icon: IconChart, show: manager },
    ],
  },
  {
    label: 'Company',
    items: [
      { href: '/dashboard/team', label: 'Team', icon: IconTeam },
      { href: '/dashboard/settings/email', label: 'Email settings', icon: IconMail, show: (r) => r === 'admin' },
      { href: '/dashboard/billing', label: 'Plan & billing', icon: IconCard },
    ],
  },
];

function isActive(path: string, href: string) {
  return href === '/dashboard' ? path === '/dashboard' : path === href || path.startsWith(href + '/');
}

export function SideNav({ role }: { role: string }) {
  const path = usePathname();
  return (
    <nav aria-label="Main">
      {GROUPS.map((g) => (
        <div key={g.label}>
          <div className="nav-label">{g.label}</div>
          {g.items
            .filter((i) => !i.show || i.show(role))
            .map((i) => (
              <Link key={i.href} href={i.href} className={`nav-link${isActive(path, i.href) ? ' active' : ''}`} aria-current={isActive(path, i.href) ? 'page' : undefined}>
                <i.icon size={18} />
                {i.label}
              </Link>
            ))}
        </div>
      ))}
    </nav>
  );
}

export function MobileNav({ role }: { role: string }) {
  const path = usePathname();
  return (
    <nav aria-label="Main">
      {GROUPS.flatMap((g) => g.items)
        .filter((i) => !i.show || i.show(role))
        .map((i) => (
          <Link key={i.href} href={i.href} className={`nav-link${isActive(path, i.href) ? ' active' : ''}`} aria-current={isActive(path, i.href) ? 'page' : undefined}>
            {i.label}
          </Link>
        ))}
    </nav>
  );
}
