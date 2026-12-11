import base64
import hashlib
import hmac
import json
import logging
import os
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlencode

import requests
from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session

from . import models
from .auth import get_current_user, is_admin

logger = logging.getLogger("cvtomatch.billing")

WHOP_API_BASE = "https://api.whop.com/api/v1"

DEFAULT_WHOP_ACCOUNT_ID = "biz_vEQ1dcXnqEsFxO"
DEFAULT_WHOP_PRODUCT_ID = "prod_BbCRNtZISFpDT"
DEFAULT_PLAN_MONTHLY_ID = "plan_HBCO1R6K9f2aS"
DEFAULT_PLAN_YEARLY_ID = "plan_WPaD9d6rlsGSM"


def get_whop_config() -> Dict[str, Any]:
    app_url = (os.getenv("PUBLIC_APP_URL") or "https://www.cvtomatch.com").rstrip("/")
    return {
        "api_key": (os.getenv("WHOP_API_KEY") or "").strip(),
        "webhook_secret": (os.getenv("WHOP_WEBHOOK_SECRET") or "").strip(),
        "account_id": (os.getenv("WHOP_ACCOUNT_ID") or DEFAULT_WHOP_ACCOUNT_ID).strip(),
        "product_id": (os.getenv("WHOP_PRODUCT_ID") or DEFAULT_WHOP_PRODUCT_ID).strip(),
        "plan_monthly_id": (os.getenv("WHOP_PLAN_MONTHLY_ID") or DEFAULT_PLAN_MONTHLY_ID).strip(),
        "plan_yearly_id": (os.getenv("WHOP_PLAN_YEARLY_ID") or DEFAULT_PLAN_YEARLY_ID).strip(),
        "billing_enabled": (os.getenv("BILLING_ENABLED", "1") or "1").strip() not in ("0", "false", "no"),
        "app_url": app_url,
    }


def get_public_plans() -> List[Dict[str, Any]]:
    cfg = get_whop_config()
    monthly_id = cfg["plan_monthly_id"]
    yearly_id = cfg["plan_yearly_id"]
    return [
        {
            "key": "monthly",
            "id": monthly_id,
            "name": "Pro Monthly",
            "price": 19,
            "currency": "usd",
            "interval": "month",
            "interval_label": "/month",
            "monthly_equivalent": 19,
            "savings_label": "",
            "badge": "",
            "description": "Full access to every CVtoMatch Pro tool. Cancel anytime.",
            "checkout_url": f"https://whop.com/checkout/{monthly_id}",
            "features": [
                "Unlimited AI ATS Resume Tailoring (1-page PDF)",
                "LinkedIn Recruiter Post Hunter + MX-verified emails",
                "Automated Recruiter Email Outreach & Follow-ups",
                "AI Cover Letter Generator & Interview Prep",
                "Application Tracker & Daily Job Digest",
                "Chrome Extension & Auto-Pilot Watchlists",
            ],
        },
        {
            "key": "yearly",
            "id": yearly_id,
            "name": "Pro Yearly",
            "price": 149,
            "currency": "usd",
            "interval": "year",
            "interval_label": "/year",
            "monthly_equivalent": 12.42,
            "savings_label": "Save 35%",
            "badge": "Best Value",
            "description": "Everything in Pro Monthly, billed annually ($12.42/mo).",
            "checkout_url": f"https://whop.com/checkout/{yearly_id}",
            "features": [
                "Everything in Pro Monthly — unlimited",
                "2+ months free compared to monthly billing",
                "Priority scraper queue & instant alerts",
                "Multi-resume persona library",
                "Dedicated email support",
                "Lock in founding-member pricing",
            ],
        },
    ]


def has_active_subscription(user: Optional[models.User]) -> bool:
    if not user:
        return False
    cfg = get_whop_config()
    if not cfg["billing_enabled"]:
        return True
    if is_admin(user):
        return True
    st = (getattr(user, "subscription_status", "") or "free").strip().lower()
    if st not in ("active", "trialing"):
        return False
    exp = getattr(user, "subscription_expires_at", None)
    if exp is not None:
        now = datetime.utcnow()
        if isinstance(exp, datetime):
            exp_naive = exp.replace(tzinfo=None) if exp.tzinfo else exp
            if exp_naive < now:
                return False
    return True


def get_subscription_info(user: Optional[models.User]) -> Dict[str, Any]:
    if not user:
        return {
            "is_pro": False,
            "subscription_status": "free",
            "subscription_plan": "",
            "subscription_expires_at": None,
            "whop_membership_id": "",
            "billing_required": True,
        }
    active = has_active_subscription(user)
    admin_flag = is_admin(user)
    exp = getattr(user, "subscription_expires_at", None)
    st = (getattr(user, "subscription_status", "") or "free").strip().lower()
    plan = (getattr(user, "subscription_plan", "") or "").strip().lower()
    if admin_flag and st not in ("active", "trialing"):
        st = "active"
        plan = plan or "admin"
    return {
        "is_pro": active,
        "is_admin": admin_flag,
        "subscription_status": st,
        "subscription_plan": plan,
        "subscription_expires_at": exp.isoformat() if isinstance(exp, datetime) else None,
        "whop_membership_id": getattr(user, "whop_membership_id", "") or "",
        "billing_required": get_whop_config()["billing_enabled"] and not active,
    }


def require_active_subscription(current_user: models.User = Depends(get_current_user)) -> models.User:
    if not has_active_subscription(current_user):
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail="An active CVtoMatch Pro subscription is required to use this feature.",
            headers={"X-Billing-Required": "true"},
        )
    return current_user


def _parse_whop_datetime(val: Any) -> Optional[datetime]:
    if not val:
        return None
    if isinstance(val, (int, float)):
        try:
            # Handle milliseconds or seconds
            ts = val / 1000.0 if val > 1e12 else float(val)
            return datetime.fromtimestamp(ts, tz=timezone.utc).replace(tzinfo=None)
        except Exception:
            return None
    s = str(val).strip()
    if not s:
        return None
    try:
        if s.endswith("Z"):
            s = s[:-1] + "+00:00"
        dt = datetime.fromisoformat(s)
        return dt.astimezone(timezone.utc).replace(tzinfo=None) if dt.tzinfo else dt
    except Exception:
        return None


def _plan_key_from_whop_plan_id(plan_id: str) -> str:
    cfg = get_whop_config()
    if not plan_id:
        return "monthly"
    if plan_id == cfg["plan_yearly_id"]:
        return "yearly"
    if plan_id == cfg["plan_monthly_id"]:
        return "monthly"
    return "pro"


def _normalize_whop_status(raw_status: str) -> str:
    s = (raw_status or "").strip().lower()
    if s in ("active", "completed", "valid"):
        return "active"
    if s in ("trialing", "trial"):
        return "trialing"
    if s in ("past_due", "unresolved", "unpaid"):
        return "past_due"
    if s in ("canceled", "cancelled", "expired", "invalid", "deactivated", "refunded", "churned"):
        return "canceled"
    return "free"


def _whop_headers() -> Dict[str, str]:
    cfg = get_whop_config()
    if not cfg["api_key"]:
        raise RuntimeError("WHOP_API_KEY is not configured on the server.")
    return {
        "Authorization": f"Bearer {cfg['api_key']}",
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "CVtoMatch/2.0",
    }


def create_checkout_session(user: models.User, plan_key: str = "yearly") -> Dict[str, Any]:
    cfg = get_whop_config()
    key = "yearly" if (plan_key or "").strip().lower() == "yearly" else "monthly"
    plan_id = cfg["plan_yearly_id"] if key == "yearly" else cfg["plan_monthly_id"]
    redirect_url = f"{cfg['app_url']}/billing?checkout=success&plan={key}"
    fallback_qs = urlencode({"email": user.email}) if user.email else ""
    fallback_url = f"https://whop.com/checkout/{plan_id}" + (f"?{fallback_qs}" if fallback_qs else "")

    if not cfg["api_key"]:
        return {"checkout_url": fallback_url, "plan_id": plan_id, "plan_key": key, "session_id": ""}

    payload = {
        "plan_id": plan_id,
        "redirect_url": redirect_url,
        "metadata": {
            "cvtomatch_user_id": str(user.id),
            "cvtomatch_email": (user.email or "").strip().lower(),
            "plan_key": key,
        },
    }
    try:
        resp = requests.post(
            f"{WHOP_API_BASE}/checkout_configurations",
            headers=_whop_headers(),
            json=payload,
            timeout=15,
        )
        if resp.status_code in (200, 201):
            data = resp.json() or {}
            purchase_url = (data.get("purchase_url") or data.get("url") or "").strip()
            if purchase_url:
                return {
                    "checkout_url": purchase_url,
                    "plan_id": plan_id,
                    "plan_key": key,
                    "session_id": data.get("id") or "",
                }
        logger.warning(f"[billing] checkout_configurations returned {resp.status_code}: {resp.text[:300]}")
    except Exception as exc:
        logger.warning(f"[billing] checkout_configurations request failed: {exc}")

    return {"checkout_url": fallback_url, "plan_id": plan_id, "plan_key": key, "session_id": ""}


def apply_membership_to_user(db: Session, user: models.User, mem: Dict[str, Any]) -> bool:
    """Applies a Whop membership dict to a User record. Returns True if user became active/updated."""
    raw_status = str(mem.get("status") or "")
    norm_status = _normalize_whop_status(raw_status)
    mem_id = str(mem.get("id") or "")
    plan_obj = mem.get("plan") if isinstance(mem.get("plan"), dict) else {}
    plan_id = str(mem.get("plan_id") or plan_obj.get("id") or "")
    user_obj = mem.get("user") if isinstance(mem.get("user"), dict) else {}
    whop_uid = str(mem.get("user_id") or user_obj.get("id") or "")
    whop_email = str(user_obj.get("email") or mem.get("email") or "").strip().lower()
    exp = _parse_whop_datetime(mem.get("renewal_period_end") or mem.get("expires_at") or mem.get("period_end"))

    # Keep active if Whop says valid=True even if status naming differs
    if mem.get("valid") is True and norm_status == "free":
        norm_status = "active"

    user.subscription_status = norm_status
    if norm_status in ("active", "trialing"):
        user.subscription_plan = _plan_key_from_whop_plan_id(plan_id)
    if mem_id:
        user.whop_membership_id = mem_id
    if plan_id:
        user.whop_plan_id = plan_id
    if whop_uid:
        user.whop_user_id = whop_uid
    if whop_email:
        user.whop_customer_email = whop_email
    if exp is not None:
        user.subscription_expires_at = exp

    db.commit()
    db.refresh(user)
    return has_active_subscription(user)


def sync_user_membership_from_whop(db: Session, user: models.User) -> Tuple[bool, str]:
    """
    On-demand sync: checks Whop API for any active/trialing membership belonging to this user
    (matched by metadata.cvtomatch_user_id, whop_membership_id, or email).
    """
    cfg = get_whop_config()
    if not cfg["api_key"]:
        return has_active_subscription(user), "Billing API key is not configured on the server."

    target_email = (user.email or "").strip().lower()
    target_uid = str(user.id)
    target_mem_id = (user.whop_membership_id or "").strip()

    try:
        resp = requests.get(
            f"{WHOP_API_BASE}/memberships",
            headers=_whop_headers(),
            params={"account_id": cfg["account_id"], "first": 50},
            timeout=15,
        )
        if resp.status_code != 200:
            logger.warning(f"[billing] sync memberships failed: {resp.status_code} {resp.text[:300]}")
            return has_active_subscription(user), "Could not reach Whop right now. Please try again shortly."
        items = (resp.json() or {}).get("data") or []
    except Exception as exc:
        logger.warning(f"[billing] sync memberships error: {exc}")
        return has_active_subscription(user), "Could not reach Whop right now. Please try again shortly."

    matched: List[Dict[str, Any]] = []
    for mem in items:
        if not isinstance(mem, dict):
            continue
        meta = mem.get("metadata") if isinstance(mem.get("metadata"), dict) else {}
        mem_user = mem.get("user") if isinstance(mem.get("user"), dict) else {}
        mem_email = str(mem_user.get("email") or mem.get("email") or meta.get("cvtomatch_email") or "").strip().lower()
        meta_uid = str(meta.get("cvtomatch_user_id") or "")
        mem_id = str(mem.get("id") or "")

        if (target_mem_id and mem_id == target_mem_id) or (meta_uid and meta_uid == target_uid) or (target_email and mem_email == target_email):
            matched.append(mem)

    if not matched:
        return has_active_subscription(user), "No active Whop membership found for this email yet."

    # Prefer active/trialing memberships over canceled ones
    active_first = sorted(
        matched,
        key=lambda m: 0 if (_normalize_whop_status(str(m.get("status") or "")) in ("active", "trialing") or m.get("valid") is True) else 1,
    )
    is_now_active = apply_membership_to_user(db, user, active_first[0])
    if is_now_active:
        return True, "Your CVtoMatch Pro subscription is active!"
    return False, "Membership found, but it is not currently active."


def verify_whop_webhook_signature(raw_body: bytes, headers: Dict[str, str], secret: str, tolerance_seconds: int = 300) -> bool:
    """
    Verifies Whop webhook signature (Standard Webhooks format).
    IMPORTANT: Whop secrets start with `ws_` and use the RAW UTF-8 bytes directly
    as the HMAC-SHA256 key (NOT base64-decoded like `whsec_`).
    """
    if not secret:
        return False
    lower_headers = {k.lower(): v for k, v in headers.items()}
    msg_id = (lower_headers.get("webhook-id") or "").strip()
    msg_ts = (lower_headers.get("webhook-timestamp") or "").strip()
    sig_header = (lower_headers.get("webhook-signature") or "").strip()
    if not msg_id or not msg_ts or not sig_header:
        return False

    try:
        ts_int = int(msg_ts)
    except ValueError:
        return False
    if abs(time.time() - ts_int) > tolerance_seconds:
        logger.warning("[billing] Webhook timestamp outside tolerance window.")
        return False

    signed_content = f"{msg_id}.{msg_ts}.".encode("utf-8") + raw_body
    key_bytes = secret.encode("utf-8")
    digest = hmac.new(key_bytes, signed_content, hashlib.sha256).digest()
    expected_b64 = base64.b64encode(digest).decode("utf-8")

    # Header may contain space-delimited versioned signatures, e.g. "v1,abc= v1,def="
    for part in sig_header.split(" "):
        part = part.strip()
        if not part:
            continue
        pieces = part.split(",", 1)
        if len(pieces) != 2:
            continue
        ver, provided_sig = pieces[0].strip(), pieces[1].strip()
        if ver == "v1" and hmac.compare_digest(provided_sig, expected_b64):
            return True
    return False


def find_user_for_whop_payload(db: Session, data: Dict[str, Any]) -> Optional[models.User]:
    meta = data.get("metadata") if isinstance(data.get("metadata"), dict) else {}
    uid = str(meta.get("cvtomatch_user_id") or "").strip()
    if uid.isdigit():
        u = db.query(models.User).filter(models.User.id == int(uid)).first()
        if u:
            return u

    mem_id = str(data.get("membership_id") or data.get("id") or "").strip()
    if mem_id.startswith("mem_"):
        u = db.query(models.User).filter(models.User.whop_membership_id == mem_id).first()
        if u:
            return u

    user_obj = data.get("user") if isinstance(data.get("user"), dict) else {}
    email = str(
        meta.get("cvtomatch_email")
        or user_obj.get("email")
        or data.get("email")
        or ""
    ).strip().lower()
    if email:
        u = db.query(models.User).filter(models.User.email == email).first()
        if u:
            return u
    return None
