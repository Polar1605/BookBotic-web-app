import type { SupabaseClient } from '@supabase/supabase-js'

// A recording stand-in for the Supabase client, so the pure decision-making in
// business-hours.ts and call-outcome.ts can be tested without a database. Only the
// handful of builder methods those two modules actually use are implemented; anything
// else is deliberately absent so a new call site fails loudly rather than silently
// returning undefined.

export type StubResult = { data?: unknown; error?: unknown }

export type Operation = {
  table: string
  kind: 'select' | 'upsert' | 'update'
  values?: Record<string, unknown>
  options?: Record<string, unknown>
  filters: Array<{ method: string; column: string; value: unknown }>
}

interface Chain extends PromiseLike<StubResult> {
  select(...args: unknown[]): Chain
  eq(column: string, value: unknown): Chain
  in(column: string, value: unknown): Chain
  order(...args: unknown[]): Chain
}

export type SupabaseStub = {
  client: SupabaseClient
  operations: Operation[]
  // Every operation against one table, in call order.
  on(table: string): Operation[]
}

// `results` maps a table name to what awaiting a query on it resolves to. Tables left
// out resolve to an empty successful result.
export function createSupabaseStub(results: Record<string, StubResult> = {}): SupabaseStub {
  const operations: Operation[] = []

  function chainFor(op: Operation): Chain {
    const chain: Chain = {
      select: () => chain,
      eq: (column, value) => {
        op.filters.push({ method: 'eq', column, value })
        return chain
      },
      in: (column, value) => {
        op.filters.push({ method: 'in', column, value })
        return chain
      },
      order: () => chain,
      then: (onfulfilled, onrejected) =>
        Promise.resolve(results[op.table] ?? { data: [], error: null }).then(onfulfilled, onrejected),
    }
    return chain
  }

  function start(table: string, kind: Operation['kind'], values?: Record<string, unknown>, options?: Record<string, unknown>) {
    const op: Operation = { table, kind, values, options, filters: [] }
    operations.push(op)
    return chainFor(op)
  }

  const client = {
    from(table: string) {
      return {
        select: (...args: unknown[]) => start(table, 'select').select(...args),
        upsert: (values: Record<string, unknown>, options?: Record<string, unknown>) =>
          start(table, 'upsert', values, options),
        update: (values: Record<string, unknown>) => start(table, 'update', values),
      }
    },
  }

  return {
    client: client as unknown as SupabaseClient,
    operations,
    on: (table: string) => operations.filter((op) => op.table === table),
  }
}
