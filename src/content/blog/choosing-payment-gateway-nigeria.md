---
title: "How to Choose a Payment Gateway in Nigeria: A Technical Checklist"
description: "Fees get all the attention, but reliability, settlement, APIs, and support decide whether a Nigerian payment gateway works for your product. Here's what to check before you integrate."
publishDate: 2026-11-30
author: "Ogbonna Echefunachukwu"
category: "payments"
tags: ["Payment Gateway", "Nigeria", "Payments", "Integrations"]
featured: false
---

Most "best payment gateway in Nigeria" comparisons are fee tables. Fees matter, but they change, they're negotiable once you have volume, and they're rarely what causes problems once you're live.

What actually hurts is a gateway that has frequent downtime, settles late, has an awkward API, or can't explain what happened to a transaction when a customer complains.

Having integrated six financial providers into one production platform, these are the questions I'd ask before choosing one, whichever names are on your shortlist.

## 1. Does it support the payment methods your customers use?

Start with your customers, not the provider:

- **Cards.** Which card schemes, and how is 3-D Secure / OTP handled?
- **Bank transfer.** Increasingly how Nigerians prefer to pay. Does the provider offer dynamic or dedicated virtual accounts, and how quickly are transfers confirmed?
- **USSD.** Important if your customers include people without smartphones or reliable data.
- **Direct debit / recurring payments.** Essential for subscriptions and loan repayments.
- **Payouts.** If you need to *send* money (refunds, vendor payouts, withdrawals), check transfer support, limits, and fees separately from collections.
- **Other currencies.** If you'll sell outside Nigeria, check which countries and currencies are supported and how FX is handled.

## 2. How reliable is it, really?

Every provider says it's reliable. Ask for evidence:

- Is there a **public status page** with incident history?
- How do they notify you of incidents? (Email, status page, or you find out from your customers?)
- What are success rates like **by channel and by bank**? Ask directly. Good providers will discuss it.
- Talk to other engineers who have integrated them. Developer communities are honest about which providers have bad weeks.

Whatever you choose, plan for it to go down sometimes. That's why I recommend [designing for more than one provider](/blog/multi-provider-payment-routing) early.

## 3. How does settlement work?

Getting paid is the point. Check:

- **Settlement timing.** Same day, next business day, or longer? Does it change for new merchants?
- **Settlement reports.** Can you download or fetch them via API? You need these for [daily reconciliation](/blog/pending-transfers-reconciliation).
- **Holds and reserves.** Under what conditions can they hold your funds?
- **Refunds and chargebacks.** How are they handled, how long do they take, and how are you notified?

## 4. How good is the API?

Your engineers will live with this decision. Look at:

- **Documentation.** Clear, complete, and up to date? Are error codes documented?
- **Sandbox.** Does test mode behave like live mode, including failures and webhooks?
- **Webhooks.** Are they signed? Are they retried on failure? Can you replay events from the dashboard?
- **Transaction verification.** Is there a reliable endpoint to query a transaction's status by your own reference? This matters more than anything else on this list for handling timeouts safely.
- **Idempotency.** Can you pass a unique reference so a retried request doesn't create a duplicate transaction?
- **SDKs.** Nice to have, but check they're maintained. A well-documented REST API beats an abandoned SDK.

## 5. What does support look like when something breaks?

At some point a customer will say "I was debited" and your logs will say "pending". When that happens:

- Is there a **technical support channel** (not just a general inbox)?
- Can they look up a transaction by your reference and tell you exactly where it is?
- What are their response times for urgent issues?

Ask these during sales, while they're keen to impress.

## 6. Compliance and onboarding

- What documents do they need from your business, and how long does activation take?
- Are there **transaction limits** for new accounts, and how do you raise them?
- If you hold customer funds or offer lending, what are your own regulatory obligations, and does the provider's setup support them?

(Get proper legal advice on licensing questions. A payment gateway can't make you compliant on its own.)

## 7. Fees, last but not least

Now compare fees, and look at the whole picture:

- Per-transaction fees **and** caps
- Transfer and payout fees
- Settlement or withdrawal fees
- International card and FX fees
- Whether fees are negotiable at your expected volume

A slightly cheaper provider that fails more often can easily cost you more in lost transactions than you save in fees.

## A simple scoring approach

Score each shortlisted provider from 1 to 5 on each of the seven areas, weighted by what matters for your product. A lending app might weight direct debit and payouts heavily; an e-commerce store might weight checkout success rate and bank transfer above everything else.

Then build your integration behind your own abstraction layer, so that if your choice turns out to be wrong, switching takes days instead of months.

---

*Choosing between providers, or planning to add a second one? [Book a 15-minute call](https://cal.com/ogbonna-echefuna-fhjcpc/15min) and I'll share what I'd look for in your case.*
