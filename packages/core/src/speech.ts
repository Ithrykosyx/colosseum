import { fetchSpeech, type AiCredentials } from '@colosseum/core/ai';

const LANGUAGE = 'en-US';
/** Slower than talking, to be heard clearly. */
const RATE = 0.85;

/** Kept while the page is open, so that nobody pays twice to hear a word again. */
const heard = new Map<string, Float32Array<ArrayBuffer>>();
let context: AudioContext | undefined;

/** The provider sends bare 16-bit samples, without the header an audio file would have. */
export function toSamples(base64: string): Float32Array<ArrayBuffer> {
  const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  return Float32Array.from(
    { length: Math.floor(bytes.length / 2) },
    (_, i) => view.getInt16(i * 2, true) / 32768,
  );
}

async function play(samples: Float32Array<ArrayBuffer>, sampleRate: number): Promise<void> {
  context ??= new AudioContext();
  await context.resume();
  const buffer = context.createBuffer(1, samples.length, sampleRate);
  buffer.copyToChannel(samples, 0);
  const source = new AudioBufferSourceNode(context, { buffer });
  source.connect(context.destination);
  source.start();
  await new Promise((resolve) => (source.onended = resolve));
}

/** The voice that comes with the device. Resolves to false if it has none. */
function speakLocally(text: string): Promise<boolean> {
  if (!('speechSynthesis' in window)) return Promise.resolve(false);
  return new Promise((resolve) => {
    const words = new SpeechSynthesisUtterance(text);
    words.lang = LANGUAGE;
    words.rate = RATE;
    words.onend = () => resolve(true);
    // Being interrupted by another word is not a failure.
    words.onerror = ({ error }) => resolve(error === 'canceled' || error === 'interrupted');
    speechSynthesis.cancel();
    speechSynthesis.speak(words);
  });
}

/**
 * Says something in English, in the AI's voice if the key's provider has one, and otherwise in the
 * device's own. Resolves to false if it could not be said at all.
 */
export async function speak(text: string, credentials: AiCredentials | null): Promise<boolean> {
  const known = heard.get(text);
  const speech = known ? { samples: known } : credentials && (await fetchSpeech(credentials, text));
  if (!speech) return speakLocally(text);
  try {
    const samples = 'samples' in speech ? speech.samples : toSamples(speech.base64);
    heard.set(text, samples);
    await play(samples, 24_000);
    return true;
  } catch (error) {
    console.error('The voice could not be played', error);
    return speakLocally(text);
  }
}
