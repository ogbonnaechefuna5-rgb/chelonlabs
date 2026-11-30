---
title: "PostgreSQL Logical Replication: A Practical Guide for Production"
description: "How PostgreSQL logical replication works, how to set it up step by step, and the production gotchas (sequences, DDL, replication slots) that catch teams out."
publishDate: 2026-11-30
author: "Ogbonna Echefunachukwu"
category: "infrastructure"
tags: ["PostgreSQL", "Logical Replication", "Databases", "Migration"]
featured: false
---

PostgreSQL logical replication lets you copy changes from specific tables in one database to another, continuously and with low overhead. It's one of the most useful tools in Postgres for:

- **Near-zero-downtime migrations** to a new server, cloud provider, or major Postgres version
- **Feeding a reporting or analytics database** without loading your primary
- **Sharing data between services** after splitting a monolith

I've used it in a production fintech platform. This guide covers how it works, how to set it up, and the gotchas that matter in production.

## How it works (in one paragraph)

Postgres records every change in its write-ahead log (WAL). With logical replication, the **publisher** decodes those changes into row-level operations (insert, update, delete) for the tables in a **publication**. A **subscriber** connects, copies the existing data once, then applies new changes as they happen. A **replication slot** on the publisher tracks how far the subscriber has got, so changes aren't lost if it disconnects.

## Step 1: Configure the publisher

In `postgresql.conf` on the source database:

```ini
wal_level = logical
max_replication_slots = 10
max_wal_senders = 10
```

Changing `wal_level` needs a restart. On managed services (RDS, Cloud SQL, and others) this is usually a parameter or flag instead of a config file.

Create a user for replication:

```sql
CREATE ROLE replicator WITH LOGIN REPLICATION PASSWORD 'use-a-strong-password';
GRANT SELECT ON ALL TABLES IN SCHEMA public TO replicator;
```

Make sure the subscriber can connect (`pg_hba.conf`, security groups, firewall).

## Step 2: Check replica identity

To replicate `UPDATE` and `DELETE`, Postgres needs to identify which row changed. By default it uses the **primary key**.

Find tables without one:

```sql
SELECT c.relname
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind = 'r'
  AND n.nspname = 'public'
  AND NOT EXISTS (
    SELECT 1 FROM pg_index i WHERE i.indrelid = c.oid AND i.indisprimary
  );
```

Add a primary key where you can. For tables where you can't, `ALTER TABLE ... REPLICA IDENTITY FULL` works, but it's slower because the whole old row is written to the WAL.

## Step 3: Create the publication

```sql
-- Specific tables
CREATE PUBLICATION app_pub FOR TABLE customers, orders, payments;

-- Or everything
CREATE PUBLICATION app_pub FOR ALL TABLES;
```

## Step 4: Create the schema on the subscriber

**Logical replication does not copy schema changes (DDL).** The tables must already exist on the subscriber:

```bash
pg_dump --schema-only --no-owner -h source-host -U admin appdb \
  | psql -h target-host -U admin appdb
```

## Step 5: Create the subscription

On the subscriber:

```sql
CREATE SUBSCRIPTION app_sub
  CONNECTION 'host=source-host port=5432 dbname=appdb user=replicator password=...'
  PUBLICATION app_pub;
```

This creates a replication slot on the publisher, copies the existing rows, then streams new changes.

## Step 6: Monitor it

On the subscriber, check that it's receiving changes:

```sql
SELECT subname, received_lsn, latest_end_lsn, last_msg_receipt_time
FROM pg_stat_subscription;
```

On the publisher, check how much WAL each slot is holding back:

```sql
SELECT slot_name, active,
       pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), confirmed_flush_lsn)) AS lag
FROM pg_replication_slots;
```

Alert on that lag. It's the most important number in this whole setup (see below).

## The production gotchas

### 1. Abandoned slots will fill your disk

A replication slot keeps WAL until its subscriber confirms it. If a subscriber goes away and nobody drops its slot, WAL piles up on the **publisher** until the disk is full and your primary database stops accepting writes.

- Monitor slot lag and alert on it
- Drop slots you no longer need: `SELECT pg_drop_replication_slot('slot_name');`
- On Postgres 13+, set `max_slot_wal_keep_size` as a safety limit

### 2. Sequences aren't kept in sync

Depending on your Postgres version, sequence values (the counters behind `SERIAL` and identity columns) may not be replicated. If you cut over to the subscriber without fixing them, the next insert can collide with an existing ID. Before cutover, set each sequence on the subscriber past the current maximum value.

### 3. Schema changes need choreography

Because DDL isn't replicated, a migration that adds a column must be applied to the **subscriber first**, then the publisher. Otherwise the subscriber receives rows with a column it doesn't have, and replication stops with an error.

### 4. Conflicts stop replication

If someone writes to a replicated table on the subscriber and creates, say, a duplicate key, replication stops until you resolve it. Treat replicated tables on the subscriber as read-only unless you've designed for something else.

### 5. Initial copy takes time and resources

For large tables, the initial copy can take hours and put load on the publisher. Schedule it for a quiet period, and watch disk space on both sides.

## Using it for a zero-downtime migration

The pattern:

1. Set up replication from the old database to the new one
2. Wait for the initial copy to finish and lag to approach zero
3. Fix sequences on the new database
4. Briefly stop writes to the old database (a short maintenance window, or put the app into read-only mode)
5. Confirm lag is zero, then point the application at the new database
6. Drop the subscription and the old slot once you're confident

Downtime is the time between steps 4 and 5, which is usually measured in seconds or minutes rather than hours.

---

*Planning a database migration or a Postgres upgrade? [Book a 15-minute call](https://cal.com/ogbonna-echefuna-fhjcpc/15min) and I'll tell you how I'd approach it.*
