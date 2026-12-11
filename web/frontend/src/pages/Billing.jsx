import { useEffect, useState, useCallback } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  Check, Sparkles, ShieldCheck, CreditCard, RefreshCw,
  Crown, ArrowRight, Lock, Zap, LogOut
} from 'lucide-react'
import Sidebar from '../components/Sidebar.jsx'
import BrandLogo from '../components/BrandLogo.jsx'
import { useAuth } from '../context/AuthContext.jsx'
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
    description: 'Full access to every CVtoMatch Pro tool. Cancel anytime.',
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
    savings_label: 'Save 35%',
    badge: 'Best Value',
    description: 'Everything in Pro Monthly, billed annually ($12.42/mo).',
    features: [
      'Everything in Pro Monthly — unlimited',
      '2+ months free compared to monthly billing',
      'Priority scraper queue & instant alerts',
      'Multi-resume persona library',
      'Dedicated email support',
      'Lock in founding-member pricing',
    ],
  },
]

export default function Billing() {
  const { user, isAuth, updateUser, logout } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const [plans, setPlans] = useState(DEFAULT_PLANS)
  const [statusInfo, setStatusInfo] = useState(null)
  const [loadingPlan, setLoadingPlan] = useState('')
  const [verifying, setVerifying] = useState(false)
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
      if (Array.isArray(data.plans) && data.plans.length) setPlans(data.plans)
      updateUser({
        is_pro: Boolean(data.is_pro),
        subscription_status: data.subscription_status || 'free',
        subscription_plan: data.subscription_plan || '',
        subscription_expires_at: data.subscription_expires_at || null,
        billing_required: Boolean(data.billing_required),
      })
      if (runVerify) {
        if (data.is_pro || data.active) {
          toast.success(data.message || 'CVtoMatch Pro is active! Welcome aboard.')
        } else {
          toast.info(data.message || 'Payment not confirmed yet. Wait a few seconds and click Verify again.')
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

  const isPro = Boolean(statusInfo?.is_pro ?? user?.is_pro ?? user?.is_admin)
  const expDate = statusInfo?.subscription_expires_at || user?.subscription_expires_at
  const expLabel = expDate ? new Date(expDate).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : null

  const content = (
    <div className="max-w-5xl mx-auto">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/25 text-blue-300 text-xs font-bold mb-3">
            <Crown size={13} />
            CVtoMatch Pro Membership
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
            {isPro ? 'Your Pro Plan is Active' : 'Unlock Your Unfair Job Search Advantage'}
          </h1>
          <p className="text-slate-400 text-sm sm:text-base mt-2 max-w-2xl">
            {isPro
              ? 'You have full unlimited access to AI CV tailoring, recruiter outreach, post hunting, and tracking.'
              : 'Subscribe once to unlock AI ATS resume tailoring, verified recruiter emails, automated outreach, and your full job command center.'}
          </p>
        </div>

        {isAuth && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => refreshStatus(true)}
              disabled={verifying}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-xs font-bold text-slate-200 transition cursor-pointer disabled:opacity-60"
            >
              <RefreshCw size={14} className={verifying ? 'animate-spin' : ''} />
              {verifying ? 'Checking...' : 'Verify Payment'}
            </button>
            {!isPro && (
              <button
                onClick={() => { logout(); navigate('/') }}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white/[0.03] hover:bg-red-500/15 border border-white/[0.08] text-xs font-semibold text-slate-400 hover:text-red-300 transition cursor-pointer"
                title="Sign out"
              >
                <LogOut size={14} />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Post-checkout banner */}
      {checkoutSuccess && !isPro && (
        <div className="mb-6 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm text-amber-200">
            <strong>Thanks for completing checkout!</strong> We are confirming your payment with Whop. This usually takes a few seconds.
          </div>
          <button
            onClick={() => refreshStatus(true)}
            disabled={verifying}
            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold transition cursor-pointer shrink-0"
          >
            {verifying ? 'Verifying...' : 'Refresh Access'}
          </button>
        </div>
      )}

      {/* Active Subscription Banner */}
      {isPro && (
        <div className="mb-8 p-5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center text-emerald-300 shrink-0">
              <ShieldCheck size={20} />
            </div>
            <div>
              <div className="text-sm font-extrabold text-emerald-200">
                Active Plan: {(statusInfo?.subscription_plan || user?.subscription_plan || 'pro').toUpperCase()}
              </div>
              <div className="text-xs text-emerald-300/80 mt-0.5">
                {user?.is_admin && !expLabel
                  ? 'Owner / Admin unlimited access enabled.'
                  : expLabel
                    ? `Current billing period valid until ${expLabel}.`
                    : 'Your Pro access is active.'}
              </div>
            </div>
          </div>
          <button
            onClick={() => navigate('/dashboard')}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold transition cursor-pointer shrink-0"
          >
            Go to Workspace
            <ArrowRight size={14} />
          </button>
        </div>
      )}

      {/* Pricing Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {plans.map((plan) => {
          const isYearly = plan.key === 'yearly'
          return (
            <div
              key={plan.key}
              className={`relative rounded-3xl p-6 sm:p-8 flex flex-col border transition-all ${
                isYearly
                  ? 'bg-gradient-to-b from-blue-600/15 via-[#0B1224] to-[#070B18] border-blue-500/50 shadow-[0_0_40px_-10px_rgba(59,130,246,0.35)]'
                  : 'bg-[#090E1D] border-white/[0.1]'
              }`}
            >
              {plan.badge && (
                <div className="absolute -top-3 right-6 inline-flex items-center gap-1 px-3 py-1 rounded-full bg-gradient-to-r from-blue-500 to-indigo-500 text-white text-[11px] font-black uppercase tracking-wider shadow-lg">
                  <Sparkles size={11} />
                  {plan.badge}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 mb-3">
                <h2 className="text-xl font-extrabold text-white">{plan.name}</h2>
                {plan.savings_label && (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-extrabold">
                    {plan.savings_label}
                  </span>
                )}
              </div>

              <div className="flex items-baseline gap-1.5 mb-2">
                <span className="text-4xl sm:text-5xl font-black text-white">${plan.price}</span>
                <span className="text-sm font-semibold text-slate-400">{plan.interval_label}</span>
              </div>
              {isYearly && (
                <div className="text-xs font-semibold text-blue-300 mb-3">
                  Only ${plan.monthly_equivalent}/month billed annually
                </div>
              )}
              <p className="text-sm text-slate-400 mb-6">{plan.description}</p>

              <ul className="space-y-3 mb-8 flex-1">
                {(plan.features || []).map((feat, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-sm text-slate-200">
                    <span className="mt-0.5 w-5 h-5 rounded-full bg-blue-500/15 text-blue-300 flex items-center justify-center shrink-0">
                      <Check size={12} strokeWidth={3} />
                    </span>
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              <button
                onClick={() => handleCheckout(plan.key)}
                disabled={loadingPlan === plan.key}
                className={`w-full py-3.5 rounded-2xl text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60 ${
                  isYearly
                    ? 'bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-400 hover:to-indigo-400 text-white shadow-lg shadow-blue-600/25'
                    : 'bg-white/[0.08] hover:bg-white/[0.14] text-white border border-white/[0.12]'
                }`}
              >
                {loadingPlan === plan.key ? (
                  <>
                    <RefreshCw size={15} className="animate-spin" />
                    Opening Secure Checkout...
                  </>
                ) : (
                  <>
                    <Zap size={15} />
                    {isPro ? `Switch to ${plan.name}` : `Subscribe — $${plan.price}${plan.interval_label}`}
                  </>
                )}
              </button>
            </div>
          )
        })}
      </div>

      {/* Trust Footer */}
      <div className="mt-8 p-4 rounded-2xl bg-white/[0.02] border border-white/[0.07] flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <Lock size={13} className="text-emerald-400" />
          Secured by Whop Payments
        </span>
        <span className="inline-flex items-center gap-1.5">
          <CreditCard size={13} className="text-blue-400" />
          Card, Apple Pay, Google Pay, PayPal &amp; SEPA
        </span>
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck size={13} className="text-indigo-400" />
          Cancel anytime · Instant activation
        </span>
      </div>

      {isAuth && !isPro && (
        <p className="text-center text-xs text-slate-500 mt-4">
          Signed in as <span className="text-slate-300 font-semibold">{user?.email}</span>. Use the same email at checkout for instant activation.
        </p>
      )}
    </div>
  )

  if (!isAuth) {
    return (
      <div className="min-h-screen bg-[#050811] text-white px-5 sm:px-8 py-8">
        <div className="max-w-5xl mx-auto mb-8 flex items-center justify-between">
          <div onClick={() => navigate('/')} className="cursor-pointer">
            <BrandLogo size="md" />
          </div>
          <button
            onClick={() => navigate('/login')}
            className="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-xs font-bold text-white transition cursor-pointer"
          >
            Sign In
          </button>
        </div>
        {content}
      </div>
    )
  }

  return (
    <div className="flex min-h-screen bg-[#050811] text-white">
      <Sidebar />
      <main className="md:ml-64 flex-1 min-w-0 px-5 sm:px-8 lg:px-10 pt-20 md:pt-10 pb-14">
        {content}
      </main>
    </div>
  )
}
