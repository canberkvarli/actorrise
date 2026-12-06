"use client";

import { useState } from "react";
import Link from "next/link";

import { ClassRoute } from "@/components/billing/ClassRoute";
import { useSubscription } from "@/hooks/useSubscription";
import { trackPaywallCtaClicked, trackWallAppClicked } from "@/lib/analytics";
import { appStoreUrl } from "@/lib/appStore";
import { BRAND } from "@/lib/brand";
import {
  PLUS_ANNUAL,
  PLUS_MONTHLY,
  PLUS_PER_MONTH_ON_ANNUAL,
  plusOffer,
  type WallKind,
} from "@/lib/paywall/offer";
import { useLocale, useT, type MessageKey } from "@/lib/i18n";
import { chargeDateIn, useTrialText } from "@/components/billing/trialText";

/** lib/paywall/offer.ts's PLUS_GAINS, said in the reader's language. */
const GAIN_KEYS: Record<WallKind, MessageKey> = {
  read: "appAccountPlusOffer.gainRead",
  search: "appAccountPlusOffer.gainSearch",
  rehearse: "appAccountPlusOffer.gainRehearse",
  sides: "appAccountPlusOffer.gainSides",
};
const GAIN_ORDER: WallKind[] = ["read", "search", "rehearse", "sides"];

interface PlusOfferProps {
  /** The gate, for ?from= and analytics. */
  feature: string;
  /** What they ran into: the list leads with it. */
  lead: WallKind;
  /** The quiet way out. Left off on an inline wall, which has nothing to close. */
  onDismiss?: () => void;
  dismissLabel?: string;
  /**
   * Offer the iPhone app as a second, quieter door. The read walls only
   * (Canberk, 2026-12-06): over 30 days the app's own price screen got 9 of 56
   * free people to tap buy, the web read walls 6 of 89. One sentence on every
   * device: it names the iPhone, so a desktop reader knows where it lives, and
   * the App Store page opens on a desktop too. No promise of free reads or a
   * trial length; the app has its own limit.
   */
  appDoor?: boolean;
}

/**
 * The offer every hard wall makes, one block shared by the inline read wall,
 * the read gate card and the two dialogs. It is the stub of the /checkout
 * ticket: the same printed rows, label, dotted leader, figure, so the actor
 * who taps it lands on the same account set larger.
 *
 * One plan, month to month, the year one tap under it (lib/paywall/offer.ts).
 * The day the card is charged is printed, because no email goes out before it (lib/paywall/offer.ts).
 *
 * Carries no theatre tokens of its own: every host already binds them.
 */
export function PlusOffer({ feature, lead, onDismiss, dismissLabel, appDoor }: PlusOfferProps) {
  const { subscription } = useSubscription();
  const tier = subscription?.tier_name ?? "free";
  const words = useTrialText();
  const t = useT();
  const locale = useLocale();
  // The date is read once per mount, so the printed day does not move under
  // a wall left open past midnight.
  const [now] = useState(() => new Date());
  // Links only: the words are built below in the reader's language.
  const links = plusOffer(feature, words, now);
  const thenMonthly = t("appAccountPlusOffer.thenMonthly", { monthly: PLUS_MONTHLY });
  const on = chargeDateIn(locale, now, words.days);
  const offer = {
    href: links.href,
    annualHref: links.annualHref,
    perMonth: PLUS_MONTHLY,
    perMonthNote: t("appAccountPlusOffer.perMonthNoteMonthly"),
    cta: words.tasted
      ? t("appAccountPlusOffer.keepPlusMonth", { monthly: PLUS_MONTHLY })
      : words.noTrial
        ? t("appAccountBilling.getPlusMonthly", { price: PLUS_MONTHLY })
        : t("appAccountTrial.cta", { short: words.short }),
    rows: (words.noTrial
      ? [[t("appAccountPlusOffer.today"), PLUS_MONTHLY]]
      : [
          [t("appAccountPlusOffer.today"), "$0"],
          [on, thenMonthly],
        ]) as [string, string][],
    fine: words.noTrial
      ? t("appAccountPlusOffer.fineTasted")
      : subscription?.no_card_trial
        ? t("appAccountPlusOffer.fineNoCard", { date: on })
        : t("appAccountPlusOffer.fine", { date: on }),
    annualLabel: t("appAccountPlusOffer.annual", {
      annual: PLUS_ANNUAL,
      perMonth: PLUS_PER_MONTH_ON_ANNUAL,
    }),
  };
  const gains = [lead, ...GAIN_ORDER.filter((k) => k !== lead)];

  return (
    <div className="t-plus">
      <ul className="t-modal__list">
        {gains.map((gain) => (
          <li key={gain} className="t-modal__item">
            {t(GAIN_KEYS[gain])}
          </li>
        ))}
      </ul>

      <p className="t-plus__price">
        <span className="t-plus__figure">{offer.perMonth}</span>
        <span className="t-plus__per">{offer.perMonthNote}</span>
      </p>
      {/* A reason to trust a name nobody knows yet (Canberk, 2026-11-26).
          Shown with it, the walls log WALL_VARIANT "wall_monthly_b". */}
      <p className="t-plus__trust">{t("appAccountPlusOffer.trust")}</p>

      <div className="t-plus__rows">
        {offer.rows.map(([label, figure]) => (
          <div key={label} className="t-ticket__row">
            <span className="t-ticket__label" suppressHydrationWarning>
              {label}
            </span>
            <span className="t-ticket__lead" aria-hidden />
            <span className="t-ticket__val">{figure}</span>
          </div>
        ))}
      </div>

      <div className="t-plus__foot">
        {/* begin_checkout is NOT fired here: the checkout page sends it,
            reading entry_point from ?from=. Both would double every count. */}
        <Link
          href={offer.href}
          className="t-wall__cta"
          onClick={() => trackPaywallCtaClicked(feature, "wall", tier, "monthly")}
        >
          {offer.cta}
        </Link>
        <Link
          href={offer.annualHref}
          className="t-wall__quiet"
          onClick={() => trackPaywallCtaClicked(feature, "wall", tier, "annual")}
        >
          {offer.annualLabel}
        </Link>
      </div>

      {appDoor && (
        <p className="t-plus__app">
          <a
            href={appStoreUrl("read_wall")}
            target="_blank"
            rel="noopener noreferrer"
            className="t-wall__quiet"
            onClick={() => trackWallAppClicked(feature, tier)}
          >
            {t("appMonologueWall.inApp", { brand: BRAND.name })}
          </a>
        </p>
      )}

      <p className="t-plus__fine" suppressHydrationWarning>
        {offer.fine}
      </p>
      <ClassRoute className="t-plus__fine" />

      {onDismiss && (
        <button type="button" onClick={onDismiss} className="t-plus__dismiss">
          {dismissLabel ?? t("appAccountUpgrade.notNow")}
        </button>
      )}
    </div>
  );
}
