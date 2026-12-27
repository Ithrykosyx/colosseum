'use client';

import { useSyncExternalStore } from 'react';
import { z } from 'zod';
import { credentialsSchema, type AiCredentials } from '@colosseum/core/ai';
import { HUB_URL, LIVE_APPS, appUrl } from '@colosseum/core/apps';

/*
 * Local storage belongs to one origin, so the key lives on the hub's. The hub reads it directly;
 * other apps ask a hidden frame of the hub's /key-vault/ page, which answers only known apps.
 */

const STORAGE_KEY = 'colosseum.ai';
const CHANNEL = 'colosseum.key-vault';
const HUB_ORIGIN = new URL(HUB_URL).origin;
const APP_ORIGINS = new Set(LIVE_APPS.map((app) => new URL(appUrl(app)).origin));
const TIMEOUT_MS = 5_000;

const vaultStateSchema = z.object({
  status: z.enum(['loading', 'ready', 'unavailable']),
  credentials: credentialsSchema.nullable(),
});
export type VaultState = z.infer<typeof vaultStateSchema>;

const channel = z.literal(CHANNEL);
const requestSchema = z.discriminatedUnion('kind', [
  z.object({ channel, kind: z.literal('read') }),
  z.object({
    channel,
    kind: z.literal('write'),
    id: z.number(),
    credentials: credentialsSchema.nullable(),
  }),
]);
const replySchema = z.discriminatedUnion('kind', [
  z.object({ channel, kind: z.literal('ready') }),
  z.object({ channel, kind: z.literal('state'), state: vaultStateSchema }),
  z.object({ channel, kind: z.literal('written'), id: z.number(), saved: z.boolean() }),
]);
type VaultRequest = z.infer<typeof requestSchema>;
type VaultReply = z.infer<typeof replySchema>;

const LOADING: VaultState = { status: 'loading', credentials: null };
const UNAVAILABLE: VaultState = { status: 'unavailable', credentials: null };

let openStore = () => localStorage;

/**
 * Browsers count `localhost` and `erebus.localhost` as separate sites, unlike the real domain, and
 * give a cross-site frame storage of its own. In development, ask for the hub's instead.
 */
async function requestHubStorage(): Promise<void> {
  // TypeScript's DOM types do not yet cover asking for local storage.
  const request = document.requestStorageAccess.bind(document) as (types: {
    localStorage: true;
  }) => Promise<{ localStorage?: Storage } | undefined>;
  try {
    const store = (await request({ localStorage: true }))?.localStorage;
    if (store) openStore = () => store;
  } catch {
    // Refused: the key still works, but only in the app it was entered in.
  }
}

function readStorage(): VaultState {
  let raw: string | null;
  try {
    raw = openStore().getItem(STORAGE_KEY);
  } catch {
    return UNAVAILABLE; // The visitor has blocked site data.
  }
  try {
    const parsed = credentialsSchema.nullable().safeParse(JSON.parse(raw ?? 'null'));
    return { status: 'ready', credentials: parsed.success ? parsed.data : null };
  } catch {
    return { status: 'ready', credentials: null };
  }
}

function writeStorage(credentials: AiCredentials | null): boolean {
  try {
    if (credentials) openStore().setItem(STORAGE_KEY, JSON.stringify(credentials));
    else openStore().removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Calls back when another tab or app changes the key. */
function watchStorage(onChange: () => void): () => void {
  function onStorage(event: StorageEvent) {
    if (event.key === STORAGE_KEY || event.key === null) onChange();
  }
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

/** Run by the /key-vault/ page: lets the colosseum's own apps, and nobody else, use the key. */
export function serveKeyVault(): () => void {
  let client: string | null = null;

  function reply(message: VaultReply, origin: string) {
    window.parent.postMessage(message, origin);
  }
  function sendState() {
    if (client) reply({ channel: CHANNEL, kind: 'state', state: readStorage() }, client);
  }
  function onMessage(event: MessageEvent<unknown>) {
    if (event.source !== window.parent || !APP_ORIGINS.has(event.origin)) return;
    const request = requestSchema.safeParse(event.data);
    if (!request.success) return;
    client = event.origin;
    if (request.data.kind === 'write') {
      const { id, credentials } = request.data;
      reply({ channel: CHANNEL, kind: 'written', id, saved: writeStorage(credentials) }, client);
    }
    sendState();
  }

  window.addEventListener('message', onMessage);
  const unwatch = watchStorage(sendState);
  // Says only that the vault is listening, so any origin may hear it.
  const announce = () => reply({ channel: CHANNEL, kind: 'ready' }, '*');
  if (process.env.NODE_ENV === 'development') void requestHubStorage().then(announce);
  else announce();
  return () => {
    window.removeEventListener('message', onMessage);
    unwatch();
  };
}

type Save = (credentials: AiCredentials | null) => Promise<boolean>;

let state = LOADING;
let save: Save | undefined;
const listeners = new Set<() => void>();

function publish(next: VaultState): void {
  state = next;
  for (const listener of listeners) listener();
}

function openStorage(): Save {
  const refresh = () => publish(readStorage());
  watchStorage(refresh);
  refresh();
  return (credentials) => {
    const saved = writeStorage(credentials);
    refresh();
    return Promise.resolve(saved);
  };
}

function openFrame(): Save {
  const pending = new Map<number, (saved: boolean) => void>();
  let lastId = 0;
  const frame = document.createElement('iframe');
  frame.src = `${HUB_URL}key-vault/`;
  frame.hidden = true;

  function ask(request: VaultRequest) {
    frame.contentWindow?.postMessage(request, HUB_ORIGIN);
  }

  window.addEventListener('message', (event: MessageEvent<unknown>) => {
    if (event.source !== frame.contentWindow || event.origin !== HUB_ORIGIN) return;
    const reply = replySchema.safeParse(event.data);
    if (!reply.success) return;
    if (reply.data.kind === 'ready') ask({ channel: CHANNEL, kind: 'read' });
    else if (reply.data.kind === 'state') publish(reply.data.state);
    else pending.get(reply.data.id)?.(reply.data.saved);
  });
  setTimeout(() => {
    if (state.status === 'loading') publish(UNAVAILABLE);
  }, TIMEOUT_MS);
  document.body.append(frame);

  return (credentials) =>
    new Promise((resolve) => {
      const id = ++lastId;
      const settle = (saved: boolean) => {
        clearTimeout(timer);
        pending.delete(id);
        resolve(saved);
      };
      const timer = setTimeout(() => settle(false), TIMEOUT_MS);
      pending.set(id, settle);
      ask({ channel: CHANNEL, kind: 'write', id, credentials });
    });
}

function connect(): Save {
  save ??= location.origin === HUB_ORIGIN ? openStorage() : openFrame();
  return save;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  connect();
  return () => listeners.delete(listener);
}

export function useAiCredentials(): VaultState {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => LOADING,
  );
}

/** Saves a key for every app, or removes it when given null. Resolves to whether it worked. */
export function saveAiCredentials(credentials: AiCredentials | null): Promise<boolean> {
  return connect()(credentials);
}
