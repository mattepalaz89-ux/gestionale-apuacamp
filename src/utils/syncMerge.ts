// Patch S-1: unione automatica delle modifiche di due dispositivi sullo stesso database Drive.
// Unione "a tre vie": base = ultima versione letta o scritta su Drive da questo dispositivo, local = stato attuale,
// remote = il file su Drive adesso. Elenchi di oggetti con `id` → elemento per elemento; oggetti → campo per campo;
// elenchi di testi o numeri → come insiemi; il resto → valore intero. Se i due lati cambiano lo stesso dato in modo
// diverso vince quello con `updatedAt` più recente (a parità, questo dispositivo) e la sovrapposizione è segnalata.
import type { AppState, IssuedReceipt } from '../types';
import { t, type MessageKey } from '../i18n';

export interface MergeOverlap {
  collection: string;
  id: string;
  label: string;
  field: string;
  kept: 'local' | 'remote';
}

export interface MergeKept {
  collection: string;
  id: string;
  label: string;
  /** Chi l'aveva eliminato. */
  deletedBy: 'local' | 'remote';
}

export interface MergeResult {
  state: AppState;
  overlaps: MergeOverlap[];
  keptDespiteDeletion: MergeKept[];
  /** Elementi presenti su Drive che l'unione toglie (cancellati qui). */
  removedFromRemote: number;
}

/** Campi gestiti da chi chiama (versione e firma dell'ultimo salvataggio). */
const META_KEYS = new Set(['version', 'updatedAt', 'updatedBy']);

type Side = 'local' | 'remote';
interface Ctx {
  winner: Side;
  overlaps: MergeOverlap[];
  kept: MergeKept[];
}
interface Owner {
  collection: string;
  id: string;
  label: string;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

const hasId = (v: unknown): v is { id: string } =>
  isObject(v) && (typeof v.id === 'string' || typeof v.id === 'number');

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as unknown[];
    return a.length === bb.length && a.every((x, i) => same(x, bb[i]));
  }
  const ao = a as Record<string, unknown>;
  const bo = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(ao), ...Object.keys(bo)]);
  for (const k of keys) {
    if (!same(ao[k], bo[k])) return false;
  }
  return true;
}

/** Nome leggibile di un elemento, per gli avvisi. */
export function recordLabel(v: unknown): string {
  if (!isObject(v)) return '';
  for (const k of ['childName', 'name', 'title', 'description', 'payerName', 'number', 'eventName']) {
    const x = v[k];
    if (typeof x === 'string' && x.trim()) return x.trim();
  }
  return String(v.id ?? '');
}

const isIdArray = (...xs: unknown[]): boolean =>
  xs.some((x) => Array.isArray(x) && x.length > 0) &&
  xs.every((x) => x === undefined || (Array.isArray(x) && x.every(hasId)));

const isPrimitiveArray = (...xs: unknown[]): boolean =>
  xs.every(
    (x) =>
      x === undefined ||
      (Array.isArray(x) && x.every((y) => y === null || ['string', 'number', 'boolean'].includes(typeof y))),
  );

/** Mette `id` subito dopo il suo vicino precedente in `order` (o prima del successivo, o in fondo). */
function placeNear(result: string[], id: string, order: string[]): void {
  const i = order.indexOf(id);
  for (let j = i - 1; j >= 0; j--) {
    const at = result.indexOf(order[j]);
    if (at >= 0) {
      result.splice(at + 1, 0, id);
      return;
    }
  }
  for (let j = i + 1; j < order.length; j++) {
    const at = result.indexOf(order[j]);
    if (at >= 0) {
      result.splice(at, 0, id);
      return;
    }
  }
  result.push(id);
}

function mergeIdArrays(
  base: unknown[] | undefined,
  local: unknown[] | undefined,
  remote: unknown[] | undefined,
  collection: string,
  ctx: Ctx,
): unknown[] {
  const key = (v: unknown) => String((v as { id: unknown }).id);
  const bMap = new Map((base ?? []).map((v) => [key(v), v]));
  const lMap = new Map((local ?? []).map((v) => [key(v), v]));
  const rMap = new Map((remote ?? []).map((v) => [key(v), v]));
  const out = new Map<string, unknown>();

  for (const id of new Set([...lMap.keys(), ...rMap.keys(), ...bMap.keys()])) {
    const b = bMap.get(id);
    const l = lMap.get(id);
    const r = rMap.get(id);
    if (l === undefined && r === undefined) continue;
    if (l !== undefined && r !== undefined) {
      const owner = { collection, id, label: recordLabel(ctx.winner === 'local' ? l : r) };
      out.set(id, mergeValue(b, l, r, ctx, owner, ''));
      continue;
    }
    const present = (l ?? r) as unknown;
    if (b === undefined) {
      out.set(id, present); // aggiunto da un lato
      continue;
    }
    if (same(present, b)) continue; // cancellato dall'altro lato, qui non toccato
    out.set(id, present); // cancellato da un lato ma modificato dall'altro: si tiene
    ctx.kept.push({ collection, id, label: recordLabel(present), deletedBy: l === undefined ? 'local' : 'remote' });
  }

  const localOrder = (local ?? []).map(key);
  const remoteOrder = (remote ?? []).map(key);
  const order = localOrder.filter((id) => out.has(id));
  for (const id of remoteOrder) {
    if (out.has(id) && !order.includes(id)) placeNear(order, id, remoteOrder);
  }
  for (const id of out.keys()) if (!order.includes(id)) order.push(id);
  return order.map((id) => out.get(id));
}

function mergePrimitiveArrays(base: unknown[] = [], local: unknown[] = [], remote: unknown[] = []): unknown[] {
  const removed = (x: unknown) => base.includes(x) && (!local.includes(x) || !remote.includes(x));
  const result: unknown[] = [];
  for (const x of [...local, ...remote]) {
    if (!result.includes(x) && !removed(x)) result.push(x);
  }
  return result;
}

function mergeValue(
  base: unknown,
  local: unknown,
  remote: unknown,
  ctx: Ctx,
  owner: Owner | null,
  field: string,
): unknown {
  if (same(local, remote)) return local;
  if (same(local, base)) return remote;
  if (same(remote, base)) return local;

  if (isIdArray(base, local, remote)) {
    return mergeIdArrays(
      base as unknown[] | undefined,
      local as unknown[] | undefined,
      remote as unknown[] | undefined,
      owner ? owner.collection + '.' + field : field,
      ctx,
    );
  }
  if (Array.isArray(local) && Array.isArray(remote) && isPrimitiveArray(base, local, remote)) {
    return mergePrimitiveArrays(base as unknown[] | undefined, local, remote);
  }
  if (isObject(local) && isObject(remote) && (base === undefined || isObject(base))) {
    const b = (base ?? {}) as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of new Set([...Object.keys(local), ...Object.keys(remote)])) {
      const v = mergeValue(b[k], local[k], remote[k], ctx, owner, owner ? (field ? field + '.' + k : k) : k);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }

  // Stesso dato cambiato in modo diverso dai due lati.
  if (owner) ctx.overlaps.push({ ...owner, field, kept: ctx.winner });
  return ctx.winner === 'local' ? local : remote;
}

const recordCount = (s: AppState, key: string): Set<string> => {
  const v = (s as unknown as Record<string, unknown>)[key];
  return new Set(Array.isArray(v) && v.every(hasId) ? v.map((x) => String((x as { id: unknown }).id)) : []);
};

export function mergeAppStates(base: AppState, local: AppState, remote: AppState): MergeResult {
  const ctx: Ctx = {
    winner: (remote.updatedAt || '') > (local.updatedAt || '') ? 'remote' : 'local',
    overlaps: [],
    kept: [],
  };
  const b = base as unknown as Record<string, unknown>;
  const l = local as unknown as Record<string, unknown>;
  const r = remote as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = { ...l };

  for (const key of new Set([...Object.keys(l), ...Object.keys(r)])) {
    if (META_KEYS.has(key)) continue;
    if (key === 'schemaVersion') {
      out[key] = Math.max(Number(l[key]) || 0, Number(r[key]) || 0);
      continue;
    }
    const lv = l[key];
    const rv = r[key];
    const bv = b[key];
    if (isIdArray(bv, lv, rv) || (Array.isArray(lv) && Array.isArray(rv) && lv.length + rv.length === 0)) {
      out[key] = same(lv, rv) ? lv : mergeIdArrays(bv as unknown[], lv as unknown[], rv as unknown[], key, ctx);
    } else {
      const owner = { collection: key, id: key, label: t(key === 'profile' ? 'sync.profile' : 'sync.funds') };
      out[key] = mergeValue(bv, lv, rv, ctx, owner, isObject(lv) ? '' : key);
    }
  }

  const merged = out as unknown as AppState;
  let removedFromRemote = 0;
  for (const key of Object.keys(r)) {
    const remoteIds = recordCount(remote, key);
    if (remoteIds.size === 0) continue;
    const mergedIds = recordCount(merged, key);
    for (const id of remoteIds) if (!mergedIds.has(id)) removedFromRemote++;
  }

  return { state: merged, overlaps: ctx.overlaps, keptDespiteDeletion: ctx.kept, removedFromRemote };
}

/** Stessi dati, senza contare versione e firma dell'ultimo salvataggio (l'ordine delle chiavi non conta). */
export function sameData(a: AppState, b: AppState): boolean {
  const strip = (s: AppState) => {
    const { version: _v, updatedAt: _u, updatedBy: _b, ...rest } = s;
    return rest;
  };
  return same(strip(a), strip(b));
}

/** Ricevute emesse con lo stesso numero nello stesso anno (possibili se due dispositivi le emettono insieme). */
export function duplicateReceiptNumbers(receipts: IssuedReceipt[]): { number: string; year: number; ids: string[] }[] {
  const groups = new Map<string, { number: string; year: number; ids: string[] }>();
  for (const rc of receipts) {
    if (rc.status === 'annullata' || !rc.number) continue;
    const k = `${rc.year}|${rc.number.trim()}`;
    const g = groups.get(k) ?? { number: rc.number.trim(), year: rc.year, ids: [] };
    g.ids.push(rc.id);
    groups.set(k, g);
  }
  return [...groups.values()].filter((g) => g.ids.length > 1);
}

const FIELD_KEYS = [
  'childName',
  'parentName',
  'parentPhone',
  'parentEmail',
  'email',
  'isPaid',
  'membershipCardNumber',
  'expiryDate',
  'notes',
  'description',
  'date',
  'income',
  'expense',
  'amount',
  'name',
] as const;

function fieldLabel(field: string): string {
  const last = field.split('.').pop() ?? field;
  return (FIELD_KEYS as readonly string[]).includes(last)
    ? t(`sync.fields.${last}` as MessageKey)
    : t('sync.fields.other');
}

/** Testo dell'avviso dopo un'unione automatica. */
export function syncNoticeText(r: Pick<MergeResult, 'overlaps' | 'keptDespiteDeletion'>): string {
  const parts = [t('sync.merged')];
  if (r.overlaps.length === 1) {
    const o = r.overlaps[0];
    parts.push(t('sync.overlapOne', { label: o.label, field: fieldLabel(o.field) }));
  } else if (r.overlaps.length > 1) {
    const list = r.overlaps
      .slice(0, 3)
      .map((o) => `«${o.label}» (${fieldLabel(o.field)})`)
      .join(', ');
    parts.push(t('sync.overlapMany', { count: r.overlaps.length, list: list + (r.overlaps.length > 3 ? ', …' : '') }));
  }
  for (const k of r.keptDespiteDeletion.slice(0, 3)) {
    parts.push(t(k.deletedBy === 'remote' ? 'sync.keptRemoteDeleted' : 'sync.keptLocalDeleted', { label: k.label }));
  }
  return parts.join(' ');
}
