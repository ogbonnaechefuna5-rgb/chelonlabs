---
title: "Monolith to Microservices: When It's Worth It (and When It Isn't)"
description: "Microservices solve some problems and create others. Here's how to tell whether your product actually needs them, and how to migrate safely if it does."
publishDate: 2026-11-30
author: "Ogbonna Echefunachukwu"
category: "infrastructure"
tags: ["Microservices", "Architecture", "Monolith", "Migration"]
featured: false
---

"We should move to microservices" usually comes up when a product is growing and the codebase feels painful. Sometimes it's the right call. Often it trades one set of problems for a harder set.

I've worked on both sides of this: building a fintech platform as a monolith, then continuing to develop it after it was split into microservices. Here's how I think about the decision.

## What microservices actually give you

- **Independent deployment.** Teams ship their service without coordinating a release of the whole system.
- **Independent scaling.** The service under heavy load scales on its own.
- **Fault isolation.** A crash in one service doesn't have to take everything down (if designed well).
- **Technology flexibility.** Different services can use different languages or databases where it really helps.
- **Clear ownership.** Each team owns a well-defined piece of the system.

## What they cost you

- **Network calls instead of function calls.** Every call can be slow, fail, or time out, and you need to handle all of that.
- **Distributed data.** No more single database transaction across features. Keeping data consistent across services takes deliberate design.
- **Operational overhead.** More deployments, more monitoring, more infrastructure, and usually Kubernetes or something like it.
- **Harder debugging.** One user request may touch five services. Without distributed tracing, finding the problem is slow.
- **Cross-cutting concerns everywhere.** Authentication, for example, now has to work consistently across every service.

That last one is real. In the platform I worked on, establishing one merchant identity across distributed services was one of the most important problems to solve after the split.

## Signs you probably *don't* need microservices yet

- Your engineering team is small (roughly under 10–15 engineers)
- Your main pain is messy code, not deployment or scaling bottlenecks
- You don't yet have good CI/CD, monitoring, and logging for the monolith
- Your domain boundaries aren't clear. You can't say where one service would end and another begin

If the codebase is painful, a **modular monolith** (one deployable application with strict internal boundaries between modules) solves most of the problem at a fraction of the cost. It also makes a later split much easier.

## Signs it may be time

- Multiple teams keep blocking each other's releases
- One part of the system needs to scale very differently from the rest
- A failure in one feature regularly takes down unrelated features
- Some components have genuinely different requirements (for example, a payment processing core that needs stricter controls than the marketing site)

## How to migrate safely

### 1. Get the foundations in place first

Before extracting anything: automated deployments, centralised logging, metrics, alerting, and ideally distributed tracing. Microservices without observability are very hard to run.

### 2. Find the seams

Look for parts of the system with clear boundaries and few dependencies: notifications, reporting, a specific integration. These are the safest first extractions.

### 3. Strangle, don't rewrite

Use the **strangler fig** pattern: route specific functionality to a new service while the monolith keeps handling everything else. Move one piece at a time, and keep the system working at every step. A big-bang rewrite is how migrations fail.

### 4. Decide how data moves

Each service should own its data. During the transition you often need data in two places, and tools like [PostgreSQL logical replication](/blog/postgresql-logical-replication-guide) or event streams help keep them in sync while you move over.

### 5. Solve identity and auth centrally

Decide early how a user (or merchant, or admin) is identified across services, and how permissions are checked. Retrofitting this later is painful.

### 6. Design for failure between services

Timeouts, retries with backoff, circuit breakers, and idempotent operations. A call to another service is now just like calling a third-party API: it will sometimes fail.

## The bottom line

Microservices are an organisational and operational choice as much as a technical one. Choose them when the problems they solve are the problems you actually have. Until then, a well-structured monolith with good boundaries will usually serve you better, and set you up to split cleanly when the time comes.

---

*Weighing a migration or untangling a monolith? [Book a 15-minute call](https://cal.com/ogbonna-echefuna-fhjcpc/15min) for a second opinion.*
