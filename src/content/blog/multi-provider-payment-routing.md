---
title: "Why Your Fintech Needs More Than One Payment Provider"
description: "Every Nigerian payment provider has bad days. Here's how to design multi-provider routing and fallback so a provider outage doesn't become your outage."
publishDate: 2026-11-18
author: "Ogbonna Echefunachukwu"
category: "payments"
tags: ["Payments", "Provider Routing", "Reliability", "Nigeria"]
featured: true
---

If your product moves money in Nigeria, one of your providers will go down this month. Maybe not for long, maybe only for one bank or one channel, but it will happen. Transfers will start timing out, success rates will drop, and your support inbox will fill up with "I was debited but…" messages.

When your whole product depends on one provider, their bad afternoon becomes yours.

I've integrated six financial providers into a production platform processing over ₦106M a month. The lesson I took from it is simple: **design for provider failure from day one**, because it's far cheaper than adding it after an incident.

## The single-provider trap

Most fintechs start with one provider. That's the right call early on, because one integration is faster to ship. The problem is that the integration usually gets written like this:

```
controller → ProviderXClient.transfer()
```

Provider-specific request formats, status codes, and error messages leak into your business logic. Six months later, adding a second provider means touching every place money moves. So nobody does it, until an outage forces the issue at the worst possible time.

## Step 1: Put an abstraction between you and your providers

Before you add a second provider, define what a "transfer" or "collection" means **in your system**, independent of any provider:

```ts
interface TransferProvider {
  name: string;
  initiateTransfer(req: TransferRequest): Promise<TransferResult>;
  queryStatus(reference: string): Promise<TransferStatus>;
}

type TransferStatus = 'pending' | 'successful' | 'failed' | 'unknown';
```

Each provider gets an adapter that translates its own responses into your statuses. The most important part is mapping provider responses honestly. A timeout is not a failure. It's `unknown`, and you treat it very differently (more on that below).

## Step 2: Route deliberately, not randomly

Once you have two or more adapters, you need a routing policy. Common options:

- **Primary with fallback.** Send everything to provider A and switch to B when A is unhealthy. Simple and predictable.
- **Cost-based.** Route by fee, since fees often differ by amount band or channel.
- **Success-rate-based.** Track recent success rates per provider (and ideally per destination bank) and prefer the one performing best right now.

Most teams should start with primary-plus-fallback and add smarter routing once they have the data to justify it.

## Step 3: Know when a provider is unhealthy

Fallback only works if you detect problems quickly. Track, per provider:

- Success rate over a rolling window (for example, the last 5 minutes)
- Timeout rate
- Response latency (p95)

When a provider crosses a threshold, a **circuit breaker** stops sending it new traffic for a cooldown period, then lets a few test requests through before restoring it fully. This keeps you from hammering a struggling provider and making things worse.

## Step 4: Never retry a transfer blindly

This is where real money gets lost.

If a transfer request to provider A **times out**, you do not know whether it went through. If you immediately resend it via provider B, you may pay the customer twice.

The rule:

1. **Only fail over on definite failures.** A clear rejection (insufficient balance, invalid account, provider says "failed") is safe to retry elsewhere.
2. **For timeouts and ambiguous responses, query first.** Mark the transaction `unknown`, query its status with the original provider, and only route elsewhere once you've confirmed it failed.
3. **Use idempotency keys everywhere.** Every transfer gets a unique reference you generate, and you never create two provider transactions for the same internal reference without an explicit, logged decision.

Fallback is about **new** transactions moving to a healthy provider, not about re-sending in-flight ones.

## Step 5: Reconcile every day

With multiple providers, you also have multiple sources of truth. Every day, compare your ledger against each provider's settlement report and flag mismatches automatically. I cover this in detail in [Handling "Pending" Transfers Without Losing Money](/blog/pending-transfers-reconciliation).

## When should you add a second provider?

Earlier than you think. Signs it's time:

- A provider outage has already cost you transactions or customers
- Your volume is high enough that an hour of downtime is a real number
- You're negotiating fees and have no leverage because you can't switch
- Your success rate varies noticeably across banks or times of day

The abstraction from Step 1 is worth doing even before you sign a second provider, because it makes the switch a matter of days instead of months.

---

*If you're running on a single provider and want a second opinion on how to make it resilient, [book a 15-minute call](https://cal.com/ogbonna-echefuna-fhjcpc/15min) and I'll tell you how I'd approach it.*
