"""
Subscription management API endpoints (protected).

Endpoints for managing user subscriptions, creating Stripe checkout sessions,
viewing usage metrics, and accessing billing history.

All endpoints require authentication.
"""

import os
from datetime import date, datetime
from typing import Any

import stripe
from app.api.auth import get_current_user
from app.core.database import get_db
from app.models.billing import (
    BillingHistory,
    PricingTier,
    UsageMetrics,
    UserSubscription,
)
from app.models.actor import UserScript
from app.models.user import User
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

router = APIRouter(prefix="/api/subscriptions", tags=["subscriptions"])

# Configure Stripe
stripe.api_key = os.getenv("STRIPE_SECRET_KEY")


# ============================================================================
# Request/Response Models
# ============================================================================


class SubscriptionResponse(BaseModel):
    """Response model for user subscription details."""

    tier_name: str
    tier_display_name: str
    status: str
    billing_period: str
    current_period_end: datetime | None
    cancel_at_period_end: bool
    has_stripe_customer: bool  # Whether user can access Stripe portal
    # How long a trial would run if this actor started one now: 0 on the web
    # since 2026-12-02 (services/trial_length.py). Every surface prints this
    # number rather than carrying its own.
    trial_days: int = 0
    trial_earned: bool = False
    # The no-card trial switch (app_settings.NO_CARD_TRIAL_ENABLED): when on,
    # checkout asks no card for the trial and the walls say so.
    no_card_trial: bool = False
    # A Stripe trial with no card on the subscription or the customer: without
    # one it ends on its own (missing_payment_method "cancel"), so the app
    # shows a reminder to add one through the billing portal.
    card_needed: bool = False
    # The three days of Plus given at the first read wall (services/taste.py).
    # {had, active, ends_at}. Once had, trial_days is 0: checkout gives no
    # second free stretch, and the walls ask for the money.
    taste: dict[str, Any] | None = None

    class Config:
        from_attributes = True


def _trial_fields(db: Session, user_id: int) -> dict[str, Any]:
    from app.services.trial_length import BASE_TRIAL_DAYS, EARNED_TRIAL_DAYS, trial_days_for

    from app.services import taste

    no_card = no_card_trial_on(db)
    state = taste.status(db, user_id)
    if state["had"]:
        return {"trial_days": 0, "trial_earned": False, "taste": state, "no_card_trial": no_card}
    days = trial_days_for(db, user_id)
    return {
        "trial_days": days,
        "trial_earned": days == EARNED_TRIAL_DAYS and EARNED_TRIAL_DAYS > BASE_TRIAL_DAYS,
        "taste": state,
        "no_card_trial": no_card,
    }


def no_card_trial_on(db: Session) -> bool:
    """The no-card trial switch. Fails closed: a read error keeps the card."""
    from app.services import app_settings

    try:
        return app_settings.get_bool(db, app_settings.NO_CARD_TRIAL_ENABLED, default=False)
    except Exception:
        db.rollback()
        return False


#: subscription id -> (checked at, card on file?). Few people are ever in a
#: trial at once, so this is a handful of entries; ten minutes keeps /me from
#: asking Stripe on every page load, and a card just added shows within that.
_CARD_CACHE: dict[str, tuple[float, bool]] = {}
_CARD_CACHE_SECONDS = 600


def card_on_file(stripe_subscription_id: str) -> bool:
    """True when the subscription or its customer has a default payment
    method, which is what Stripe checks before cancelling a trial that has
    none. Fails open (True): a Stripe hiccup must not nag someone who paid."""
    import time

    hit = _CARD_CACHE.get(stripe_subscription_id)
    if hit and time.time() - hit[0] < _CARD_CACHE_SECONDS:
        return hit[1]
    try:
        sub = stripe.Subscription.retrieve(stripe_subscription_id, expand=["customer"])
        customer = sub.get("customer")
        invoice_settings = (customer.get("invoice_settings") if hasattr(customer, "get") else None) or {}
        has = bool(sub.get("default_payment_method") or invoice_settings.get("default_payment_method"))
    except Exception:
        return True
    _CARD_CACHE[stripe_subscription_id] = (time.time(), has)
    return has


def _card_needed(subscription: UserSubscription) -> bool:
    """A Stripe trial that will stop for want of a card. Someone who chose to
    cancel is not reminded: they already said no."""
    return bool(
        subscription.status == "trialing"
        and subscription.stripe_subscription_id
        and not subscription.cancel_at_period_end
        and not card_on_file(str(subscription.stripe_subscription_id))
    )


class CreateCheckoutSessionRequest(BaseModel):
    """Request to create a Stripe checkout session."""

    tier_id: int
    billing_period: str  # "monthly" or "annual"
    success_url: str
    cancel_url: str
    promo_code: str | None = None  # student/teacher/startup Stripe coupons
    trial: bool = False  # start a Plus trial (first-time Plus members); length is the server's call
    # GA4 client id lifted from the browser's `_ga` cookie. Rides along in Stripe
    # metadata so the webhook can attribute the trial to the same GA4 user who
    # searched and signed up, instead of stranding it as a brand new visitor.
    ga_client_id: str | None = None


class CreateCheckoutSessionResponse(BaseModel):
    """Response with Stripe checkout URL."""

    checkout_url: str


class CreatePortalSessionResponse(BaseModel):
    """Response with Stripe Customer Portal URL."""

    portal_url: str


class UsageLimitsResponse(BaseModel):
    """Response with current usage and limits."""

    ai_searches_used: int
    ai_searches_limit: int
    scene_partner_used: int
    scene_partner_limit: int
    craft_coach_used: int
    craft_coach_limit: int
    scripts_used: int
    scripts_limit: int
    # Full monologue reads, against the asking client's own allowance. Ghost
    # Light: today's, refilled at the phone's midnight (X-Timezone); `limit` is
    # 3 on free and -1 (unlimited) on any paid tier. The web: this month's.
    monologue_reads_used: int = 0
    monologue_reads_limit: int = 3
    #: "day" for Ghost Light, "month" for the web, so a client can word its wall.
    monologue_reads_window: str = "month"


class BillingHistoryItem(BaseModel):
    """Individual billing history record."""

    id: int
    amount_cents: int
    currency: str
    status: str
    description: str | None
    invoice_url: str | None
    created_at: datetime

    class Config:
        from_attributes = True


# ============================================================================
# Endpoints
# ============================================================================


@router.get("/me", response_model=SubscriptionResponse)
async def get_my_subscription(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """
    Get current user's subscription details.

    Returns subscription tier, status, billing period, and renewal date.
    Defaults to Free tier if no subscription exists.

    Requires authentication.
    """
    subscription = db.query(UserSubscription).filter(UserSubscription.user_id == current_user.id).first()
    trial = _trial_fields(db, int(current_user.id))

    if not subscription:
        # Return Free tier by default (even if DB not seeded yet)
        free_tier = db.query(PricingTier).filter(PricingTier.name == "free").first()
        return SubscriptionResponse(
            tier_name="free",
            tier_display_name=free_tier.display_name if free_tier else "Free",
            status="active",
            billing_period="monthly",
            current_period_end=None,
            cancel_at_period_end=False,
            has_stripe_customer=False,
            **trial,
        )

    tier = db.query(PricingTier).get(subscription.tier_id)

    # An expired comp grant (or otherwise inactive sub) should read as Free,
    # matching the benefits the user actually has.
    if not subscription.is_active:
        free_tier = db.query(PricingTier).filter(PricingTier.name == "free").first()
        return SubscriptionResponse(
            tier_name="free",
            tier_display_name=free_tier.display_name if free_tier else "Free",
            status=subscription.status,
            billing_period=subscription.billing_period or "monthly",
            current_period_end=subscription.current_period_end,
            cancel_at_period_end=subscription.cancel_at_period_end or False,
            has_stripe_customer=bool(subscription.stripe_customer_id),
            **trial,
        )

    if not tier:
        # Fallback to free if tier missing (e.g. tier deleted)
        return SubscriptionResponse(
            tier_name="free",
            tier_display_name="Free",
            status=subscription.status,
            billing_period=subscription.billing_period or "monthly",
            current_period_end=subscription.current_period_end,
            cancel_at_period_end=subscription.cancel_at_period_end or False,
            has_stripe_customer=bool(subscription.stripe_customer_id),
            **trial,
        )

    return SubscriptionResponse(
        tier_name=tier.name,
        tier_display_name=tier.display_name,
        status=subscription.status,
        billing_period=subscription.billing_period,
        current_period_end=subscription.current_period_end,
        cancel_at_period_end=subscription.cancel_at_period_end,
        has_stripe_customer=bool(subscription.stripe_customer_id),
        card_needed=_card_needed(subscription),
        **trial,
    )


@router.post("/create-checkout-session", response_model=CreateCheckoutSessionResponse)
async def create_checkout_session(
    request: CreateCheckoutSessionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Create a Stripe Checkout session for subscription.

    Args:
        tier_id: ID of the pricing tier to subscribe to
        billing_period: "monthly" or "annual"
        success_url: URL to redirect to after successful payment
        cancel_url: URL to redirect to if user cancels

    Returns:
        checkout_url: Stripe Checkout URL to redirect user to

    Raises:
        404: If pricing tier not found
        400: If invalid billing period
    """
    # Validate tier exists and is still sold.
    #
    # is_active was only ever a display flag: the pricing page stopped listing a
    # retired tier, and checkout kept accepting its id. Solo was retired on
    # 2026-09-04 with its Stripe prices still live, so a request naming that id
    # would have opened a real subscription to a plan we no longer offer, and
    # Stripe would have taken the money. Retiring a tier has to close the door,
    # not just take down the sign.
    tier = db.query(PricingTier).get(request.tier_id)
    if not tier:
        raise HTTPException(status_code=404, detail="Pricing tier not found")
    if not tier.is_active:
        raise HTTPException(status_code=400, detail="That plan is no longer available")

    # Validate billing period
    if request.billing_period not in ["monthly", "annual"]:
        raise HTTPException(status_code=400, detail="billing_period must be 'monthly' or 'annual'")

    # Get or create Stripe customer
    subscription = db.query(UserSubscription).filter(UserSubscription.user_id == current_user.id).first()

    if subscription and subscription.stripe_customer_id:
        customer_id = subscription.stripe_customer_id
    else:
        # Create new Stripe customer
        customer = stripe.Customer.create(email=current_user.email, metadata={"user_id": current_user.id})
        customer_id = customer.id

    # Get Stripe price ID
    if request.billing_period == "annual":
        price_id = tier.stripe_annual_price_id
    else:
        price_id = tier.stripe_monthly_price_id

    if not price_id:
        raise HTTPException(
            status_code=400,
            detail=f"Stripe price ID not configured for {tier.display_name} {request.billing_period} plan",
        )

    # First-time Plus members can start a free trial: card on file, $0 today,
    # rolls into the Plus period they picked after. No code needed — this replaces the retired
    # FOUNDER3 coupon.
    discounts = []
    trial_period_days: int | None = None
    trial_earned = False
    # After the three-day taste the free stretch has been had: whatever the
    # page asked for, this is a straight purchase at the period they picked.
    if request.trial:
        from app.services import taste

        if taste.had_taste(db, int(current_user.id)):
            request.trial = False
    if request.trial:
        if tier.name != "plus":
            raise HTTPException(
                status_code=400,
                detail="The free trial is only available on the Plus plan.",
            )
        if subscription and subscription.stripe_subscription_id:
            raise HTTPException(
                status_code=400,
                detail="The free trial is only for first-time Plus members.",
            )
        # No trial on the web since 2026-12-02 (services/trial_length.py); when there is one, it
        # rolls into the Plus plan they picked: monthly ($12/mo) or yearly.
        # The length is decided here, never by the client: the request says
        # "trial", not how long. Until 2026-10-31 every trial rolled into
        # monthly, even for someone who had chosen yearly.
        trial = _trial_fields(db, int(current_user.id))
        trial_period_days = trial["trial_days"]
        trial_earned = trial["trial_earned"]

    # Promo codes apply a Stripe coupon (student / teacher / startup discounts).
    if request.promo_code:
        promo = request.promo_code.strip().upper()
        if promo in ("STARTUPS", "STARTUPS24"):
            startups_coupon_id = os.getenv("STRIPE_STARTUPS_COUPON_ID")
            if startups_coupon_id:
                discounts = [{"coupon": startups_coupon_id}]
            else:
                raise HTTPException(
                    status_code=400,
                    detail="Promo code is not configured. Please contact support.",
                )
        elif promo in ("BUSINESS", "ACTINGTEACHER26"):
            # 100% off for 3 months: teachers/coaches (Render: ACTINGTEACHER26=coupon_id)
            business_coupon_id = os.getenv("STRIPE_BUSINESS_COUPON_ID") or os.getenv("ACTINGTEACHER26")
            if business_coupon_id:
                discounts = [{"coupon": business_coupon_id}]
            else:
                raise HTTPException(
                    status_code=400,
                    detail="Promo code is not configured. Please contact support.",
                )
        elif promo in ("STUDENT", "STUDENTACTOR26"):
            # 100% off for 6 months: students (Render: STUDENTACTOR26=coupon_id)
            student_coupon_id = os.getenv("STRIPE_STUDENT_COUPON_ID") or os.getenv("STUDENTACTOR26")
            if student_coupon_id:
                discounts = [{"coupon": student_coupon_id}]
            else:
                raise HTTPException(
                    status_code=400,
                    detail="Promo code is not configured. Please contact support.",
                )
        elif promo in ("STXQ5NU4", "STUDENT50"):
            # Retired 2026-09-16. Students no longer get a percentage off: schools
            # and studios come in as an organisation and their class is granted
            # Plus directly. Named here rather than falling through to "invalid
            # promo code" so a remembered code gets an answer and a next step.
            raise HTTPException(
                status_code=400,
                detail=(
                    "That code has retired. If you are with a school or a studio, "
                    "email canberk@actorrise.com and I will set your class up."
                ),
            )
        else:
            raise HTTPException(status_code=400, detail=f"Invalid promo code: {request.promo_code}")

    # No auto-apply: student/teacher discounts are manual review only (you send codes after approval).

    # Create checkout session
    create_params: dict[str, Any] = {
        "customer": customer_id,
        "payment_method_types": ["card"],
        "line_items": [
            {
                "price": price_id,
                "quantity": 1,
            }
        ],
        "mode": "subscription",
        "success_url": request.success_url,
        "cancel_url": request.cancel_url,
        "metadata": {
            "user_id": current_user.id,
            "tier_id": tier.id,
            "billing_period": request.billing_period,
            # Stripe metadata values must be strings, and it rejects None.
            "ga_client_id": (request.ga_client_id or "")[:100],
            "trial_days": str(trial_period_days or 0),
            "trial_earned": "1" if trial_earned else "0",
        },
    }
    if discounts:
        create_params["discounts"] = discounts

    # Copy the GA4 client id onto the subscription as well as the checkout
    # session. Checkout-session metadata does not propagate, and the later
    # events (trial_converted, trial_cancelled) arrive as invoice/subscription
    # webhooks that can only see the subscription's own metadata.
    subscription_metadata = {
        "user_id": str(current_user.id),
        "ga_client_id": (request.ga_client_id or "")[:100],
    }

    if trial_period_days:
        # Collect the card now, charge nothing until the trial ends, then
        # cancel cleanly if no payment method is on file.
        create_params["subscription_data"] = {
            "trial_period_days": trial_period_days,
            "trial_settings": {"end_behavior": {"missing_payment_method": "cancel"}},
            "metadata": subscription_metadata,
        }
        no_card = no_card_trial_on(db)
        # "if_required" asks for no card when nothing is due today, which a
        # trial is; end_behavior above makes a card-less trial simply stop.
        create_params["payment_method_collection"] = "if_required" if no_card else "always"
        # The terms, said once, above the button. Three of the four people who
        # reached this page between 2026-09-28 and 10-12 left at the card form;
        # a surprise charge is what people fear there, and a charge nobody saw
        # coming comes back as a dispute.
        message = (
            f"No card needed. Free for {trial_period_days} days. Add a card from "
            "your account before then to keep Plus; if you don't, it just stops."
            if no_card
            else f"Free for {trial_period_days} days. Cancel any time from your "
            "account before then and you pay nothing."
        )
        create_params["custom_text"] = {"submit": {"message": message}}
    else:
        create_params["subscription_data"] = {"metadata": subscription_metadata}

    try:
        checkout_session = stripe.checkout.Session.create(**create_params)

        return CreateCheckoutSessionResponse(checkout_url=checkout_session.url)

    except stripe.error.StripeError as e:
        raise HTTPException(status_code=400, detail=f"Stripe error: {str(e)}")


@router.post("/create-portal-session", response_model=CreatePortalSessionResponse)
async def create_portal_session(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """
    Create a Stripe Customer Portal session for managing subscription.

    Allows users to:
    - Update payment method
    - Switch between monthly/annual billing
    - Upgrade/downgrade tier
    - Cancel subscription

    Returns:
        portal_url: Stripe Customer Portal URL to redirect user to

    Raises:
        400: If no active subscription found
    """
    subscription = db.query(UserSubscription).filter(UserSubscription.user_id == current_user.id).first()

    if not subscription or not subscription.stripe_customer_id:
        raise HTTPException(status_code=400, detail="No active subscription found")

    # A card added in the portal must lift the add-a-card ask as soon as they are back,
    # not after card_on_file()'s ten minutes.
    if subscription.stripe_subscription_id:
        _CARD_CACHE.pop(str(subscription.stripe_subscription_id), None)

    try:
        portal_session = stripe.billing_portal.Session.create(
            customer=subscription.stripe_customer_id,
            return_url=os.getenv("NEXT_PUBLIC_APP_URL", "http://localhost:3000") + "/billing",
        )

        return CreatePortalSessionResponse(portal_url=portal_session.url)

    except stripe.error.StripeError as e:
        raise HTTPException(status_code=400, detail=f"Stripe error: {str(e)}")


class ClaimGuestRequest(BaseModel):
    guest_token: str


def _verified_guest_supabase_id(token: str) -> str | None:
    """The guest's Supabase id, asked of Supabase itself, or None.

    verify_supabase_token decodes without checking the signature, which is
    not enough to hand someone a subscription: the token must be one Supabase
    still honours, for a user Supabase calls anonymous."""
    from app.core.security import get_supabase_client

    client = get_supabase_client()
    if client is None:
        raise HTTPException(status_code=503, detail="Auth verification unavailable")
    try:
        found = client.auth.get_user(token)
    except Exception:
        return None
    user = getattr(found, "user", None)
    if user is None or not getattr(user, "is_anonymous", False):
        return None
    return str(user.id)


@router.post("/claim-guest")
async def claim_guest_purchase(
    body: ClaimGuestRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Move what the app's guest session bought onto the account it signed into.

    The app sends the anonymous session's access token, captured just before
    signing in, under the new account's auth. See services/guest_purchase.py."""
    from app.services.guest_purchase import claim_guest

    guest_sid = _verified_guest_supabase_id(body.guest_token)
    if not guest_sid:
        raise HTTPException(status_code=403, detail="Not a guest session")
    guest = db.query(User).filter(User.supabase_id == guest_sid).first()
    if guest is None:
        # The guest never reached the API, so it bought nothing through it.
        return {"moved": False}
    return {"moved": claim_guest(guest, current_user, db)}


@router.get("/usage", response_model=UsageLimitsResponse)
async def get_usage_limits(request: Request, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """
    Get current usage and limits for the user.

    Returns usage for the current month (resets on 1st of each month):
    - AI searches used/limit
    - ScenePartner sessions used/limit
    - CraftCoach sessions used/limit

    Limits are pulled from the user's tier features JSON.
    -1 indicates unlimited usage.

    Requires authentication.
    """
    # Get user's subscription and tier
    subscription = db.query(UserSubscription).filter(UserSubscription.user_id == current_user.id).first()

    # An expired comp or taste still carries the Plus tier id; it reads as
    # free, or the meter says unlimited while the server walls.
    if subscription and subscription.tier_id and subscription.is_active:
        tier = db.query(PricingTier).get(subscription.tier_id)
    else:
        # Default to Free tier
        tier = db.query(PricingTier).filter(PricingTier.name == "free").first()

    if not tier:
        raise HTTPException(status_code=500, detail="Pricing tier not found")

    # Get current month's usage
    today = date.today()
    first_day = today.replace(day=1)

    usage_records = (
        db.query(UsageMetrics)
        .filter(UsageMetrics.user_id == current_user.id, UsageMetrics.date >= first_day)
        .all()
    )

    # Sum up usage for the month (guard against None from DB)
    ai_searches_used = sum((u.ai_searches_count or 0) for u in usage_records)
    scene_partner_used = sum((u.scene_partner_sessions or 0) for u in usage_records)
    craft_coach_used = sum((u.craft_coach_sessions or 0) for u in usage_records)

    # Get limits from tier features
    features = tier.features
    ai_searches_limit = features.get("ai_searches_per_month", 0)
    scene_partner_limit = features.get("scene_partner_sessions", 0)
    craft_coach_limit = features.get("craft_coach_sessions", 0)

    # Script uploads: paid tiers reset monthly; the free tier uses a monotonic
    # lifetime counter. Mirrors the logic in require_script_upload's gate so the
    # client can show the upgrade modal before a user even picks a file.
    scripts_limit = features.get("scene_partner_scripts", 0)
    # An admin override on the account counts here too, as it does in the gate
    # (get_effective_benefits): without it a teacher given unlimited uploads by
    # override was shown the upgrade modal by the page the server would have let
    # them through.
    from app.services.benefits import get_effective_benefits

    try:
        scripts_limit = get_effective_benefits(db, current_user.id, subscription).get(
            "scene_partner_scripts", scripts_limit
        )
    except Exception:
        pass
    # So does a teacher's class, once it is big enough (class_shelf.uploads_unlocked).
    from app.services.class_shelf import uploads_unlocked

    if scripts_limit != -1 and uploads_unlocked(db, current_user):
        scripts_limit = -1
    is_paid = bool(getattr(tier, "monthly_price_cents", 0) and tier.monthly_price_cents > 0)
    if is_paid:
        scripts_used = (
            db.query(func.count(UserScript.id))
            .filter(
                UserScript.user_id == current_user.id,
                UserScript.created_at >= first_day,
            )
            .scalar()
            or 0
        )
    else:
        scripts_used = current_user.total_scripts_uploaded or 0

    # Reads are counted against the asking client's own allowance: the web gets
    # 5 a month, Ghost Light 3 for life. Reporting one client's number to the
    # other is how a Ghost Light user would see "5 of 5 used" against a trial
    # they had never opened. Paid tiers read unlimited (-1).
    from app.middleware.rate_limiting import (
        CLIENT_GHOSTLIGHT,
        distinct_reads,
        free_read_limit,
        normalise_client,
        normalise_device,
        normalise_tz,
    )

    client = normalise_client(request.headers.get("x-client"))
    # This is the endpoint the app polls to paint the wall, so it has to agree
    # with the one that spends the read. If only the spender counted the device,
    # signing out would show three reads left and then refuse the first one.
    # Ghost Light's three are today's, by the phone's own midnight, and
    # tonight's speech is not one of them.
    tz = normalise_tz(request.headers.get("x-timezone"))
    ghostlight = client == CLIENT_GHOSTLIGHT
    exempt = None
    if ghostlight:
        from app.services.tonight import free_tonight_ids

        exempt = free_tonight_ids(db, int(current_user.id), tz)
    monologue_reads_used = distinct_reads(
        int(current_user.id),
        db,
        client=client,
        device_id=normalise_device(request.headers.get("x-device-id")),
        tz=tz,
        exempt=exempt,
    )
    monologue_reads_limit = -1 if is_paid else free_read_limit(client)
    if ghostlight and monologue_reads_limit >= 0:
        # Walled opens write view rows too; the meter says three of three, not five.
        monologue_reads_used = min(monologue_reads_used, monologue_reads_limit)

    return UsageLimitsResponse(
        ai_searches_used=ai_searches_used,
        ai_searches_limit=ai_searches_limit,
        scene_partner_used=scene_partner_used,
        scene_partner_limit=scene_partner_limit,
        craft_coach_used=craft_coach_used,
        craft_coach_limit=craft_coach_limit,
        scripts_used=scripts_used,
        scripts_limit=scripts_limit,
        monologue_reads_used=monologue_reads_used,
        monologue_reads_limit=monologue_reads_limit,
        monologue_reads_window="day" if ghostlight else "month",
    )


@router.get("/billing-history", response_model=list[BillingHistoryItem])
async def get_billing_history(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """
    Get user's billing history.

    Returns the last 12 billing transactions (payments, refunds, etc.)
    with invoice URLs for downloading receipts.

    Requires authentication.
    """
    history = (
        db.query(BillingHistory)
        .filter(BillingHistory.user_id == current_user.id)
        .order_by(BillingHistory.created_at.desc())
        .limit(12)
        .all()
    )

    return history
