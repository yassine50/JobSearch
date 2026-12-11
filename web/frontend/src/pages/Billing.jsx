import { useEffect, useState, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Check, Sparkles, ShieldCheck, CreditCard, RefreshCw,
  Crown, ArrowRight, Lock, Zap, LogOut, Calendar,
  Mail, Receipt, AlertCircle, CheckCircle2, XCircle,
  Clock, HelpCircle, Infinity as InfinityIcon, Flame,
  TrendingUp, Target, Shield, CheckCheck
} from 'lucide-react'
import Sidebar from '../components/Sidebar.jsx'
import BrandLogo from '../components/BrandLogo.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { useTheme } from '../context/ThemeContext.jsx'
import { useToast } from '../context/ToastContext.jsx'
import client from '../api/client.js'

const DEFAULT_PLANS = [
  {
    key: 'monthly',
    name: 'Pro Monthly',
    price: 19,
    compare_at: 29,
    interval_label: '/month',
    monthly_equivalent: 19,
    savings_label: 'Save $10/mo',
    badge: '',
    description: 'Full access to every CVtoMatch Pro tool. Cancel anytime in 1 click.',
    cta: 'Start Pro Monthly',
    features: [
      'Unlimited AI ATS Resume Tailoring (1-page PDF)',
      'LinkedIn Recruiter Post Hunter + MX-verified emails',
      'Automated Recruiter Email Outreach & Follow-ups',
      'AI Cover Letter Generator & Interview Prep',
      'Application Tracker & Daily Job Digest',
      'Chrome Extension & Auto-Pilot Watchlists',
    ],
  },
  {
    key: 'yearly',
    name: 'Pro Yearly',
    price: 149,
    compare_at: 228,
    interval_label: '/year',
    monthly_equivalent: 12.42,
    savings_label: 'Save $79 (35% OFF)',
    badge: 'Best Value · Popular',
    description: 'Everything in Pro Monthly — lock in our lowest founding-member rate.',
    cta: 'Claim Founding Offer — $149/yr',
    features: [
      'Everything in Pro Monthly — unlimited access',
      'Only $12.42/mo (save $79 vs monthly billing)',
      'Priority scraper queue & instant job alerts',
      'Multi-resume persona library (unlimited roles)',
      'Dedicated priority email support',
      'Price locked for life while subscribed',
    ],
  },
]

const STATUS_META = {
  admin: {
    label: 'Admin Unlimited',
    sub: 'Full owner access enabled',
    Icon: Crown,
    light: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    dark: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    dot: 'bg-indigo-500',
  },
  active: {
    label: 'Active Subscription',
    sub: 'All Pro features unlocked',
    Icon: CheckCircle2,
    light: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dark: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    dot: 'bg-emerald-500',
  },
  trialing: {
    label: 'Trial Active',
    sub: 'Full Pro access during trial',
    Icon: Clock,
    light: 'bg-blue-50 text-blue-700 border-blue-200',
    dark: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
    dot: 'bg-blue-500',
  },
  past_due: {
    label: 'Payment Past Due',
    sub: 'Please update payment to keep access',
    Icon: AlertCircle,
    light: 'bg-amber-50 text-amber-800 border-amber-200',
    dark: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    dot: 'bg-amber-500',
  },
  canceled: {
    label: 'Subscription Canceled',
    sub: 'Resubscribe to restore workspace access',
    Icon: XCircle,
    light: 'bg-rose-50 text-rose-700 border-rose-200',
    dark: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    dot: 'bg-rose-500',
  },
  free: {
    label: 'Awaiting Activation',
    sub: 'Select a plan below to unlock your account',
    Icon: Lock,
    light: 'bg-amber-50 text-amber-800 border-amber-200',
    dark: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    dot: 'bg-amber-500',
  },
}

const VALUE_COMPARISON = [
  { label: 'Professional ATS Resume Writer', cost: '$150+' },
  { label: 'Cold Email & Outreach Automation', cost: '$49/mo' },
  { label: 'Verified Recruiter Email Finder', cost: '$39/mo' },
  { label: 'Job Tracker & Interview Prep Suite', cost: '$19/mo' },
]

const FAQS = [
  {
    q: 'How fast does my account unlock after paying?',
    a: 'Instantly. Whop confirms your payment in seconds and unlocks your full workspace automatically — or click "Already paid? Verify" anytime.',
  },
  {
    q: 'Can I cancel anytime with no hidden fees?',
    a: 'Yes. Cancel in 1 click inside your Whop portal whenever you land your job. No contracts, no penalties, zero hassle.',
  },
  {
    q: 'Which email should I use at checkout?',
    a: 'Use the same email as your CVtoMatch account for instant automatic activation. If you used a different email, reach us at support@cvtomatch.com.',
  },
]

function formatPlanName(planKey, isAdminFlag) {
  const p = (planKey || '').toLowerCase()
  if (p === 'yearly') return 'Pro Yearly ($149/yr)'
  if (p === 'monthly') return 'Pro Monthly ($19/mo)'
  if (p === 'admin_comp') return 'Complimentary Pro'
  if (p === 'admin' || isAdminFlag) return 'Owner / Admin Plan'
  if (p === 'pro') return 'CVtoMatch Pro'
  return 'Not Subscribed'
}

export default function Billing() {
  const { user, isAuth, updateUser, logout } = useAuth()
  const { theme } = useTheme()
  const isLight = theme === 'light'
  const toast = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [plans, setPlans] = useState(DEFAULT_PLANS)
  const [statusInfo, setStatusInfo] = useState(null)
  const [loadingPlan, setLoadingPlan] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [lastChecked, setLastChecked] = useState(null)
  const [checkoutSuccess] = useState(() => searchParams.get('checkout') === 'success')
  const [guestPreview] = useState(() => {
    try {
      const board = JSON.parse(sessionStorage.getItem('guest_board_jobs') || '[]')
      const posts = JSON.parse(sessionStorage.getItem('guest_linkedin_posts') || '[]')
      return {
        board: Array.isArray(board) ? board : [],
        posts: Array.isArray(posts) ? posts : [],
      }
    } catch {
      return { board: [], posts: [] }
    }
  })
  const totalPreviewCount = guestPreview.board.length + guestPreview.posts.length
  const previewRows = [
    ...guestPreview.posts.slice(0, 4).map((p, idx) => ({
      id: `post-${idx}`,
      type: 'Recruiter Post',
      title: p.role_title || p.title || 'Hiring Software Engineer',
      company: p.company || 'Confidential Hiring Team',
      contact: p.author_name || 'Talent Acquisition Lead',
      email: (Array.isArray(p.recruiter_emails) && p.recruiter_emails[0]) || 'recruiter@company.com',
      location: p.location || 'Remote',
      score: p.role_fit_score || p.match_score || 88,
    })),
    ...guestPreview.board.slice(0, Math.max(0, 5 - Math.min(4, guestPreview.posts.length))).map((j, idx) => ({
      id: `job-${idx}`,
      type: 'Job Match',
      title: j.title || 'Open Role',
      company: j.company || 'Hiring Company',
      contact: 'Direct Apply Link',
      email: 'verified-apply-url',
      location: j.location || 'Remote / Hybrid',
      score: j.match_score || 82,
    })),
  ]

  const refreshStatus = useCallback(async (runVerify = false) => {
    if (!isAuth) return
    setVerifying(true)
    try {
      const res = runVerify
        ? await client.post('/billing/verify')
        : await client.get('/billing/status', { forceRefresh: true })
      const data = res.data || {}
      setStatusInfo(data)
      setLastChecked(new Date())
      if (Array.isArray(data.plans) && data.plans.length) {
        setPlans(data.plans.map(p => {
          const fallback = DEFAULT_PLANS.find(d => d.key === p.key) || {}
          return { ...fallback, ...p }
        }))
      }
      updateUser({
        is_pro: Boolean(data.is_pro),
        subscription_status: data.subscription_status || 'free',
        subscription_plan: data.subscription_plan || '',
        subscription_expires_at: data.subscription_expires_at || null,
        whop_membership_id: data.whop_membership_id || '',
        billing_required: Boolean(data.billing_required),
      })
      if (runVerify) {
        if (data.is_pro || data.active) {
          toast.success(data.message || 'CVtoMatch Pro is active! Welcome aboard.')
        } else {
          toast.info(data.message || 'No active Whop membership found yet. If you just paid, wait a few seconds and try again.')
        }
      }
    } catch {
      if (runVerify) {
        toast.error('Could not verify membership right now. Please try again in a moment.')
      }
    } finally {
      setVerifying(false)
    }
  }, [isAuth, toast, updateUser])

  useEffect(() => {
    client.get('/billing/plans')
      .then(res => {
        if (Array.isArray(res.data?.plans) && res.data.plans.length) {
          setPlans(res.data.plans.map(p => {
            const fallback = DEFAULT_PLANS.find(d => d.key === p.key) || {}
            return { ...fallback, ...p }
          }))
        }
      })
      .catch(() => {})
    if (isAuth) {
      refreshStatus(checkoutSuccess)
    }
  }, [isAuth, checkoutSuccess]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleCheckout = async (planKey) => {
    if (!isAuth) {
      navigate('/login')
      return
    }
    setLoadingPlan(planKey)
    try {
      const res = await client.post('/billing/checkout', { plan_key: planKey })
      const url = res.data?.checkout_url
      if (url) {
        window.location.href = url
      } else {
        toast.error('Could not generate checkout URL. Please try again.')
      }
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Failed to start checkout.')
    } finally {
      setLoadingPlan('')
    }
  }

  const isAdminUser = Boolean(statusInfo?.is_admin ?? user?.is_admin)
  const isPro = Boolean(statusInfo?.is_pro ?? user?.is_pro ?? isAdminUser)
  const rawStatus = (statusInfo?.subscription_status || user?.subscription_status || 'free').toLowerCase()
  const activePlanKey = (statusInfo?.subscription_plan || user?.subscription_plan || '').toLowerCase()
  const membershipId = statusInfo?.whop_membership_id || user?.whop_membership_id || ''
  const expDate = statusInfo?.subscription_expires_at || user?.subscription_expires_at
  const expLabel = expDate
    ? new Date(expDate).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
    : null

  const effectiveStatusKey = isAdminUser && !['monthly', 'yearly'].includes(activePlanKey)
    ? 'admin'
    : (STATUS_META[rawStatus] ? rawStatus : (isPro ? 'active' : 'free'))
  const statusMeta = STATUS_META[effectiveStatusKey]
  const StatusIcon = statusMeta.Icon

  // Theme-aware tokens (immune to index.css dark overrides)
  const pageBg = isLight ? 'bg-[#EEF2F7] text-slate-900' : 'bg-[#050811] text-white'
  const cardBg = isLight
    ? 'bg-white border-slate-200/90 shadow-[0_8px_30px_rgba(15,23,42,0.06)]'
    : 'bg-slate-900/75 border-white/10 shadow-[0_10px_40px_rgba(0,0,0,0.35)]'
  const subBoxBg = isLight
    ? 'bg-slate-50 border-slate-200/80'
    : 'bg-slate-950/60 border-white/[0.08]'
  const headingTxt = isLight ? 'text-slate-900' : 'text-white'
  const bodyTxt = isLight ? 'text-slate-600' : 'text-slate-300'
  const mutedTxt = isLight ? 'text-slate-500' : 'text-slate-400'
  const btnSecondary = isLight
    ? 'bg-white hover:bg-slate-50 border-slate-300 text-slate-700 shadow-sm'
    : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/15 text-slate-200'

  const mainContent = (
    <div className="max-w-5xl mx-auto">
      {/* Stepper for Unpaid / Checkout Flow */}
      {isAuth && !isPro && (
        <div className={`mb-6 px-4 py-3 rounded-2xl border flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-bold ${cardBg}`}>
          <span className="inline-flex items-center gap-1.5 text-emerald-600">
            <CheckCircle2 size={15} />
            1. Account Created
          </span>
          <span className={mutedTxt}>→</span>
          <span className="inline-flex items-center gap-1.5 text-blue-600">
            <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-black flex items-center justify-center">2</span>
            Choose Your Plan &amp; Pay
          </span>
          <span className={mutedTxt}>→</span>
          <span className={`inline-flex items-center gap-1.5 ${mutedTxt}`}>
            <span className="w-5 h-5 rounded-full border border-current text-[10px] font-black flex items-center justify-center">3</span>
            Instant Pro Access
          </span>
        </div>
      )}

      {/* Founding Member Offer Banner */}
      <div className="mb-7 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 text-white px-5 py-3.5 shadow-[0_10px_30px_-8px_rgba(79,70,229,0.5)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 text-sm font-extrabold">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 text-[11px] uppercase tracking-wider shrink-0">
            <Flame size={12} />
            Limited Offer
          </span>
          <span>Founding Member Pricing: Save 35% ($79 OFF) on Pro Yearly — lock it in today!</span>
        </div>
        <span className="text-xs font-bold text-blue-100 shrink-0">
          Regular $228/yr → <strong className="text-white">$149/yr</strong>
        </span>
      </div>

      {/* Marketing Hero (Unpaid) or Billing Header (Pro/Admin) */}
      {!isPro ? (
        <div className="text-center max-w-3xl mx-auto mb-8">
          <h1 className={`text-3xl sm:text-5xl font-black tracking-tight leading-tight ${headingTxt}`}>
            Land More Interviews{' '}
            <span className={isLight ? 'text-blue-600' : 'text-blue-400'}>
              5x Faster with AI
            </span>
          </h1>
          <p className={`text-sm sm:text-base mt-3 leading-relaxed ${bodyTxt}`}>
            Stop sending generic resumes into the void. CVtoMatch tailors your CV to every job, finds MX-verified recruiter emails, and automates outreach so you get hired faster.
          </p>

          {/* Compact Outcome Stats */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-xs font-bold">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border ${cardBg} ${headingTxt}`}>
              <TrendingUp size={13} className="text-emerald-500" />
              Up to 3.4x more recruiter replies
            </span>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border ${cardBg} ${headingTxt}`}>
              <Target size={13} className="text-blue-500" />
              1-page ATS-optimized PDF in 10s
            </span>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border ${cardBg} ${headingTxt}`}>
              <Shield size={13} className="text-indigo-500" />
              MX-verified recruiter emails
            </span>
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border mb-3 ${
              isLight ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
            }`}>
              <Crown size={12} />
              Subscription &amp; Billing
            </div>
            <h1 className={`text-3xl sm:text-4xl font-black tracking-tight ${headingTxt}`}>
              Billing &amp; Plan Details
            </h1>
            <p className={`text-sm sm:text-base mt-1.5 max-w-2xl ${bodyTxt}`}>
              Manage your active membership, inspect billing details, or upgrade to Yearly and save $79.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => refreshStatus(true)}
              disabled={verifying}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-60 ${btnSecondary}`}
            >
              <RefreshCw size={14} className={verifying ? 'animate-spin' : ''} />
              {verifying ? 'Syncing...' : 'Sync Status'}
            </button>
            <button
              onClick={() => navigate('/dashboard')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-sm transition cursor-pointer"
            >
              Workspace
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Post-checkout notice */}
      {checkoutSuccess && !isPro && (
        <div className={`mb-6 p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isLight
            ? 'bg-amber-50 border-amber-200 text-amber-900'
            : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
        }`}>
          <div className="text-sm flex items-start gap-2.5">
            <Clock size={18} className="shrink-0 mt-0.5 text-amber-500" />
            <span>
              <strong>Checkout completed!</strong> We are confirming your payment with Whop. This usually takes a few seconds.
            </span>
          </div>
          <button
            onClick={() => refreshStatus(true)}
            disabled={verifying}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold transition cursor-pointer shrink-0"
          >
            {verifying ? 'Checking...' : 'Refresh Access'}
          </button>
        </div>
      )}

      {/* Subscription Status Card (Shown prominently for Pro/Admin, compact bar for Unpaid) */}
      {isAuth && isPro && (
        <div className={`rounded-2xl border p-5 sm:p-6 mb-8 ${cardBg}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 mb-5 border-b border-dashed border-slate-300/60 dark:border-white/10">
            <div className="flex items-center gap-3.5">
              <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${
                isLight ? statusMeta.light : statusMeta.dark
              }`}>
                <StatusIcon size={22} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`text-lg font-extrabold ${headingTxt}`}>{statusMeta.label}</span>
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    isLight ? statusMeta.light : statusMeta.dark
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
                    Pro Unlocked
                  </span>
                </div>
                <p className={`text-xs mt-0.5 ${mutedTxt}`}>
                  {statusMeta.sub}
                  {lastChecked ? ` · Last synced ${lastChecked.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
                </p>
              </div>
            </div>
            <div className={`text-left sm:text-right text-xs ${mutedTxt}`}>
              <div className="font-semibold uppercase tracking-wider text-[10px]">Workspace Access</div>
              <div className={`text-sm font-extrabold mt-0.5 ${isLight ? 'text-emerald-600' : 'text-emerald-400'}`}>
                ✓ Full Access Enabled
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className={`rounded-xl border p-3.5 ${subBoxBg}`}>
              <div className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider mb-1 ${mutedTxt}`}>
                <Receipt size={12} /> Current Plan
              </div>
              <div className={`text-sm font-extrabold ${headingTxt}`}>
                {formatPlanName(activePlanKey, isAdminUser)}
              </div>
            </div>
            <div className={`rounded-xl border p-3.5 ${subBoxBg}`}>
              <div className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider mb-1 ${mutedTxt}`}>
                <Calendar size={12} /> Access Valid Until
              </div>
              <div className={`text-sm font-extrabold flex items-center gap-1.5 ${headingTxt}`}>
                {expLabel ? expLabel : isAdminUser ? <><InfinityIcon size={15} className="text-indigo-500" />Lifetime (Admin)</> : 'Active (Auto-Renew)'}
              </div>
            </div>
            <div className={`rounded-xl border p-3.5 ${subBoxBg}`}>
              <div className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider mb-1 ${mutedTxt}`}>
                <Mail size={12} /> Account Email
              </div>
              <div className={`text-sm font-bold truncate ${headingTxt}`} title={user?.email || ''}>
                {user?.email || '—'}
              </div>
            </div>
            <div className={`rounded-xl border p-3.5 ${subBoxBg}`}>
              <div className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider mb-1 ${mutedTxt}`}>
                <ShieldCheck size={12} /> Whop Membership
              </div>
              <div className={`text-sm font-bold font-mono truncate ${membershipId ? headingTxt : mutedTxt}`} title={membershipId}>
                {membershipId || (isAdminUser ? 'Not required' : 'Not linked yet')}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Blurred Search Results Unlock Preview (shown if user searched before paying) */}
      {!isPro && totalPreviewCount > 0 && (
        <div className={`mb-8 rounded-3xl border overflow-hidden relative ${cardBg}`}>
          {/* Top Bar */}
          <div className={`px-5 sm:px-6 py-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'
          }`}>
            <div className="flex items-center gap-2.5">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                isLight ? 'bg-blue-100 text-blue-600' : 'bg-blue-500/20 text-blue-300'
              }`}>
                <Lock size={16} />
              </div>
              <div>
                <div className={`text-sm font-black ${headingTxt}`}>
                  {totalPreviewCount} Matching Result{totalPreviewCount === 1 ? '' : 's'} Ready to Unlock
                </div>
                <div className={`text-xs ${mutedTxt}`}>
                  Names, companies, recruiter emails &amp; apply links are blurred until you activate Pro
                </div>
              </div>
            </div>
            <button
              onClick={() => document.getElementById('pricing-cards')?.scrollIntoView({ behavior: 'smooth' })}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold transition cursor-pointer shrink-0"
            >
              <Zap size={13} />
              Unlock All {totalPreviewCount} Results
            </button>
          </div>

          {/* Blurred Rows */}
          <div className="relative p-4 sm:p-5 space-y-2.5">
            {previewRows.map((row) => (
              <div
                key={row.id}
                className={`flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 px-4 py-3.5 rounded-2xl border ${subBoxBg}`}
              >
                <div className="min-w-0 flex-1 select-none pointer-events-none" style={{ filter: 'blur(6px)' }}>
                  <div className={`text-sm font-extrabold truncate ${headingTxt}`}>
                    {row.title}
                  </div>
                  <div className={`text-xs mt-0.5 truncate ${mutedTxt}`}>
                    {row.company} · {row.contact} · {row.email}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                    isLight ? 'bg-slate-100 text-slate-600 border-slate-200' : 'bg-white/5 text-slate-300 border-white/10'
                  }`}>
                    {row.type}
                  </span>
                  <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                    isLight ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  }`}>
                    {row.score}% Match
                  </span>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                    isLight ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  }`}>
                    <Lock size={10} />
                    Locked
                  </span>
                </div>
              </div>
            ))}

            {totalPreviewCount > previewRows.length && (
              <div className={`text-center text-xs font-bold pt-2 ${mutedTxt}`}>
                + {totalPreviewCount - previewRows.length} more hidden matches waiting for you below
              </div>
            )}
          </div>
        </div>
      )}

      {/* Pricing Cards */}
      <div id="pricing-cards" className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {plans.map((plan) => {
          const isYearly = plan.key === 'yearly'
          const isCurrentPlan = isPro && activePlanKey === plan.key

          return (
            <div
              key={plan.key}
              className={`relative rounded-3xl p-6 sm:p-8 flex flex-col border transition-all ${
                isYearly
                  ? isLight
                    ? 'bg-white border-blue-600 ring-4 ring-blue-500/10 shadow-[0_20px_50px_rgba(37,99,235,0.14)]'
                    : 'bg-slate-900 border-blue-500 ring-4 ring-blue-500/15 shadow-[0_20px_55px_rgba(37,99,235,0.22)]'
                  : cardBg
              }`}
            >
              {/* Top Header */}
              <div className="flex items-start justify-between gap-2 mb-4">
                <div>
                  <h2 className={`text-xl font-black ${headingTxt}`}>{plan.name}</h2>
                  <p className={`text-xs mt-1 ${mutedTxt}`}>{plan.description}</p>
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  {plan.badge && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-[10px] font-black uppercase tracking-wider shadow-sm">
                      <Sparkles size={10} />
                      {plan.badge}
                    </span>
                  )}
                  {isCurrentPlan && (
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border ${
                      isLight ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    }`}>
                      <Check size={10} strokeWidth={3} />
                      Current Plan
                    </span>
                  )}
                </div>
              </div>

              {/* Price Box with Anchor Strikethrough */}
              <div className={`rounded-2xl border p-4 mb-6 ${subBoxBg}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      {plan.compare_at && (
                        <span className={`text-sm font-bold line-through ${mutedTxt}`}>
                          ${plan.compare_at}{plan.interval_label}
                        </span>
                      )}
                      {plan.savings_label && (
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wide border ${
                          isLight
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        }`}>
                          {plan.savings_label}
                        </span>
                      )}
                    </div>
                    <div className="flex items-baseline gap-1.5">
                      <span className={`text-4xl sm:text-5xl font-black tracking-tight ${headingTxt}`}>
                        ${plan.price}
                      </span>
                      <span className={`text-sm font-semibold ${mutedTxt}`}>{plan.interval_label}</span>
                    </div>
                  </div>
                </div>
                <div className={`text-xs font-bold mt-2 ${isYearly ? (isLight ? 'text-blue-600' : 'text-blue-400') : mutedTxt}`}>
                  {isYearly
                    ? `Just $${plan.monthly_equivalent}/month billed annually — less than 2 coffees`
                    : 'Founding rate locked · Cancel anytime in 1 click'}
                </div>
              </div>

              {/* Features */}
              <ul className="space-y-3 mb-8 flex-1">
                {(plan.features || []).map((feat, i) => (
                  <li key={i} className={`flex items-start gap-2.5 text-sm font-medium ${bodyTxt}`}>
                    <span className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                      isYearly
                        ? isLight ? 'bg-blue-100 text-blue-600' : 'bg-blue-500/20 text-blue-300'
                        : isLight ? 'bg-slate-200 text-slate-700' : 'bg-white/10 text-slate-200'
                    }`}>
                      <Check size={12} strokeWidth={3} />
                    </span>
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              {/* CTA */}
              <button
                onClick={() => handleCheckout(plan.key)}
                disabled={loadingPlan === plan.key || isCurrentPlan}
                className={`w-full py-4 rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  isCurrentPlan
                    ? isLight
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : isYearly
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-lg shadow-blue-600/25'
                      : isLight
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300 shadow-sm'
                        : 'bg-white hover:bg-slate-100 text-slate-900'
                }`}
              >
                {loadingPlan === plan.key ? (
                  <>
                    <RefreshCw size={15} className="animate-spin" />
                    Opening Secure Whop Checkout...
                  </>
                ) : isCurrentPlan ? (
                  <>
                    <CheckCircle2 size={15} />
                    Active on This Plan
                  </>
                ) : (
                  <>
                    <Zap size={15} />
                    {isPro ? `Switch to ${plan.name}` : (plan.cta || `Get ${plan.name}`)}
                    <ArrowRight size={15} />
                  </>
                )}
              </button>
              {!isCurrentPlan && (
                <div className={`text-center text-[11px] font-medium mt-2.5 ${mutedTxt}`}>
                  Instant unlock · Secured by Whop · Cancel anytime
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* Compact Already-Paid Status Strip for Unpaid Accounts */}
      {isAuth && !isPro && (
        <div className={`mt-6 px-5 py-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${cardBg}`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-bold border ${
              isLight ? statusMeta.light : statusMeta.dark
            }`}>
              <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
              {statusMeta.label}
            </span>
            <span className={mutedTxt}>
              Signed in as <strong className={headingTxt}>{user?.email}</strong> · Use this email at checkout
            </span>
          </div>
          <button
            onClick={() => refreshStatus(true)}
            disabled={verifying}
            className={`inline-flex items-center gap-1.5 font-extrabold transition cursor-pointer shrink-0 disabled:opacity-60 ${
              isLight ? 'text-blue-600 hover:text-blue-700' : 'text-blue-400 hover:text-blue-300'
            }`}
          >
            <RefreshCw size={13} className={verifying ? 'animate-spin' : ''} />
            {verifying ? 'Checking Whop...' : 'Already paid? Verify access'}
          </button>
        </div>
      )}

      {/* Value Stack Comparison */}
      {!isPro && (
        <div className={`mt-8 rounded-3xl border p-6 sm:p-7 ${cardBg}`}>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex-1">
              <div className={`text-[11px] font-black uppercase tracking-wider mb-1 ${isLight ? 'text-blue-600' : 'text-blue-400'}`}>
                Why Smart Job Seekers Choose CVtoMatch Pro
              </div>
              <h3 className={`text-xl font-black mb-4 ${headingTxt}`}>
                Replace $250+ in separate tools with one platform
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {VALUE_COMPARISON.map((row, i) => (
                  <div key={i} className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs ${subBoxBg}`}>
                    <span className={`inline-flex items-center gap-2 font-semibold ${bodyTxt}`}>
                      <CheckCheck size={14} className="text-emerald-500 shrink-0" />
                      {row.label}
                    </span>
                    <span className={`font-bold line-through ml-2 shrink-0 ${mutedTxt}`}>{row.cost}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className={`md:w-56 shrink-0 rounded-2xl border p-5 text-center ${
              isLight ? 'bg-blue-50 border-blue-200' : 'bg-blue-500/10 border-blue-500/30'
            }`}>
              <div className={`text-[11px] font-bold uppercase tracking-wider ${mutedTxt}`}>All Included For</div>
              <div className={`text-4xl font-black mt-1 ${isLight ? 'text-blue-700' : 'text-blue-300'}`}>$12.42</div>
              <div className={`text-xs font-semibold ${bodyTxt}`}>/month on Yearly plan</div>
              <button
                onClick={() => handleCheckout('yearly')}
                disabled={loadingPlan === 'yearly'}
                className="mt-4 w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold transition cursor-pointer"
              >
                Unlock Everything →
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Trust Strip */}
      <div className={`mt-6 p-4 rounded-2xl border flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-semibold ${cardBg} ${mutedTxt}`}>
        <span className="inline-flex items-center gap-1.5">
          <Lock size={14} className="text-emerald-500" />
          256-bit SSL · Secured by Whop
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CreditCard size={14} className="text-blue-500" />
          Card, Apple Pay, Google Pay, PayPal &amp; SEPA
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck size={14} className="text-indigo-500" />
          Cancel anytime · Instant activation
        </span>
      </div>

      {/* Billing FAQ */}
      <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
        {FAQS.map((item, idx) => (
          <div key={idx} className={`rounded-2xl border p-4 ${cardBg}`}>
            <div className={`flex items-start gap-2 text-xs font-extrabold mb-1.5 ${headingTxt}`}>
              <HelpCircle size={14} className="text-blue-500 shrink-0 mt-0.5" />
              <span>{item.q}</span>
            </div>
            <p className={`text-xs leading-relaxed ${mutedTxt}`}>{item.a}</p>
          </div>
        ))}
      </div>
    </div>
  )

  // Distraction-free focused checkout shell for Guests & Unpaid Accounts
  if (!isAuth || !isPro) {
    return (
      <div className={`min-h-screen px-5 sm:px-8 py-6 sm:py-8 transition-colors ${pageBg}`}>
        <div className="max-w-5xl mx-auto mb-6 flex items-center justify-between gap-4">
          <div onClick={() => navigate('/')} className="cursor-pointer">
            <BrandLogo size="md" />
          </div>
          {isAuth ? (
            <button
              onClick={() => { logout(); navigate('/') }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${btnSecondary}`}
            >
              <LogOut size={13} />
              Sign Out
            </button>
          ) : (
            <button
              onClick={() => navigate('/login')}
              className={`px-4 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${btnSecondary}`}
            >
              Sign In
            </button>
          )}
        </div>
        {mainContent}
      </div>
    )
  }

  return (
    <div className={`flex min-h-screen transition-colors ${pageBg}`}>
      <Sidebar />
      <main className="md:ml-64 flex-1 min-w-0 px-5 sm:px-8 lg:px-10 pt-20 md:pt-8 pb-14">
        {mainContent}
      </main>
    </div>
  )
}
