import { useEffect, useState, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Check, Sparkles, ShieldCheck, CreditCard, RefreshCw,
  Crown, ArrowRight, Lock, Zap, LogOut, Calendar,
  Mail, Receipt, AlertCircle, CheckCircle2, XCircle,
  Clock, HelpCircle, Infinity as InfinityIcon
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
    interval_label: '/month',
    monthly_equivalent: 19,
    savings_label: '',
    badge: '',
    description: 'Flexible month-to-month access to every CVtoMatch Pro tool. Cancel anytime.',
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
    interval_label: '/year',
    monthly_equivalent: 12.42,
    savings_label: 'Save $79 (35%)',
    badge: 'Most Popular',
    description: 'Best value for serious job seekers. Two+ months free compared to monthly.',
    features: [
      'Everything in Pro Monthly — unlimited',
      'Save $79/year ($12.42/mo effective rate)',
      'Priority scraper queue & instant alerts',
      'Multi-resume persona library',
      'Dedicated email support',
      'Lock in founding-member pricing',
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
    label: 'No Active Plan',
    sub: 'Choose a plan below to unlock CVtoMatch Pro',
    Icon: Lock,
    light: 'bg-amber-50 text-amber-800 border-amber-200',
    dark: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    dot: 'bg-amber-500',
  },
}

const FAQS = [
  {
    q: 'How quickly does my account unlock after paying?',
    a: 'Instantly. As soon as Whop confirms your payment, your account is unlocked automatically via webhook — or click "Verify Payment" above.',
  },
  {
    q: 'Can I cancel my subscription anytime?',
    a: 'Yes. You can cancel anytime directly inside your Whop customer portal with zero hidden fees or lock-in.',
  },
  {
    q: 'What if I paid using a different email address?',
    a: 'Use the same email as your CVtoMatch login at checkout for instant activation. If you used another email, contact support@cvtomatch.com.',
  },
]

function formatPlanName(planKey, isAdminFlag) {
  const p = (planKey || '').toLowerCase()
  if (p === 'yearly') return 'Pro Yearly ($149/yr)'
  if (p === 'monthly') return 'Pro Monthly ($19/mo)'
  if (p === 'admin_comp') return 'Complimentary Pro'
  if (p === 'admin' || isAdminFlag) return 'Owner / Admin Plan'
  if (p === 'pro') return 'CVtoMatch Pro'
  return 'Free (Locked)'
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
      if (Array.isArray(data.plans) && data.plans.length) setPlans(data.plans)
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
          setPlans(res.data.plans)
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

  // Theme-aware style tokens (100% immune to index.css overrides)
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

  const content = (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border mb-3 ${
            isLight
              ? 'bg-blue-50 text-blue-700 border-blue-200'
              : 'bg-blue-500/15 text-blue-300 border-blue-500/30'
          }`}>
            <Crown size={12} />
            Subscription &amp; Billing
          </div>
          <h1 className={`text-3xl sm:text-4xl font-black tracking-tight ${headingTxt}`}>
            {isPro ? 'Billing & Plan Details' : 'Choose Your CVtoMatch Pro Plan'}
          </h1>
          <p className={`text-sm sm:text-base mt-1.5 max-w-2xl ${bodyTxt}`}>
            {isPro
              ? 'Manage your active membership, inspect billing details, or switch plans anytime.'
              : 'Get full unlimited access to AI resume tailoring, verified recruiter emails, automated outreach, and job tracking.'}
          </p>
        </div>

        {isAuth && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => refreshStatus(true)}
              disabled={verifying}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer disabled:opacity-60 ${btnSecondary}`}
            >
              <RefreshCw size={14} className={verifying ? 'animate-spin' : ''} />
              {verifying ? 'Syncing...' : 'Verify Payment'}
            </button>
            {isPro ? (
              <button
                onClick={() => navigate('/dashboard')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-sm transition cursor-pointer"
              >
                Workspace
                <ArrowRight size={14} />
              </button>
            ) : (
              <button
                onClick={() => { logout(); navigate('/') }}
                className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                  isLight
                    ? 'bg-white hover:bg-rose-50 border-slate-300 text-slate-600 hover:text-rose-600'
                    : 'bg-white/[0.04] hover:bg-rose-500/15 border-white/10 text-slate-300 hover:text-rose-300'
                }`}
                title="Sign out"
              >
                <LogOut size={14} />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            )}
          </div>
        )}
      </div>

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
              <strong>Checkout completed!</strong> We are confirming your payment with Whop. This usually takes a few seconds — click Refresh Access if needed.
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

      {/* Current Subscription Status Card */}
      {isAuth && (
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
                  <span className={`text-lg font-extrabold ${headingTxt}`}>
                    {statusMeta.label}
                  </span>
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    isLight ? statusMeta.light : statusMeta.dark
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${statusMeta.dot}`} />
                    {isPro ? 'Pro Unlocked' : 'Payment Required'}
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
              <div className={`text-sm font-extrabold mt-0.5 ${isPro ? (isLight ? 'text-emerald-600' : 'text-emerald-400') : (isLight ? 'text-amber-600' : 'text-amber-400')}`}>
                {isPro ? '✓ Full Access Enabled' : '🔒 Locked Until Subscribed'}
              </div>
            </div>
          </div>

          {/* 4-column Subscription Metadata Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className={`rounded-xl border p-3.5 ${subBoxBg}`}>
              <div className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider mb-1 ${mutedTxt}`}>
                <Receipt size={12} />
                Current Plan
              </div>
              <div className={`text-sm font-extrabold ${headingTxt}`}>
                {formatPlanName(activePlanKey, isAdminUser)}
              </div>
            </div>

            <div className={`rounded-xl border p-3.5 ${subBoxBg}`}>
              <div className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider mb-1 ${mutedTxt}`}>
                <Calendar size={12} />
                {isPro ? 'Access Valid Until' : 'Renewal Date'}
              </div>
              <div className={`text-sm font-extrabold flex items-center gap-1.5 ${headingTxt}`}>
                {expLabel ? (
                  expLabel
                ) : isAdminUser ? (
                  <>
                    <InfinityIcon size={15} className="text-indigo-500" />
                    Lifetime (Admin)
                  </>
                ) : isPro ? (
                  'Active (Auto-Renew)'
                ) : (
                  '—'
                )}
              </div>
            </div>

            <div className={`rounded-xl border p-3.5 ${subBoxBg}`}>
              <div className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider mb-1 ${mutedTxt}`}>
                <Mail size={12} />
                Account Email
              </div>
              <div className={`text-sm font-bold truncate ${headingTxt}`} title={user?.email || ''}>
                {user?.email || '—'}
              </div>
            </div>

            <div className={`rounded-xl border p-3.5 ${subBoxBg}`}>
              <div className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider mb-1 ${mutedTxt}`}>
                <ShieldCheck size={12} />
                Whop Membership
              </div>
              <div className={`text-sm font-bold font-mono truncate ${membershipId ? headingTxt : mutedTxt}`} title={membershipId}>
                {membershipId || (isAdminUser ? 'Not required' : 'Not linked yet')}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pricing Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {plans.map((plan) => {
          const isYearly = plan.key === 'yearly'
          const isCurrentPlan = isPro && activePlanKey === plan.key

          return (
            <div
              key={plan.key}
              className={`relative rounded-3xl p-6 sm:p-8 flex flex-col border transition-all ${
                isYearly
                  ? isLight
                    ? 'bg-white border-blue-500 ring-2 ring-blue-500/15 shadow-[0_16px_45px_rgba(37,99,235,0.12)]'
                    : 'bg-slate-900 border-blue-500/70 ring-2 ring-blue-500/20 shadow-[0_16px_50px_rgba(37,99,235,0.2)]'
                  : cardBg
              }`}
            >
              {/* Top Badges */}
              <div className="flex items-center justify-between gap-2 mb-4">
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
                      isLight
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    }`}>
                      <Check size={10} strokeWidth={3} />
                      Current Plan
                    </span>
                  )}
                </div>
              </div>

              {/* Price Row */}
              <div className={`rounded-2xl border p-4 mb-6 ${subBoxBg}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-1.5">
                    <span className={`text-4xl sm:text-5xl font-black tracking-tight ${headingTxt}`}>
                      ${plan.price}
                    </span>
                    <span className={`text-sm font-semibold ${mutedTxt}`}>{plan.interval_label}</span>
                  </div>
                  {plan.savings_label && (
                    <span className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${
                      isLight
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                    }`}>
                      {plan.savings_label}
                    </span>
                  )}
                </div>
                <div className={`text-xs font-semibold mt-1.5 ${isYearly ? (isLight ? 'text-blue-600' : 'text-blue-400') : mutedTxt}`}>
                  {isYearly
                    ? `Only $${plan.monthly_equivalent}/month billed annually`
                    : 'Billed monthly · Cancel anytime'}
                </div>
              </div>

              {/* Features List */}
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

              {/* Action Button */}
              <button
                onClick={() => handleCheckout(plan.key)}
                disabled={loadingPlan === plan.key || isCurrentPlan}
                className={`w-full py-3.5 rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                  isCurrentPlan
                    ? isLight
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : isYearly
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-lg shadow-blue-600/20'
                      : isLight
                        ? 'bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300 shadow-sm'
                        : 'bg-white hover:bg-slate-100 text-slate-900'
                }`}
              >
                {loadingPlan === plan.key ? (
                  <>
                    <RefreshCw size={15} className="animate-spin" />
                    Opening Secure Checkout...
                  </>
                ) : isCurrentPlan ? (
                  <>
                    <CheckCircle2 size={15} />
                    Active on This Plan
                  </>
                ) : (
                  <>
                    <Zap size={15} />
                    {isPro ? `Switch to ${plan.name}` : `Get ${plan.name} — $${plan.price}${plan.interval_label}`}
                  </>
                )}
              </button>
            </div>
          )
        })}
      </div>

      {/* Trust Strip */}
      <div className={`mt-6 p-4 rounded-2xl border flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-semibold ${cardBg} ${mutedTxt}`}>
        <span className="inline-flex items-center gap-1.5">
          <Lock size={14} className="text-emerald-500" />
          Secured by Whop Payments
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

  if (!isAuth) {
    return (
      <div className={`min-h-screen px-5 sm:px-8 py-8 transition-colors ${pageBg}`}>
        <div className="max-w-5xl mx-auto mb-8 flex items-center justify-between">
          <div onClick={() => navigate('/')} className="cursor-pointer">
            <BrandLogo size="md" />
          </div>
          <button
            onClick={() => navigate('/login')}
            className={`px-4 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${btnSecondary}`}
          >
            Sign In
          </button>
        </div>
        {content}
      </div>
    )
  }

  return (
    <div className={`flex min-h-screen transition-colors ${pageBg}`}>
      <Sidebar />
      <main className="md:ml-64 flex-1 min-w-0 px-5 sm:px-8 lg:px-10 pt-20 md:pt-8 pb-14">
        {content}
      </main>
    </div>
  )
}
