import json
import logging
from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .. import models
from ..auth import get_current_user
from ..billing import (
    apply_membership_to_user,
    create_checkout_session,
    find_user_for_whop_payload,
    get_public_plans,
    get_subscription_info,
    get_whop_config,
    sync_user_membership_from_whop,
    verify_whop_webhook_signature,
    _plan_key_from_whop_plan_id,
)
from ..database import get_db

logger = logging.getLogger("cvtomatch.billing.router")
router = APIRouter(prefix="/api/billing", tags=["billing"])


class CheckoutRequest(BaseModel):
    plan_key: str = "yearly"  # "monthly" | "yearly"


@router.get("/plans")
def list_plans():
    cfg = get_whop_config()
    return {
        "billing_enabled": cfg["billing_enabled"],
        "plans": get_public_plans(),
    }


@router.get("/status")
def billing_status(current_user: models.User = Depends(get_current_user)):
    return {
        **get_subscription_info(current_user),
        "plans": get_public_plans(),
    }


@router.post("/checkout")
def start_checkout(
    req: CheckoutRequest,
    current_user: models.User = Depends(get_current_user),
):
    key = (req.plan_key or "yearly").strip().lower()
    if key not in ("monthly", "yearly"):
        raise HTTPException(status_code=400, detail="Invalid plan_key. Choose 'monthly' or 'yearly'.")
    session = create_checkout_session(current_user, plan_key=key)
    return {
        **session,
        "user_email": current_user.email,
    }


@router.post("/verify")
def verify_payment(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    active, message = sync_user_membership_from_whop(db, current_user)
    return {
        "active": active,
        "message": message,
        **get_subscription_info(current_user),
    }


@router.post("/whop/webhook")
async def whop_webhook(request: Request, db: Session = Depends(get_db)):
    raw_body = await request.body()
    cfg = get_whop_config()
    webhook_secret = cfg["webhook_secret"]

    if not webhook_secret:
        logger.error("[billing] WHOP_WEBHOOK_SECRET not configured; rejecting webhook.")
        raise HTTPException(status_code=503, detail="Webhook secret not configured.")

    headers = dict(request.headers)
    if not verify_whop_webhook_signature(raw_body, headers, webhook_secret):
        raise HTTPException(status_code=401, detail="Invalid Whop webhook signature.")

    try:
        payload = json.loads(raw_body.decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON payload.")

    event_id = str(
        headers.get("webhook-id")
        or payload.get("id")
        or f"{payload.get('type') or payload.get('action')}:{int(datetime.utcnow().timestamp())}"
    ).strip()
    event_type = str(payload.get("type") or payload.get("action") or "unknown").strip().lower()
    data = payload.get("data") if isinstance(payload.get("data"), dict) else {}

    # Idempotency check
    existing = db.query(models.BillingEvent).filter(models.BillingEvent.event_id == event_id).first()
    if existing:
        return {"ok": True, "duplicate": True, "event_id": event_id}

    user = find_user_for_whop_payload(db, data)
    mem_id = str(data.get("membership_id") or (data.get("id") if str(data.get("id") or "").startswith("mem_") else "") or "")
    pay_id = str(data.get("id") if str(data.get("id") or "").startswith("pay_") else "")
    amount_val = data.get("final_amount") or data.get("amount") or data.get("total") or "0.00"
    currency_val = str(data.get("currency") or "usd")
    meta = data.get("metadata") if isinstance(data.get("metadata"), dict) else {}
    user_obj = data.get("user") if isinstance(data.get("user"), dict) else {}
    email_val = str(meta.get("cvtomatch_email") or user_obj.get("email") or data.get("email") or "").strip().lower()

    if user:
        if event_type in ("membership.activated", "membership.went_valid", "membership.renewed", "membership.updated"):
            apply_membership_to_user(db, user, data)
        elif event_type in ("payment.succeeded", "payment.completed"):
            plan_obj = data.get("plan") if isinstance(data.get("plan"), dict) else {}
            plan_id = str(data.get("plan_id") or plan_obj.get("id") or user.whop_plan_id or "")
            plan_key = _plan_key_from_whop_plan_id(plan_id)
            user.subscription_status = "active"
            user.subscription_plan = plan_key
            if mem_id:
                user.whop_membership_id = mem_id
            if plan_id:
                user.whop_plan_id = plan_id
            if email_val:
                user.whop_customer_email = email_val
            # Grant conservative period buffer if Whop didn't include period_end
            days = 365 if plan_key == "yearly" else 32
            user.subscription_expires_at = datetime.utcnow() + timedelta(days=days)
            db.commit()
        elif event_type in ("membership.deactivated", "membership.went_invalid", "membership.canceled", "membership.cancelled", "membership.expired"):
            user.subscription_status = "canceled"
            if mem_id:
                user.whop_membership_id = mem_id
            db.commit()
        elif event_type in ("payment.failed",):
            user.subscription_status = "past_due"
            db.commit()

    db.add(models.BillingEvent(
        event_id=event_id,
        event_type=event_type,
        user_id=user.id if user else None,
        email=email_val or (user.email if user else ""),
        membership_id=mem_id,
        payment_id=pay_id,
        amount_usd=str(amount_val),
        currency=currency_val,
        status=str(data.get("status") or ""),
        raw_json=json.dumps(payload)[:16000],
    ))
    db.commit()

    logger.info(f"[billing] Processed Whop webhook {event_type} ({event_id}) matched_user={user.id if user else None}")
    return {"ok": True, "event_id": event_id, "event_type": event_type, "matched_user": bool(user)}
