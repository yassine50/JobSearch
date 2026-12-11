import { useState, useEffect } from 'react'
import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '../context/AuthContext.jsx'
import { ThemeToggle } from '../context/ThemeContext.jsx'
import { prefetchRouteData, clearAllCache } from '../api/client.js'
import BrandLogo from './BrandLogo.jsx'
import {
  LayoutDashboard, Users, KanbanSquare,
  FileText, Mail, Settings, LogOut, Menu, X, Radar, ChevronRight, Search,
  PanelLeftClose, PanelLeftOpen, Lock, ShieldCheck, Crown
} from 'lucide-react'

const ADMIN_EMAILS = [
  'yassineyoussefwx@gmail.com',
  'yassine@test.com',
  'yassineyoussef@gmail.com',
  'yassine.demo@cvtomatch.com',
  'cvtomatch1@gmail.com',
]

function NavContent({ onClose, collapsed = false, onToggleCollapse }) {
  const { user, logout, isAuth } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const handleLogout = () => { clearAllCache(); logout(); navigate('/') }

  const links = [
    { to: '/dashboard',   icon: LayoutDashboard, label: 'Dashboard',          sub: 'Overview & KPIs' },
    { to: '/seeker',      icon: Radar,           label: 'Opportunity Hunter', sub: 'Jobs & Recruiter Posts', badge: 'Live' },
    { to: '/tracker',     icon: KanbanSquare,    label: 'Applications',       sub: 'Kanban & CRM Table' },
    { to: '/coverletter', icon: FileText,        label: 'AI Documents',       sub: 'Tailor CV & Letters' },
    { to: '/email',       icon: Mail,            label: 'Outreach History',   sub: 'Sent & Scheduled' },
    ...(user?.role === 'recruiter' || user?.role === 'both'
      ? [{ to: '/recruiter', icon: Users, label: 'Recruiter Mode', sub: 'Source Talent' }]
      : []),
    { to: '/settings',    icon: Settings,        label: 'Settings',           sub: 'SMTP & Preferences' },
    { to: '/billing',     icon: Crown,           label: user?.is_pro || user?.is_admin ? 'Pro Billing' : 'Upgrade to Pro', sub: user?.is_pro || user?.is_admin ? 'Manage Plan' : '$19/mo · Unlock All', badge: user?.is_pro || user?.is_admin ? 'Pro' : 'Pay' },
  ]

  const userInitial = (user?.name || user?.email || 'U').charAt(0).toUpperCase()

  return (
    <div className={`flex flex-col h-full py-5 ${collapsed ? 'px-2.5' : 'px-4'} bg-[#070B18]/95 backdrop-blur-2xl border-r border-white/[0.07] relative overflow-hidden select-none transition-all duration-200`}>
      {/* Subtle top ambient light */}
      <div className="absolute -top-24 -left-24 w-56 h-56 rounded-full bg-blue-600/15 blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 -right-24 w-48 h-48 rounded-full bg-purple-600/10 blur-3xl pointer-events-none" />

      {/* Brand Header */}
      <div className={`flex items-center ${collapsed ? 'justify-center' : 'justify-between px-2'} mb-5 relative z-10`}>
        {!collapsed && (
          <div
            onClick={() => navigate('/dashboard')}
            className="cursor-pointer group"
          >
            <BrandLogo size="md" />
          </div>
        )}
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar for wider workspace'}
            className="hidden md:flex text-slate-400 hover:text-white transition p-1.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.07] cursor-pointer"
          >
            {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
          </button>
        )}
        {onClose && (
          <button
            onClick={onClose}
            className="md:hidden text-slate-400 hover:text-white transition p-1.5 rounded-lg hover:bg-white/5"
          >
            <X size={18} />
          </button>
        )}
      </div>

      {/* Global Cmd+K Spotlight Search Trigger */}
      <button
        type="button"
        onClick={() => {
          if (onClose) onClose()
          window.dispatchEvent(new CustomEvent('open-command-palette'))
        }}
        title="Quick Command Palette (⌘K)"
        className={`relative z-10 ${collapsed ? 'mx-auto w-11 h-11 justify-center' : 'mx-1 px-3 py-2.5 justify-between'} mb-5 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] hover:border-blue-500/40 flex items-center text-xs text-slate-400 hover:text-white transition cursor-pointer group`}
      >
        <span className="flex items-center gap-2 font-medium">
          <Search size={14} className="text-blue-400 group-hover:scale-110 transition-transform" />
          {!collapsed && <span>Quick Command...</span>}
        </span>
        {!collapsed && (
          <kbd className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-900/90 border border-white/[0.1] text-slate-300">
            ⌘K
          </kbd>
        )}
      </button>

      {/* Section Label */}
      {!collapsed && (
        <div className="px-3 mb-2.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
          Workspace
        </div>
      )}

      {/* Nav Links with Shared Layout Sliding Pill */}
      <nav className="flex flex-col gap-1.5 flex-1 relative z-10">
        {links.map(({ to, icon: Icon, label, badge }) => {
          const isActive =
            location.pathname === to ||
            (to === '/seeker' && location.pathname === '/') ||
            (to !== '/dashboard' && to !== '/seeker' && location.pathname.startsWith(to))
          return (
            <div key={to}>
              <NavLink
                to={to}
                onClick={(e) => {
                  if (!isAuth && to !== '/seeker') {
                    e.preventDefault()
                    if (onClose) onClose()
                    window.dispatchEvent(new CustomEvent('open-auth-gate', {
                      detail: { reason: `Create a Free Account to Access ${label}` }
                    }))
                    return
                  }
                  if (onClose) onClose()
                }}
                onMouseEnter={() => { if (isAuth) prefetchRouteData(to) }}
                onFocus={() => { if (isAuth) prefetchRouteData(to) }}
                title={collapsed ? label : undefined}
                className="relative group block rounded-xl focus:outline-none"
              >
                {isActive && (
                  <motion.div
                    layoutId="sidebar-active-pill"
                    transition={{ type: 'spring', stiffness: 380, damping: 30 }}
                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-blue-600/90 via-indigo-600/85 to-blue-600/80 shadow-lg shadow-blue-600/25 border border-blue-400/30 z-0"
                  />
                )}
                <div
                  className={`relative z-10 flex items-center ${collapsed ? 'justify-center p-2.5' : 'justify-between gap-2 px-3.5 py-2.5'} rounded-xl text-xs transition-colors ${
                    isActive
                      ? 'text-white font-bold'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04] font-medium'
                  }`}
                >
                  <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-3 min-w-0'}`}>
                    <div className={`p-1.5 rounded-lg transition-all duration-200 shrink-0 ${
                      isActive
                        ? 'bg-white/15 text-white scale-105'
                        : 'text-slate-400 group-hover:text-blue-400 group-hover:scale-110 bg-transparent'
                    }`}>
                      <Icon size={15} />
                    </div>
                    {!collapsed && <span className="truncate tracking-tight">{label}</span>}
                  </div>

                  {!collapsed && (badge ? (
                    <span className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full flex items-center gap-1 border shrink-0 ${
                      isActive
                        ? 'bg-white/20 text-white border-white/30'
                        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    }`}>
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      {badge}
                    </span>
                  ) : isActive ? (
                    <motion.span
                      initial={{ opacity: 0, x: -4 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="shrink-0"
                    >
                      <ChevronRight size={13} className="text-white/70" />
                    </motion.span>
                  ) : null)}
                </div>
              </NavLink>
            </div>
          )
        })}
      </nav>

      {/* User Profile Footer */}
      <div className="relative z-10 border-t border-white/[0.06] pt-4 px-0.5 space-y-2.5">
        <div className="flex items-center justify-center">
          <ThemeToggle compact={collapsed} className={collapsed ? '' : 'w-full justify-center'} />
        </div>
        <a
          href="mailto:support@cvtomatch.com"
          title="Contact Support: support@cvtomatch.com"
          className={`flex items-center ${collapsed ? 'justify-center p-2' : 'gap-2.5 px-3 py-2'} rounded-xl bg-blue-500/[0.07] hover:bg-blue-500/[0.14] border border-blue-500/20 text-xs transition`}
        >
          <Mail size={14} className="text-blue-400 shrink-0" />
          {!collapsed && (
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 leading-none">Support Desk</p>
              <p className="text-xs font-bold text-blue-400 truncate mt-0.5">support@cvtomatch.com</p>
            </div>
          )}
        </a>
        {!collapsed && (
          <div className="flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-xl bg-white/[0.02] border border-white/[0.06]">
            <div className="flex items-center gap-1">
              <a
                href="https://www.instagram.com/cvtomatch"
                target="_blank"
                rel="noopener noreferrer"
                title="Instagram @cvtomatch"
                aria-label="CVtoMatch on Instagram"
                className="w-6 h-6 rounded-lg hover:bg-indigo-500/15 flex items-center justify-center text-slate-400 hover:text-indigo-400 transition"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                </svg>
              </a>
              <a
                href="https://www.facebook.com/cvtomatch"
                target="_blank"
                rel="noopener noreferrer"
                title="Facebook @cvtomatch"
                aria-label="CVtoMatch on Facebook"
                className="w-6 h-6 rounded-lg hover:bg-indigo-500/15 flex items-center justify-center text-slate-400 hover:text-indigo-400 transition"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M15.12 5.32H17V2.14A26.11 26.11 0 0 0 14.26 2c-2.72 0-4.58 1.66-4.58 4.7v2.62H6.61v3.56h3.07V22h3.68v-9.12h3.06l.46-3.56h-3.52V6.65c0-1.05.29-1.73 1.76-1.73Z" />
                </svg>
              </a>
              <a
                href="https://www.tiktok.com/@cvtomatch"
                target="_blank"
                rel="noopener noreferrer"
                title="TikTok @cvtomatch"
                aria-label="CVtoMatch on TikTok"
                className="w-6 h-6 rounded-lg hover:bg-indigo-500/15 flex items-center justify-center text-slate-400 hover:text-indigo-400 transition"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1Z" />
                </svg>
              </a>
              <a
                href="https://www.youtube.com/@cvtomatch"
                target="_blank"
                rel="noopener noreferrer"
                title="YouTube @cvtomatch"
                aria-label="CVtoMatch on YouTube"
                className="w-6 h-6 rounded-lg hover:bg-indigo-500/15 flex items-center justify-center text-slate-400 hover:text-indigo-400 transition"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.38.55A3.02 3.02 0 0 0 .5 6.19 31.6 31.6 0 0 0 0 12a31.6 31.6 0 0 0 .5 5.81 3.02 3.02 0 0 0 2.12 2.14c1.88.55 9.38.55 9.38.55s7.5 0 9.38-.55a3.02 3.02 0 0 0 2.12-2.14A31.6 31.6 0 0 0 24 12a31.6 31.6 0 0 0-.5-5.81ZM9.55 15.57V8.43L15.82 12l-6.27 3.57Z" />
                </svg>
              </a>
              <a
                href="https://www.linkedin.com/company/cvtomatch"
                target="_blank"
                rel="noopener noreferrer"
                title="LinkedIn @cvtomatch"
                aria-label="CVtoMatch on LinkedIn"
                className="w-6 h-6 rounded-lg hover:bg-indigo-500/15 flex items-center justify-center text-slate-400 hover:text-indigo-400 transition"
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M6.94 5a2 2 0 1 1-4-.002 2 2 0 0 1 4 .002ZM7 8.48H3V21h4V8.48Zm6.32 0H9.34V21h3.94v-6.57c0-3.66 4.77-4 4.77 0V21H22v-7.93c0-6.17-7.06-5.94-8.72-2.91l.04-1.68Z" />
                </svg>
              </a>
            </div>
            <span className="text-[10px] font-bold text-indigo-400">@cvtomatch</span>
          </div>
        )}
        {isAuth ? (
          <>
            <div className={`flex items-center ${collapsed ? 'justify-center p-2' : 'gap-3 p-2.5'} rounded-xl bg-white/[0.02] border border-white/[0.05]`} title={collapsed ? `${user?.name || 'User'} (${user?.email || ''})` : undefined}>
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-blue-600 to-purple-600 flex items-center justify-center font-extrabold text-xs text-white shrink-0 shadow-sm">
                {userInitial}
              </div>
              {!collapsed && (
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-white truncate">{user?.name || 'User'}</p>
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">{user?.email || ''}</p>
                </div>
              )}
            </div>
            <motion.button
              whileHover={{ x: collapsed ? 0 : 2 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleLogout}
              title="Sign Out"
              className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 transition-all w-full cursor-pointer"
            >
              <LogOut size={14} />
              {!collapsed && <span>Sign Out</span>}
            </motion.button>
          </>
        ) : (
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            type="button"
            onClick={() => {
              if (onClose) onClose()
              window.dispatchEvent(new CustomEvent('open-auth-gate', {
                detail: { reason: 'Create a Free Account or Sign In' }
              }))
            }}
            title="Sign Up or Sign In"
            className="shimmer-btn flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-extrabold text-white bg-gradient-to-r from-blue-600 to-indigo-600 shadow-lg shadow-blue-600/25 border border-blue-400/30 transition-all w-full cursor-pointer"
          >
            <Lock size={13} className="text-amber-300 shrink-0" />
            {!collapsed && <span>Sign Up / Sign In</span>}
          </motion.button>
        )}
      </div>
    </div>
  )
}

export default function Sidebar() {
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar_collapsed') === '1')

  useEffect(() => {
    document.body.classList.toggle('sidebar-collapsed', collapsed)
    localStorage.setItem('sidebar_collapsed', collapsed ? '1' : '0')
  }, [collapsed])

  return (
    <>
      {/* Desktop Fixed Left Sidebar (w-64 = 256px or w-20 = 80px rail) */}
      <aside className={`hidden md:flex flex-col ${collapsed ? 'w-20' : 'w-64'} fixed top-0 left-0 bottom-0 h-full z-20 overflow-y-auto transition-all duration-200`}>
        <NavContent collapsed={collapsed} onToggleCollapse={() => setCollapsed(c => !c)} />
      </aside>

      {/* Mobile Top Bar */}
      <header className="md:hidden fixed top-0 left-0 right-0 z-30 bg-[#070B18]/90 backdrop-blur-xl border-b border-white/[0.07] px-4 h-14 flex items-center justify-between">
        <BrandLogo size="sm" />
        <div className="flex items-center gap-2">
          <ThemeToggle compact />
          <button
            onClick={() => setOpen(true)}
            className="text-slate-300 hover:text-white transition p-2 rounded-xl bg-white/5 hover:bg-white/10"
          >
            <Menu size={18} />
          </button>
        </div>
      </header>

      {/* Mobile Slide-in Drawer */}
      <AnimatePresence>
        {open && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="md:hidden fixed inset-0 bg-black/75 z-40 backdrop-blur-sm"
              onClick={() => setOpen(false)}
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 26, stiffness: 300 }}
              className="md:hidden fixed top-0 left-0 bottom-0 w-72 z-50 overflow-y-auto"
            >
              <NavContent onClose={() => setOpen(false)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
