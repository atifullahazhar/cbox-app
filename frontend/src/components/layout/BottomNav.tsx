import React from 'react';
import { User, MessageCircle, Images, Compass, Terminal } from 'lucide-react';
import type { NavSection, SafeUser } from '../../types';

interface BottomNavProps {
  active: NavSection;
  onNavigate: (section: NavSection) => void;
  user: SafeUser;
  pendingRequestCount: number;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  active,
  onNavigate,
  user,
  pendingRequestCount,
}) => {
  const isDeveloper = user.role === 'DEVELOPER';

  const items: Array<{ id: NavSection; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'profile', label: 'Profile', icon: <User className="h-5 w-5" /> },
    {
      id: 'chat',
      label: 'Chat',
      icon: <MessageCircle className="h-5 w-5" />,
      badge: pendingRequestCount > 0 ? pendingRequestCount : undefined,
    },
    { id: 'posts', label: 'Posts', icon: <Images className="h-5 w-5" /> },
    { id: 'communities', label: 'Hubs', icon: <Compass className="h-5 w-5" /> },
  ];

  if (isDeveloper) {
    items.push({
      id: 'developer',
      label: 'Dev',
      icon: <Terminal className="h-5 w-5" />,
    });
  }

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed bottom-3 left-3.5 right-3.5 z-30 rounded-full cb-apple-glass-card shadow-[0_14px_40px_rgba(15,23,42,0.14)] px-2 py-1.5"
    >
      <div className="flex items-center justify-around">
        {items.map((item) => {
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
              title={item.label}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-w-[54px] py-1.5 px-2.5 rounded-full transition-all duration-200 ${
                isActive ? 'bg-cbox-accent/12 text-cbox-accent scale-[1.03]' : 'text-cbox-muted hover:text-cbox-text'
              }`}
            >
              <span className="relative">
                {item.icon}
                {item.badge !== undefined && (
                  <span className="absolute -top-1.5 -right-2 px-1 min-w-[16px] h-4 flex items-center justify-center text-[9px] font-black rounded-full bg-cbox-accent text-white">
                    {item.badge}
                  </span>
                )}
              </span>
              {isActive ? (
                <span className="h-1.5 w-1.5 rounded-full bg-cbox-accent mt-0.5" />
              ) : (
                <span className="text-[10px] font-medium leading-none">{item.label}</span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
