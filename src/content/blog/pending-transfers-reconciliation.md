---
title: "Handling \"Pending\" Transfers Without Losing Money"
description: "Timeouts, stuck transfers, and 'debited but not credited' complaints are a fact of life for Nigerian fintechs. Here's how to design status handling and reconciliation so they never become losses."
publishDate: 2026-11-30
author: "Ogbonna Echefunachukwu"
category: "payments"
tags: ["Payments", "Reconciliation", "Transfers", "Nigeria"]
featured: true
---

"I was debited but the recipient didn't get it."

If you run a fintech in Nigeria, your support team sees this message every week. Usually the money isn't lost. The transfer is stuck somewhere between you, your provider, and the destination bank. But how your system handles that uncertainty decides whether it stays a support ticket or turns into a real financial loss.

Here's the approach I use.

## The core mistake: treating "unknown" as "failed"

When a transfer request times out, it's tempting to mark it failed and refund the customer. That's how you lose money: the transfer often **did** go through, just slowly. Now the recipient has the money **and** the sender has their refund.

The fix starts with your data model. A transfer needs more than two outcomes:

| Status | Meaning | Safe to refund? |
|---|---|---|
| `pending` | Sent, awaiting result | No |
| `unknown` | Timeout or ambiguous response | **No** |
| `successful` | Confirmed delivered | No |
| `failed` | Confirmed not delivered | Yes |
| `reversed` | Delivered, then returned | Yes, once confirmed |

**Only refund on a confirmed failure.** Everything else waits for more information.

## Step 1: Debit first, with a hold

When a customer initiates a transfer:

1. In one database transaction, debit their balance into a **hold** (or suspense) entry and create the transfer record as `pending`.
2. Call the provider.
3. Update the status from the response. If the response is a timeout or something unexpected, set `unknown`, not `failed`.

The customer's money is never "in the air": it's always in their balance, in the hold, or confirmed sent.

## Step 2: Requery on a schedule

Every unresolved transfer gets queried against the provider's status endpoint until it resolves:

- First requery after a short delay (around 1–2 minutes)
- Then back off: 5 minutes, 15 minutes, 1 hour
- After a cutoff (for example, 24 hours), escalate to manual review rather than guessing

Each result goes through the same idempotent update path as a webhook, so it doesn't matter whether the webhook or the requery arrives first. (I cover that pattern in [Webhooks Will Fail](/blog/reliable-payment-webhooks).)

One caution: providers' status responses can themselves be ambiguous, such as "transaction not found" shortly after initiation. Treat "not found" as `unknown` until enough time has passed for it to mean anything.

## Step 3: Use a real ledger

If balances are a single `balance` column you increment and decrement, reconciliation will be painful. Use **double-entry**: every movement of money is a set of entries that sum to zero across accounts (customer wallet, hold account, provider settlement account, fees).

That gives you:

- A complete audit trail of why every balance is what it is
- The ability to rebuild any balance from its entries
- A natural place to record reversals and adjustments without editing history

## Step 4: Reconcile daily against provider reports

Webhooks and requeries tell you about individual transactions. Reconciliation tells you whether the **totals** agree. Every day:

1. Pull each provider's settlement or transaction report.
2. Match each line to your transfer records by reference.
3. Flag three kinds of mismatch automatically:
   - **In the provider's report but not in yours.** Something was processed that you don't know about. Investigate urgently.
   - **In yours but not in theirs.** Usually a transfer you marked successful that never actually went through.
   - **In both, but the status or amount differs.** Often a late reversal.
4. Check that the settled totals match the movement in your provider settlement account.

Mismatches go to a queue for a person to resolve, with the full history of the transaction attached.

## Step 5: Give support a real answer

The "debited but not credited" message is far easier to handle when support can see:

- The transfer's current status and full status history
- Every requery attempt and its result
- The provider's reference and the session ID, if one was returned

With that, support can tell the customer what is actually happening instead of "please exercise patience". That alone does a lot for trust.

## The short version

1. Never treat a timeout as a failure.
2. Hold funds while a transfer is unresolved.
3. Requery on a backoff schedule; escalate instead of guessing.
4. Record money movements in a double-entry ledger.
5. Reconcile against every provider every day.

None of this is glamorous, but it's the difference between a fintech that occasionally has slow transfers and one that slowly loses money without knowing why.

---

*If "debited but not credited" tickets are eating your support team's week, [book a 15-minute call](https://cal.com/ogbonna-echefuna-fhjcpc/15min) and we can look at where your transfer flow is leaking.*
