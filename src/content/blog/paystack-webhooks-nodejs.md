---
title: "How to Verify Paystack Webhooks in Node.js (The Right Way)"
description: "A practical guide to receiving Paystack webhooks in Node.js and Express: signature verification, raw bodies, transaction verification, and avoiding double credits."
publishDate: 2026-11-30
author: "Ogbonna Echefunachukwu"
category: "payments"
tags: ["Paystack", "Webhooks", "Node.js", "Express", "Payments"]
featured: false
---

Paystack tells your backend about successful payments through webhooks. Getting a basic handler running takes ten minutes. Getting one that can't be tricked into crediting fake payments, and doesn't credit real ones twice, takes a bit more care.

This guide walks through a production-ready Paystack webhook handler in Node.js with Express.

## What Paystack sends

When an event happens (for example, a successful charge), Paystack sends a `POST` request to the webhook URL in your dashboard. The body is JSON with an `event` and `data` field:

```json
{
  "event": "charge.success",
  "data": {
    "reference": "ord_8f2c1a",
    "amount": 500000,
    "currency": "NGN",
    "status": "success",
    "customer": { "email": "ada@example.com" }
  }
}
```

Two things to notice:

- **Amounts are in the lowest currency unit.** `500000` is ₦5,000 (in kobo), not ₦500,000.
- **The request includes an `x-paystack-signature` header.** That's how you prove the request really came from Paystack.

## Step 1: Keep the raw body

The signature is an HMAC SHA-512 hash of the **exact bytes** Paystack sent, using your secret key. If Express parses the JSON first and you re-stringify it, whitespace or key order can change and the signature won't match.

So use a raw body parser on the webhook route only:

```js
import express from 'express';
import crypto from 'node:crypto';

const app = express();

app.post(
  '/webhooks/paystack',
  express.raw({ type: 'application/json' }),
  handlePaystackWebhook
);

// Other routes can keep using express.json()
app.use(express.json());
```

## Step 2: Verify the signature

```js
function isValidPaystackSignature(rawBody, signature) {
  if (!signature) return false;

  const expected = crypto
    .createHmac('sha512', process.env.PAYSTACK_SECRET_KEY)
    .update(rawBody)
    .digest('hex');

  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(signature, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
```

Use `timingSafeEqual` rather than `===`, so the comparison doesn't leak timing information.

Paystack also publishes the IP addresses its webhooks come from. Allow-listing them at your load balancer or firewall is a good extra layer, but don't use it instead of the signature check.

## Step 3: Respond fast, process in the background

Paystack expects a quick `200 OK`. If your handler is slow, or throws, Paystack treats the delivery as failed and retries it later, which is one of the ways you end up receiving the same event more than once.

```js
async function handlePaystackWebhook(req, res) {
  const signature = req.get('x-paystack-signature');

  if (!isValidPaystackSignature(req.body, signature)) {
    return res.sendStatus(401);
  }

  const event = JSON.parse(req.body.toString('utf8'));

  // Store first, process later
  await db.webhookEvents.insertIgnoreDuplicate({
    provider: 'paystack',
    eventType: event.event,
    reference: event.data?.reference,
    payload: event,
  });

  await queue.add('process-paystack-event', { reference: event.data?.reference });

  res.sendStatus(200);
}
```

`insertIgnoreDuplicate` stands in for an insert with a **unique constraint** on (provider, event type, reference). A duplicate delivery hits the constraint and gets skipped.

## Step 4: Verify the transaction before giving value

The webhook tells you *something happened*. Before you credit a wallet or mark an order paid, confirm it with Paystack's Verify Transaction endpoint:

```js
async function verifyPaystackTransaction(reference) {
  const res = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    { headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}` } }
  );
  if (!res.ok) throw new Error(`Paystack verify failed: ${res.status}`);
  const body = await res.json();
  return body.data;
}
```

Then check that:

- `status` is `"success"`
- `amount` and `currency` **match what you expected for that order** (never trust the amount from the client)
- the `reference` belongs to an order in your system that is still unpaid

## Step 5: Make crediting idempotent

The worker that processes the event should be safe to run more than once:

```js
async function processPaystackEvent({ reference }) {
  const tx = await verifyPaystackTransaction(reference);
  const order = await db.orders.findByReference(reference);

  if (!order || tx.status !== 'success') return;
  if (tx.amount !== order.amountKobo || tx.currency !== order.currency) {
    await alertOps('Paystack amount mismatch', { reference });
    return;
  }

  await db.transaction(async (trx) => {
    // Only moves forward if still pending — a second run does nothing
    const updated = await trx.orders.markPaidIfPending(order.id);
    if (updated === 0) return;

    await trx.ledger.credit(order.customerId, order.amountKobo, { reference });
  });
}
```

The conditional update (`WHERE status = 'pending'`) and the ledger credit happen in the same database transaction. Processing the same event ten times gives the same result as processing it once.

## Step 6: Don't rely on webhooks alone

Webhooks can be delayed or lost. Add a scheduled job that finds orders still pending after a few minutes and runs the same `processPaystackEvent` for them. It costs very little and catches the payments your webhook endpoint never heard about.

## Checklist

- [ ] Raw body used for signature verification
- [ ] HMAC SHA-512 compared with `timingSafeEqual`
- [ ] `200` returned quickly; work done in a background job
- [ ] Events stored with a unique constraint to drop duplicates
- [ ] Transaction verified with Paystack's API before giving value
- [ ] Amount and currency checked against your own order
- [ ] Crediting is conditional and transactional
- [ ] Scheduled requery for orders stuck in pending

For the general patterns behind this (state machines, polling, and reconciliation), see [Webhooks Will Fail: Building Reliable Payment Notifications](/blog/reliable-payment-webhooks).

---

*Integrating Paystack, Flutterwave, or another provider and want it right the first time? [Book a 15-minute call](https://cal.com/ogbonna-echefuna-fhjcpc/15min).*
