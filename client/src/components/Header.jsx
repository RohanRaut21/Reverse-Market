import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Bell, MessageSquare, Menu, ChevronDown } from 'lucide-react';

const TAB_TITLES = {
  dashboard: 'Dashboard',
  requests: 'My Requests',
  receivedBids: 'Received Bids',
  sellerComparison: 'Seller Comparison',
  browseRequests: 'Browse Requests',
  myBids: 'My Bids',
  acceptedOrders: 'Accepted Orders',
  messages: 'Messages',
  notifications: 'Notifications',
  orders: 'My Orders',
  payments: 'Payments & Escrow',
  reviews: 'Reviews',
  settings: 'Settings',
};

const Header = ({ activeTab, setActiveTab, onReturnToHomepage, messageCount = 0, notificationCount = 0 }) => {
  const { user, activeRole, toggleActiveRole, logout } = useAuth();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  return (
    <header className="h-16 bg-darkBg border-b border-darkBg-border flex items-center justify-between px-6 lg:px-8 sticky top-0 z-30">
      {/* Context Page Heading */}
      <div className="flex items-center gap-3">
        <button className="text-zinc-400 hover:text-white lg:hidden">
          <Menu className="w-5 h-5" />
        </button>
        <h1 className="text-base font-bold text-white tracking-tight">
          {TAB_TITLES[activeTab] || 'Workspace'}
        </h1>
      </div>

      {/* Right Navigation Actions */}
      <div className="flex items-center gap-4">
        {/* Mode Indicator Badge */}
        <div className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 ${
          activeRole === 'Buyer' 
            ? 'bg-brand/10 border-brand/25 text-blue-300' 
            : 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300'
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full ${
            activeRole === 'Buyer' ? 'bg-blue-400' : 'bg-emerald-400'
          }`}></span>
          <span>{activeRole} View</span>
        </div>

        {/* Notifications & Chats Quick Links */}
        <div className="flex items-center gap-2">
          {/* Notifications */}
          <button 
            onClick={() => setActiveTab('notifications')}
            title="Notifications"
            className="w-9 h-9 rounded-lg bg-darkBg-card hover:bg-darkBg-hover border border-darkBg-border flex items-center justify-center text-zinc-400 hover:text-white relative transition-colors"
          >
            <Bell className="w-4 h-4" />
            {notificationCount > 0 && (
              <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-blue-400"></span>
            )}
          </button>

          {/* Messages */}
          <button 
            onClick={() => setActiveTab('messages')}
            title="Messages"
            className="w-9 h-9 rounded-lg bg-darkBg-card hover:bg-darkBg-hover border border-darkBg-border flex items-center justify-center text-zinc-400 hover:text-white relative transition-colors"
          >
            <MessageSquare className="w-4 h-4" />
            {messageCount > 0 && (
              <span className="absolute top-2 right-2 w-1.5 h-1.5 rounded-full bg-blue-400"></span>
            )}
          </button>
        </div>

        {/* User profile dropdown info */}
        <div className="relative">
          <div 
            onClick={() => setIsDropdownOpen(!isDropdownOpen)}
            className="flex items-center gap-2.5 border-l border-darkBg-border pl-4 cursor-pointer group"
          >
            <div className="text-left hidden md:block">
              <h5 className="text-xs font-semibold text-white leading-none mb-1 group-hover:text-blue-400 transition-colors">
                {user?.name || 'Guest User'}
              </h5>
              <span className="text-[11px] text-zinc-400 block font-medium">
                {activeRole}
              </span>
            </div>
            <ChevronDown className="w-4 h-4 text-zinc-400 group-hover:text-white transition-colors" />
          </div>

          {/* Profile Dropdown Menu */}
          {isDropdownOpen && (
            <div className="absolute right-0 mt-3 w-48 bg-darkBg-card border border-darkBg-border rounded-xl shadow-xl py-1.5 z-50">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('settings');
                  setIsDropdownOpen(false);
                }}
                className="w-full text-left px-4 py-2 text-xs text-zinc-300 hover:text-white hover:bg-darkBg-hover font-medium transition-colors"
              >
                Profile Settings
              </button>
              <button
                type="button"
                onClick={() => {
                  toggleActiveRole();
                  setIsDropdownOpen(false);
                }}
                className="w-full text-left px-4 py-2 text-xs text-blue-300 hover:text-white hover:bg-brand/20 font-semibold transition-colors border-t border-darkBg-border/60 whitespace-nowrap"
              >
                Switch to {activeRole === 'Buyer' ? 'Seller' : 'Buyer'} View
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onReturnToHomepage) onReturnToHomepage();
                  setIsDropdownOpen(false);
                }}
                className="w-full text-left px-4 py-2 text-xs text-zinc-300 hover:text-white hover:bg-darkBg-hover font-medium transition-colors border-t border-darkBg-border/60"
              >
                Return to Homepage
              </button>
              <button
                type="button"
                onClick={() => {
                  logout();
                  setIsDropdownOpen(false);
                }}
                className="w-full text-left px-4 py-2 text-xs text-red-400 hover:text-red-300 hover:bg-red-500/10 font-semibold transition-colors border-t border-darkBg-border/60"
              >
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;
