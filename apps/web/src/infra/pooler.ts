/**
 * How the app and the worker speak to the pooler in transaction mode (Supabase's port 6543, docs/PLANO.md 4.3). It
 * never answers queries put in line on one connection outside a transaction, nor keeps their answers apart (measured
 * on 2026-12-11 with three connections: 41 of 60 queries lost, and the worker's loop stopped for good; one at a time,
 * 360 of 360 answered), so each connection carries one query at a time. Inside `begin`, the reads of a page keep
 * going in one trip: there the connection is the transaction's alone.
 */
export const POOLED = { prepare: false, max_pipeline: 1 } as const;
