import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { schnorr } from '@noble/curves/secp256k1.js';
import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import {
  bytesToHex,
  concatBytes,
  hexToBytes,
  randomBytes,
  utf8ToBytes,
} from '@noble/hashes/utils.js';
import { z, type ZodType } from 'zod';
import type { AppId } from '@colosseum/core/apps';
import { createLocalStore } from '@colosseum/core/localStore';

/*
 * How browsers that share a room code reach each other, without a server of our own: public Nostr
 * relays pass on short messages and keep none of them. Everything is encrypted with a key made
 * from the code, and signed by its sender. See ADR 7.
 */

/** Any one of them is enough. The others are there for when it is not working. */
const RELAYS = [
  'wss://nos.lol',
  'wss://relay.primal.net',
  'wss://offchain.pub',
  'wss://nostr.mom',
  'wss://nostr.bitcoiner.social',
  'wss://purplerelay.com',
];
/** In the range that relays pass on and do not store. */
const KIND = 24_689;
const LARGEST = 65_536;
const MOST_REMEMBERED = 500;

/** Slow on purpose, so that nobody can find the code by trying them all against a message. */
const ROUNDS = 60_000;

export interface Secret {
  topic: string;
  key: Uint8Array;
}
/** Rooms of different apps never meet, even if they have the same code. */
export async function secretOf(app: AppId, code: string): Promise<Secret> {
  const salt = `colosseum.${app}.1`;
  const bytes = await pbkdf2Async(sha256, code, salt, { c: ROUNDS, dkLen: 64 });
  return { topic: bytesToHex(bytes.subarray(0, 32)), key: bytes.subarray(32) };
}

const NONCE = 24;
const toText = (bytes: Uint8Array) =>
  btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''));
const toBytes = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

const eventSchema = z.object({
  id: z.string(),
  pubkey: z.string().regex(/^[0-9a-f]{64}$/),
  created_at: z.number(),
  kind: z.literal(KIND),
  tags: z.array(z.array(z.string())),
  content: z.string().max(LARGEST),
  sig: z.string().regex(/^[0-9a-f]{128}$/),
});
type RelayEvent = z.infer<typeof eventSchema>;
const passedOnSchema = z.tuple([z.literal('EVENT'), z.string(), eventSchema]);

const hashOf = ({ pubkey, created_at, tags, content }: Omit<RelayEvent, 'id' | 'sig'>) =>
  sha256(utf8ToBytes(JSON.stringify([0, pubkey, created_at, KIND, tags, content])));

export function seal(message: unknown, { topic, key }: Secret, identity: string): RelayEvent {
  const nonce = randomBytes(NONCE);
  const hidden = xchacha20poly1305(key, nonce).encrypt(utf8ToBytes(JSON.stringify(message)));
  const secretKey = hexToBytes(identity);
  const unsigned: Omit<RelayEvent, 'id' | 'sig'> = {
    pubkey: bytesToHex(schnorr.getPublicKey(secretKey)),
    created_at: Math.floor(Date.now() / 1000),
    kind: KIND,
    tags: [['x', topic]],
    content: toText(concatBytes(nonce, hidden)),
  };
  const hash = hashOf(unsigned);
  return { ...unsigned, id: bytesToHex(hash), sig: bytesToHex(schnorr.sign(hash, secretKey)) };
}

/** Null unless whoever sent it knows the room code, is who they say, and sent something sensible. */
export function unseal<M>(event: RelayEvent, { key }: Secret, schema: ZodType<M>): M | null {
  try {
    if (!schnorr.verify(hexToBytes(event.sig), hashOf(event), hexToBytes(event.pubkey)))
      return null;
    const bytes = toBytes(event.content);
    const opened = xchacha20poly1305(key, bytes.subarray(0, NONCE)).decrypt(bytes.subarray(NONCE));
    const parsed = schema.safeParse(JSON.parse(new TextDecoder().decode(opened)));
    return parsed.success ? parsed.data : null;
  } catch {
    return null; // Someone else's message, or a damaged one.
  }
}

/**
 * This browser's own key, made the first time it is needed. Players are known by the public half.
 * It is private, so it is never put in a cookie.
 */
function ownIdentity(app: AppId): string {
  const store = createLocalStore({
    name: `${app}.identity`,
    schema: z.string().regex(/^[0-9a-f]{64}$/),
    fallback: '',
  });
  const kept = store.get();
  if (kept) return kept;
  const made = bytesToHex(schnorr.utils.randomSecretKey());
  store.set(made);
  return made;
}

export interface Link<M> {
  /** What everyone else knows this browser by. */
  id: string;
  send: (message: M) => void;
  close: () => void;
}
interface LinkOptions<M> {
  app: AppId;
  code: string;
  /** Whatever does not fit it is ignored. */
  schema: ZodType<M>;
  onMessage: (from: string, message: M) => void;
  /** A relay has just been reached, so there is somebody to talk to. */
  onOpen: () => void;
}

export async function openLink<M>(options: LinkOptions<M>): Promise<Link<M>> {
  const { app, code, schema, onMessage, onOpen } = options;
  const secret = await secretOf(app, code);
  const identity = ownIdentity(app);
  const id = bytesToHex(schnorr.getPublicKey(hexToBytes(identity)));
  /** The same message comes from every relay. */
  const known = new Set<string>();
  const sockets = new Map<string, WebSocket>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let isClosed = false;

  function receive(data: unknown) {
    if (typeof data !== 'string' || data.length > LARGEST * 2) return;
    let json: unknown;
    try {
      json = JSON.parse(data);
    } catch {
      return;
    }
    const parsed = passedOnSchema.safeParse(json);
    if (!parsed.success) return;
    const event = parsed.data[2];
    const key = event.id + event.sig;
    if (event.pubkey === id || known.has(key)) return;
    const message = unseal(event, secret, schema);
    if (!message) return;
    known.add(key);
    for (const oldest of known) {
      if (known.size <= MOST_REMEMBERED) break;
      known.delete(oldest);
    }
    onMessage(event.pubkey, message);
  }

  function connect(url: string, tries: number) {
    if (isClosed) return;
    const socket = new WebSocket(url);
    let opened = false;
    sockets.set(url, socket);
    socket.onopen = () => {
      opened = true;
      socket.send(JSON.stringify(['REQ', 'room', { kinds: [KIND], '#x': [secret.topic] }]));
      onOpen();
    };
    socket.onmessage = (event: MessageEvent<unknown>) => receive(event.data);
    socket.onclose = () => {
      const next = opened ? 0 : tries + 1;
      timers.set(
        url,
        setTimeout(() => connect(url, next), Math.min(1000 * 2 ** next, 30_000)),
      );
    };
  }
  for (const url of RELAYS) connect(url, 0);

  return {
    id,
    send(message) {
      const text = JSON.stringify(['EVENT', seal(message, secret, identity)]);
      for (const socket of sockets.values()) {
        if (socket.readyState === WebSocket.OPEN) socket.send(text);
      }
    },
    close() {
      isClosed = true;
      for (const timer of timers.values()) clearTimeout(timer);
      // Lets a last word go out first.
      for (const socket of sockets.values()) socket.close();
    },
  };
}
