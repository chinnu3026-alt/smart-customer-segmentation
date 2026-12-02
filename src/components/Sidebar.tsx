import React from 'react';
import {
  BarChart3,
  Brain,
  ChevronLeft,
  ChevronRight,
  Database,
  FileText,
  LayoutDashboard,
  Network,
  Settings,
  SlidersHorizontal,
  TrendingUp,
  X,
} from 'lucide-react';

export type NavSection =
  | 'dashboard'
  | 'upload'
  | 'cleaning'
  | 'eda'
  | 'segmentation'
  | 'behaviour'
  | 'ai'
  | 'reports'
  | 'settings';

export const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'upload', label: 'Dataset Upload', icon: Database },
  { id: 'cleaning', label: 'Data Cleaning', icon: SlidersHorizontal },
  { id: 'eda', label: 'Exploratory Data Analysis', icon: BarChart3 },
  { id: 'segmentation', label: 'Customer Segmentation', icon: Network },
  { id: 'behaviour', label: 'Customer Behaviour', icon: TrendingUp },
  { id: 'ai', label: 'AI Insights', icon: Brain },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'settings', label: 'Settings', icon: Settings },
];

interface SidebarProps {
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  analystName: string;
  organizationName: string;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  onSelect,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  analystName,
  organizationName,
}) => {
  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0C3233] text-[#E6E2D8] select-none">
      {/* Brand Header */}
      <div className="flex items-center justify-between h-16 px-4 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#B08D3B] flex items-center justify-center text-[#0A2526] font-display font-bold text-sm shrink-0">
            S
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="font-display font-semibold text-base text-[#FAF7F2] tracking-tight truncate">
                SegmentIQ
              </div>
              <div className="text-[11px] text-[#A8B7B4] truncate">
                Intelligence Ledger
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden lg:flex items-center justify-center w-7 h-7 rounded-md text-[#A8B7B4] hover:text-[#FAF7F2] hover:bg-white/10 transition-colors shrink-0"
        >
          {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden flex items-center justify-center w-8 h-8 rounded-md text-[#A8B7B4] hover:text-[#FAF7F2] hover:bg-white/10"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-1" aria-label="Main Navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelect(item.id);
                onCloseMobile();
              }}
              title={collapsed ? item.label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#B08D3B] text-[#0A2526] font-semibold'
                  : 'text-[#D3CEC2] hover:text-[#FAF7F2] hover:bg-white/10'
              } ${collapsed ? 'justify-center px-2' : ''}`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Analyst Account Footer */}
      <div className="p-3.5 border-t border-white/10 shrink-0 bg-[#092728]">
        <div className={`flex items-center gap-3 ${collapsed ? 'justify-center' : ''}`}>
          <div className="w-8 h-8 rounded-full bg-[#B08D3B]/20 border border-[#B08D3B]/50 flex items-center justify-center text-xs font-semibold text-[#E5CE8E] shrink-0">
            {analystName
              .split(' ')
              .map((n) => n[0])
              .join('')
              .slice(0, 2)
              .toUpperCase() || 'DA'}
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#FAF7F2] truncate">{analystName}</div>
              <div className="text-[11px] text-[#9EB0AC] truncate">{organizationName}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ease-out border-r border-[#174647] ${
          collapsed ? 'w-[72px]' : 'w-[260px]'
        }`}
      >
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0A2526]/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[264px] max-w-[85vw] h-full z-10 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
};
