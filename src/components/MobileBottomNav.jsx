import React from 'react';
import {
  BookOpen,
  Code2,
  Home,
  Layers,
  Mic,
  Trophy,
  Video,
} from 'lucide-react';

const ICON_BY_ID = {
  home: Home,
  learn: BookOpen,
  tutor: Mic,
  quiz: Trophy,
  cards: Layers,
  code: Code2,
  interview: Video,
};

const DEFAULT_ITEMS = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'learn', label: 'Learn', icon: BookOpen },
  { id: 'tutor', label: 'Tutor', icon: Mic },
  { id: 'quiz', label: 'Quiz', icon: Trophy },
  { id: 'cards', label: 'Cards', icon: Layers },
];

export default function MobileBottomNav({
  activeTab,
  onSelectTab,
  items = DEFAULT_ITEMS,
}) {
  const navItems = Array.isArray(items) && items.length > 0 ? items : DEFAULT_ITEMS;

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 inset-x-0 z-40 desk:hidden bg-surface border-t-3 border-ink px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_0_rgba(23,18,58,0.12)]"
    >
      <div className="flex items-center justify-around gap-1 overflow-x-auto">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          const IconComponent =
            (item.icon && typeof item.icon !== 'string' ? item.icon : null) ||
            ICON_BY_ID[item.id] ||
            Home;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab?.(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex-1 min-w-[46px] shrink-0 min-h-[44px] px-1.5 py-1 flex flex-col items-center justify-center gap-0.5 rounded-xl whitespace-nowrap cursor-pointer transition-colors ${
                active
                  ? 'bg-yellow text-ink border-2 border-ink shadow-[0_2px_0_#17123A]'
                  : 'text-muted hover:text-ink border-2 border-transparent'
              }`}
            >
              <IconComponent className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="text-[11px] font-bold leading-none">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
