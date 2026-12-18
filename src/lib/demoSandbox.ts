import type { SupabaseClient, Session, User } from '@supabase/supabase-js';

export type DemoRole = 'super_admin' | 'association' | 'attendee';

interface DemoStoreState {
  activeRole: DemoRole | null;
  insertedRows: Record<string, any[]>;
  updatedRows: Record<string, Record<string, Record<string, any>>>;
  deletedIds: Record<string, Set<string>>;
  cachedAssociationId: string | null;
  listeners: Set<(event: string, session: Session | null) => void>;
}

const DEMO_USERS: Record<DemoRole, { id: string; email: string; name: string }> = {
  super_admin: {
    id: '00000000-0000-4000-8000-000000000001',
    email: 'demo-admin@sahara.local',
    name: 'مدير المنصة (تجريبي)',
  },
  association: {
    id: '00000000-0000-4000-8000-000000000002',
    email: 'demo-association@sahara.local',
    name: 'جمعية واحة وارجلان (تجريبي)',
  },
  attendee: {
    id: '00000000-0000-4000-8000-000000000003',
    email: 'demo-visitor@sahara.local',
    name: 'زائر تجريبي',
  },
};

// Pure in-memory state: automatically resets on page refresh (F5)
const state: DemoStoreState = {
  activeRole: null,
  insertedRows: {},
  updatedRows: {},
  deletedIds: {},
  cachedAssociationId: null,
  listeners: new Set(),
};

function resetMutations() {
  state.insertedRows = {};
  state.updatedRows = {};
  state.deletedIds = {};
  state.cachedAssociationId = null;
}

export function isDemoMode(): boolean {
  return state.activeRole !== null;
}

export function getDemoRole(): DemoRole | null {
  return state.activeRole;
}

export function getDemoUser(): User | null {
  if (!state.activeRole) return null;
  const info = DEMO_USERS[state.activeRole];
  return {
    id: info.id,
    email: info.email,
    aud: 'authenticated',
    role: 'authenticated',
    app_metadata: { provider: 'demo', providers: ['demo'] },
    user_metadata: { full_name: info.name, demo_role: state.activeRole },
    created_at: new Date().toISOString(),
  } as unknown as User;
}

export function getDemoSession(): Session | null {
  const user = getDemoUser();
  if (!user) return null;
  return {
    access_token: 'demo-access-token',
    refresh_token: 'demo-refresh-token',
    expires_in: 3600,
    token_type: 'bearer',
    user,
  } as unknown as Session;
}

export function getDemoProfile() {
  if (!state.activeRole) return null;
  const info = DEMO_USERS[state.activeRole];
  return {
    id: info.id,
    email: info.email,
    name: info.name,
    full_name: info.name,
    role: state.activeRole,
    interests: [],
    points: 120,
    created_at: new Date().toISOString(),
  };
}

export function enterDemoMode(role: DemoRole) {
  resetMutations();
  state.activeRole = role;
  const session = getDemoSession();
  state.listeners.forEach((cb) => cb('SIGNED_IN', session));
  window.dispatchEvent(new CustomEvent('sahara-demo-change', { detail: { role } }));
}

export function exitDemoMode() {
  resetMutations();
  state.activeRole = null;
  state.listeners.forEach((cb) => cb('SIGNED_OUT', null));
  window.dispatchEvent(new CustomEvent('sahara-demo-change', { detail: { role: null } }));
}

function applyMutationsToRows(table: string, baseRows: any[]): any[] {
  const deleted = state.deletedIds[table] || new Set<string>();
  const updates = state.updatedRows[table] || {};
  const inserted = state.insertedRows[table] || [];

  const mergedBase = baseRows
    .filter((row) => !deleted.has(String(row.id)))
    .map((row) => {
      const patch = updates[String(row.id)];
      return patch ? { ...row, ...patch } : row;
    });

  const mergedInserted = inserted
    .filter((row) => !deleted.has(String(row.id)))
    .map((row) => {
      const patch = updates[String(row.id)];
      return patch ? { ...row, ...patch } : row;
    });

  return [...mergedInserted, ...mergedBase];
}

function makeTempId(): string {
  return `demo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

interface FilterOp {
  type: 'eq' | 'neq' | 'in' | 'gte' | 'lte' | 'gt' | 'lt';
  col: string;
  val: any;
}

function matchesFilters(row: any, filters: FilterOp[]): boolean {
  return filters.every((f) => {
    const v = row?.[f.col];
    switch (f.type) {
      case 'eq':
        return v === f.val;
      case 'neq':
        return v !== f.val;
      case 'in':
        return Array.isArray(f.val) && f.val.includes(v);
      case 'gte':
        return v >= f.val;
      case 'lte':
        return v <= f.val;
      case 'gt':
        return v > f.val;
      case 'lt':
        return v < f.val;
      default:
        return true;
    }
  });
}

function createDemoQueryBuilder(realClient: SupabaseClient, table: string) {
  let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
  let selectCols = '*';
  let selectOpts: { count?: 'exact' | 'planned' | 'estimated'; head?: boolean } | undefined;
  let writePayload: any = null;
  let returnAfterWrite = false;
  let isSingle = false;
  let isMaybeSingle = false;
  let limitCount: number | null = null;
  const filters: FilterOp[] = [];
  const orders: { col: string; ascending: boolean }[] = [];

  const execute = async (): Promise<{ data: any; error: any; count?: number | null }> => {
    // 1. Handle writes completely in memory (never touch real Supabase)
    if (op === 'insert' || op === 'upsert') {
      const items = Array.isArray(writePayload) ? writePayload : [writePayload];
      const created = items.map((item) => ({
        id: item.id || makeTempId(),
        created_at: item.created_at || new Date().toISOString(),
        ...item,
      }));
      state.insertedRows[table] = [...created, ...(state.insertedRows[table] || [])];

      if (!returnAfterWrite) return { data: null, error: null };
      const out = isSingle || isMaybeSingle ? created[0] ?? null : created;
      return { data: out, error: null };
    }

    if (op === 'update') {
      const eqId = filters.find((f) => f.type === 'eq' && f.col === 'id')?.val;
      const targetIds: string[] = [];

      if (eqId !== undefined) {
        targetIds.push(String(eqId));
      } else {
        const currentRows = applyMutationsToRows(table, []);
        currentRows.filter((r) => matchesFilters(r, filters)).forEach((r) => {
          if (r.id !== undefined) targetIds.push(String(r.id));
        });
      }

      if (!state.updatedRows[table]) state.updatedRows[table] = {};
      targetIds.forEach((id) => {
        state.updatedRows[table][id] = {
          ...(state.updatedRows[table][id] || {}),
          ...writePayload,
        };
      });

      if (!returnAfterWrite) return { data: null, error: null };
      const updatedSample = targetIds.map((id) => ({ id, ...writePayload }));
      return {
        data: isSingle || isMaybeSingle ? updatedSample[0] ?? null : updatedSample,
        error: null,
      };
    }

    if (op === 'delete') {
      const eqId = filters.find((f) => f.type === 'eq' && f.col === 'id')?.val;
      if (!state.deletedIds[table]) state.deletedIds[table] = new Set();
      if (eqId !== undefined) {
        state.deletedIds[table].add(String(eqId));
      } else {
        const currentRows = applyMutationsToRows(table, []);
        currentRows.filter((r) => matchesFilters(r, filters)).forEach((r) => {
          if (r.id !== undefined) state.deletedIds[table].add(String(r.id));
        });
      }
      return { data: null, error: null };
    }

    // 2. Handle reads: special synthetic cases for demo user/association
    const demoUser = getDemoUser();

    if (table === 'users') {
      const eqId = filters.find((f) => f.type === 'eq' && f.col === 'id')?.val;
      if (eqId && demoUser && eqId === demoUser.id) {
        const profile = getDemoProfile();
        return {
          data: isSingle || isMaybeSingle ? profile : [profile],
          error: null,
          count: 1,
        };
      }
    }

    if (table === 'associations') {
      const eqManager = filters.find((f) => f.type === 'eq' && f.col === 'manager_id')?.val;
      if (eqManager && eqManager === DEMO_USERS.association.id) {
        const { data: realAssocs } = await realClient.from('associations').select('*').limit(1);
        const baseAssoc =
          realAssocs && realAssocs.length > 0
            ? { ...realAssocs[0], manager_id: DEMO_USERS.association.id }
            : {
                id: 'demo-assoc-1',
                name: 'جمعية واحة وارجلان للتراث (تجريبي)',
                description: 'جمعية ثقافية وتراثية في واحة وارجلان',
                manager_id: DEMO_USERS.association.id,
                is_active: true,
                created_at: new Date().toISOString(),
              };
        state.cachedAssociationId = baseAssoc.id;
        const merged = applyMutationsToRows('associations', [baseAssoc]);
        const resultRow = merged[0] ?? baseAssoc;
        return {
          data: isSingle || isMaybeSingle ? resultRow : [resultRow],
          error: null,
          count: 1,
        };
      }
    }

    // 3. Standard read from real Supabase + overlay in-memory mutations
    let q: any = realClient.from(table).select(selectCols, selectOpts);
    filters.forEach((f) => {
      if (typeof q[f.type] === 'function') {
        q = q[f.type](f.col, f.val);
      }
    });
    orders.forEach((o) => {
      q = q.order(o.col, { ascending: o.ascending });
    });
    if (limitCount !== null && !state.insertedRows[table]?.length) {
      q = q.limit(limitCount);
    }

    const res = await q;
    const baseData: any[] = Array.isArray(res.data) ? res.data : res.data ? [res.data] : [];
    let merged = applyMutationsToRows(table, baseData);

    // Filter inserted rows against active filters
    if (state.insertedRows[table]?.length) {
      merged = merged.filter((row) => matchesFilters(row, filters));
    }

    if (limitCount !== null) {
      merged = merged.slice(0, limitCount);
    }

    if (selectOpts?.head) {
      const baseCount = typeof res.count === 'number' ? res.count : merged.length;
      const delta =
        (state.insertedRows[table]?.length || 0) - (state.deletedIds[table]?.size || 0);
      return { data: null, error: res.error, count: Math.max(0, baseCount + delta) };
    }

    if (isSingle || isMaybeSingle) {
      return { data: merged[0] ?? null, error: res.error };
    }

    return { data: merged, error: res.error, count: res.count };
  };

  const builder: any = {
    select(cols = '*', opts?: any) {
      if (op === 'select') {
        selectCols = cols;
        selectOpts = opts;
      } else {
        returnAfterWrite = true;
      }
      return builder;
    },
    insert(payload: any) {
      op = 'insert';
      writePayload = payload;
      return builder;
    },
    update(payload: any) {
      op = 'update';
      writePayload = payload;
      return builder;
    },
    upsert(payload: any) {
      op = 'upsert';
      writePayload = payload;
      return builder;
    },
    delete() {
      op = 'delete';
      return builder;
    },
    eq(col: string, val: any) {
      filters.push({ type: 'eq', col, val });
      return builder;
    },
    neq(col: string, val: any) {
      filters.push({ type: 'neq', col, val });
      return builder;
    },
    in(col: string, val: any[]) {
      filters.push({ type: 'in', col, val });
      return builder;
    },
    gte(col: string, val: any) {
      filters.push({ type: 'gte', col, val });
      return builder;
    },
    lte(col: string, val: any) {
      filters.push({ type: 'lte', col, val });
      return builder;
    },
    gt(col: string, val: any) {
      filters.push({ type: 'gt', col, val });
      return builder;
    },
    lt(col: string, val: any) {
      filters.push({ type: 'lt', col, val });
      return builder;
    },
    order(col: string, opts?: { ascending?: boolean }) {
      orders.push({ col, ascending: opts?.ascending ?? true });
      return builder;
    },
    limit(n: number) {
      limitCount = n;
      return builder;
    },
    single() {
      isSingle = true;
      return builder;
    },
    maybeSingle() {
      isMaybeSingle = true;
      return builder;
    },
    then(onFulfilled: any, onRejected: any) {
      return execute().then(onFulfilled, onRejected);
    },
  };

  return builder;
}

export function wrapSupabaseWithDemoSandbox(realClient: SupabaseClient): SupabaseClient {
  const authProxy = new Proxy(realClient.auth, {
    get(target, prop, receiver) {
      if (prop === 'getSession') {
        return async () => {
          if (isDemoMode()) {
            return { data: { session: getDemoSession() }, error: null };
          }
          return target.getSession();
        };
      }
      if (prop === 'getUser') {
        return async () => {
          if (isDemoMode()) {
            return { data: { user: getDemoUser() }, error: null };
          }
          return target.getUser();
        };
      }
      if (prop === 'signOut') {
        return async (options?: any) => {
          if (isDemoMode()) {
            exitDemoMode();
            return { error: null };
          }
          return target.signOut(options);
        };
      }
      if (prop === 'onAuthStateChange') {
        return (callback: (event: any, session: any) => void) => {
          state.listeners.add(callback);
          const sub = target.onAuthStateChange((event, session) => {
            if (!isDemoMode()) {
              callback(event, session);
            }
          });
          return {
            data: {
              subscription: {
                unsubscribe: () => {
                  state.listeners.delete(callback);
                  sub.data.subscription.unsubscribe();
                },
              },
            },
          };
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });

  const storageProxy = new Proxy(realClient.storage, {
    get(target, prop, receiver) {
      if (prop === 'from' && isDemoMode()) {
        return (bucket: string) => {
          const realBucket = target.from(bucket);
          return {
            ...realBucket,
            upload: async (path: string, file: File | Blob) => {
              const localUrl =
                typeof URL !== 'undefined' && file instanceof Blob
                  ? URL.createObjectURL(file)
                  : `demo-storage://${bucket}/${path}`;
              return { data: { path: localUrl, fullPath: localUrl }, error: null };
            },
            getPublicUrl: (path: string) => ({
              data: {
                publicUrl:
                  path.startsWith('blob:') || path.startsWith('http')
                    ? path
                    : realBucket.getPublicUrl(path).data.publicUrl,
              },
            }),
          };
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });

  return new Proxy(realClient, {
    get(target, prop, receiver) {
      if (prop === 'auth') return authProxy;
      if (prop === 'storage') return storageProxy;
      if (prop === 'from') {
        return (table: string) => {
          if (isDemoMode()) {
            return createDemoQueryBuilder(realClient, table);
          }
          return target.from(table);
        };
      }
      if (prop === 'rpc') {
        return async (fn: string, args?: any) => {
          if (isDemoMode()) {
            return { data: null, error: null };
          }
          return target.rpc(fn, args);
        };
      }
      if (prop === 'channel') {
        return (name: string, opts?: any) => {
          if (isDemoMode()) {
            const noopChannel: any = {
              on: () => noopChannel,
              subscribe: () => noopChannel,
              send: async () => 'ok',
              unsubscribe: async () => 'ok',
            };
            return noopChannel;
          }
          return target.channel(name, opts);
        };
      }
      if (prop === 'removeChannel' || prop === 'removeAllChannels') {
        return async (ch?: any) => {
          if (isDemoMode()) return 'ok';
          return prop === 'removeChannel'
            ? target.removeChannel(ch)
            : target.removeAllChannels();
        };
      }
      const val = Reflect.get(target, prop, receiver);
      return typeof val === 'function' ? val.bind(target) : val;
    },
  });
}
