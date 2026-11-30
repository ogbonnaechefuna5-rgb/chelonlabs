---
title: "Webhooks Will Fail: Building Reliable Payment Notifications"
description: "Payment webhooks arrive late, twice, out of order, or not at all. Here's how to build webhook handling that keeps balances correct anyway."
publishDate: 2026-11-24
author: "Ogbonna Echefunachukwu"
category: "api-integrations"
tags: ["Webhooks", "Payments", "Integrations", "Reliability"]
featured: true
---

Almost every payment integration has the same shape: you start a transaction, and the provider tells you the outcome later through a webhook. It's simple and it works most of the time.

Most of the time is the problem. Webhooks are delivered over the public internet by systems you don't control, so you should expect them to:

- **Arrive twice** (or five times), because the provider retried
- **Arrive out of order**, with "successful" landing before "pending"
- **Arrive late**, minutes or hours after the payment
- **Never arrive at all**

If your system credits a wallet every time a "successful" webhook comes in, a duplicate delivery means you just gave away money. If it only updates balances on webhooks, a missing one means a customer who paid sees nothing.

Here's how I build webhook handling that survives all of this.

## 1. Verify before you trust

Anyone can POST to your webhook URL. Before doing anything else:

- **Verify the signature** using the provider's documented method (usually an HMAC of the raw request body with your secret key). Compute it over the **raw bytes**, not a re-serialised JSON object, or it won't match.
- **Check the source IP** if the provider publishes a fixed list.
- **Never treat the webhook payload as the source of truth for the amount.** Use it as a signal, then confirm with the provider's verify/requery API before crediting anything.

That last point stops a whole class of fraud and bug.

## 2. Acknowledge fast, process later

Providers typically expect a `200` response within a few seconds, or they mark the delivery failed and retry. If your handler does the work inline (crediting balances, sending emails, calling other services), a slow database query turns into retries and duplicates.

Do this instead:

```
POST /webhooks/provider-x
  → verify signature
  → store raw event in `webhook_events` (unique on provider event id)
  → enqueue for processing
  → return 200
```

A background worker picks the event off the queue and does the actual work. Your endpoint stays fast, and nothing is lost if processing fails, because the raw event is already stored.

## 3. Make processing idempotent

Every event will eventually be processed more than once, so design for it:

- Store each event with a **unique constraint** on the provider's event or transaction ID. A duplicate insert fails, and you skip it.
- Make state changes **conditional**: `UPDATE transactions SET status = 'successful' WHERE reference = $1 AND status = 'pending'`. If the row isn't pending any more, nothing happens.
- Do the ledger credit and the status change in the **same database transaction**, so you can never end up with one without the other.

The goal: processing the same event ten times leaves the system in exactly the same state as processing it once.

## 4. Handle out-of-order events with a state machine

A transaction should only move forward through valid states:

```
pending → successful
pending → failed
successful → reversed
```

If a "pending" event arrives after "successful", the state machine ignores it because that transition isn't allowed. This is much safer than "last event wins".

## 5. Don't depend on webhooks alone

Assume some webhooks will never arrive. Run a scheduled job that:

1. Finds transactions stuck in `pending` for longer than a threshold (for example, 10 minutes)
2. Queries the provider's status API for each one
3. Feeds the result through the **same idempotent processing path** as a webhook

Now a missing webhook only causes a delay, not a lost payment. Combine this with daily reconciliation (see [Handling "Pending" Transfers Without Losing Money](/blog/pending-transfers-reconciliation)) and you have three layers of protection: webhooks, polling, and reconciliation.

## 6. Make it observable

You want to know about webhook problems before customers do. Track:

- Webhooks received per provider per hour (a sudden drop to zero usually means something broke)
- Signature verification failures
- Queue depth and processing errors
- Transactions stuck in `pending` past your threshold

Alert on the drop-to-zero case in particular. It's the failure that's easiest to miss.

## The checklist

- [ ] Signature verified on the raw body
- [ ] Amount and status confirmed via the provider's API before crediting
- [ ] Raw events stored with a unique constraint on the event ID
- [ ] Endpoint returns 200 fast; processing happens in a worker
- [ ] State changes are conditional and transactional
- [ ] Status transitions enforced by a state machine
- [ ] Polling job for stuck pending transactions
- [ ] Alerts on webhook volume drops and stuck transactions

If you can't tick all of these, you probably have a reconciliation problem you haven't found yet.

---

*Want someone to review your webhook handling before it costs you money? [Book a 15-minute call](https://cal.com/ogbonna-echefuna-fhjcpc/15min).*
