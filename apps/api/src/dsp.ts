import { writeFileSync } from "node:fs";
import { z } from "zod";

/** Canonical seed: safe integers stay numbers; larger signed-63-bit values are decimal strings. */
export const Seed = z.union([
  z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  z.string().regex(/^[1-9][0-9]{15,18}(?![\s\S])/).refine(value =>
    /^[1-9][0-9]{15,18}(?![\s\S])/.test(value) && BigInt(value) > BigInt(Number.MAX_SAFE_INTEGER) && BigInt(value) <= 9223372036854775807n,
  { message: "String seeds must represent MAX_SAFE_INTEGER+1 through 9223372036854775807" }),
]);
export type Seed = z.infer<typeof Seed>;

/** Validate a canonical seed without coercion or precision loss; reject unsafe numeric inputs.
 * @remarks Legacy JSON numbers require source-aware decoding before calling this helper.
 */
export function parse_seed(value: unknown): Seed {
  const parsed = Seed.safeParse(value);
  if (!parsed.success) throw new RangeError("Seed must be a nonnegative safe integer or canonical oversized 63-bit decimal string");
  return parsed.data;
}

/** Mono floating-point PCM at SAMPLE_RATE; renderers return owned buffers. */
export type Audio = Float64Array;
export const SAMPLE_RATE = 24000;
export const DURATION = 30;
export const FRAMES = SAMPLE_RATE * DURATION;
/** Seconds per quarter note at 120 BPM. */
export const BEAT = 0.5;
/** Whole 4/4 bars at 120 BPM; reserve verse, two hook phrases and cadence within 12-30 seconds. */
export const ScoreDuration = z.number().min(12).max(DURATION).multipleOf(2);
/** Supported output length, including fractional seconds for tempo-derived scores. */
export const RenderDuration = z.number().min(12).max(DURATION);
/** Bounded tempo for generated v1 scores. */
export const ScoreTempo = z.number().int().min(100).max(140);

/** Tests legacy whole-bar lengths or sample-rounded 8-12 bar score lengths at an explicit tempo. */
export function valid_render_duration(duration_seconds: number, tempo_bpm?: number): boolean {
  if (tempo_bpm === undefined) return ScoreDuration.safeParse(duration_seconds).success;
  const duration = RenderDuration.safeParse(duration_seconds), tempo = ScoreTempo.safeParse(tempo_bpm);
  if (!duration.success || !tempo.success) return false;
  const bars = Math.round(duration_seconds * tempo_bpm / 240);
  return bars >= 8 && bars <= 12 && Math.abs(duration_seconds - bars * 240 / tempo_bpm) <= 1 / SAMPLE_RATE;
}

/**
 * Validate a legacy whole-bar length or an explicitly tempo-bound v1 score duration.
 *
 * @param tempo_bpm - Omit for the legacy 12-30 second whole-bar contract.
 * @returns The unchanged duration after validation.
 */
export function validate_render_duration(duration_seconds: number, tempo_bpm?: number): number {
  if (!valid_render_duration(duration_seconds, tempo_bpm)) {
    throw new RangeError(tempo_bpm === undefined
      ? "Duration must be 12-30 seconds in whole bars"
      : "Tempo-derived score duration must be 8-12 bars at 100-140 BPM");
  }
  return duration_seconds;
}

/** Section boundaries in seconds; the final bar is reserved for a tonic cadence. */
export interface MusicalForm {
  duration_seconds: number;
  hook_start_seconds: number;
  cadence_start_seconds: number;
}

/** Describe a verse, returning chorus hook and final cadence on bar boundaries. */
export function musical_form(duration_seconds = DURATION, tempo_bpm?: number): MusicalForm {
  duration_seconds = validate_render_duration(duration_seconds, tempo_bpm);
  const bar_seconds = 240 / (tempo_bpm ?? 120);
  return {
    duration_seconds,
    hook_start_seconds: Math.max(bar_seconds, duration_seconds - 5 * bar_seconds),
    cadence_start_seconds: duration_seconds - bar_seconds,
  };
}

/** Choose a concise seeded form, extending by whole bars for complete speech; never truncate. */
export function jingle_duration(seed: Seed, minimum_seconds = 0): number {
  if (!Number.isFinite(minimum_seconds) || minimum_seconds < 0) throw new RangeError("Invalid minimum jingle duration");
  return ScoreDuration.parse(Math.max(14 + Math.floor(seeded_random(seed)() * 3) * 2, Math.ceil(minimum_seconds / 2) * 2));
}

/** MIDI pitch and instrument event; start and duration are seconds. */
export interface Note {
  start: number;
  duration: number;
  pitch: number;
  instrument: string;
  gain: number;
}

/** Seeded diatonic identity shared by backing and vocal melodies. */
export interface MusicalPlan {
  root: number;
  scale: number[];
  progression: number[];
  motif: number[];
  rhythm: number[];
  /** Map any integer scale degree, including negative degrees, to MIDI pitch. */
  pitch(degree: number): number;
}

/** Deterministic local PRNG; safe-number streams remain stable and string seeds use 64-bit mixing. */
export function seeded_random(seed: Seed): () => number {
  seed = parse_seed(seed);
  let state: number;
  if (typeof seed === "number") state = (seed ^ Math.floor(seed / 0x100000000) ^ 0x9e3779b9) >>> 0;
  else {
    let mixed = BigInt.asUintN(64, BigInt(seed) + 0x9e3779b97f4a7c15n);
    mixed = BigInt.asUintN(64, (mixed ^ (mixed >> 30n)) * 0xbf58476d1ce4e5b9n);
    mixed = BigInt.asUintN(64, (mixed ^ (mixed >> 27n)) * 0x94d049bb133111ebn);
    mixed ^= mixed >> 31n;
    state = Number((mixed ^ (mixed >> 32n)) & 0xffffffffn) >>> 0;
  }
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 0x100000000;
  };
}

/** Synthesize harmonic PCM with click-free edges; duration is seconds. */
export function tone(pitch: number, duration: number, { bright = true }: { bright?: boolean } = {}): Audio {
  if (!Number.isFinite(pitch) || !Number.isFinite(duration) || duration < 0 || duration > DURATION) throw new RangeError("Invalid oscillator pitch or duration");
  const count = Math.round(duration * SAMPLE_RATE);
  const output = new Float64Array(count);
  const frequency = 440 * 2 ** ((pitch - 69) / 12);
  const harmonics = bright ? Math.max(0, Math.min(30, Math.floor(11000 / frequency))) : 3;
  for (let h = 1; h <= harmonics; h++) {
    for (let i = 0; i < count; i++) output[i] += Math.sin(2 * Math.PI * frequency * h * i / SAMPLE_RATE) / h;
  }
  fade_edges(output, Math.min(Math.round(0.012 * SAMPLE_RATE), Math.floor(count / 2)));
  return output;
}

/**
 * Render a speech carrier in MIDI 48-67, preserving the score's pitch class.
 * Guide/MIDI notes retain their original octave; only the audible carrier is folded.
 */
export function vocal_carrier(pitch: number, duration: number): Audio {
  if (!Number.isInteger(pitch) || pitch < 0 || pitch > 127) throw new RangeError("Invalid vocal carrier MIDI pitch");
  while (pitch > 67) pitch -= 12;
  while (pitch < 48) pitch += 12;
  return tone(pitch, duration);
}

function fade_edges(audio: Audio, count: number): void {
  for (let i = 0; i < count; i++) {
    const weight = count > 1 ? i / (count - 1) : 0;
    audio[i] *= weight;
    audio[audio.length - i - 1] *= weight;
  }
}

/** Choose repeatable root, mode, harmony and a syncopated call/response motif. */
export function musical_plan(seed: Seed): MusicalPlan {
  const random = seeded_random(seed);
  const choose = <T>(values: T[]): T => values[Math.floor(random() * values.length)];
  const root = choose([45, 47, 48, 50, 52, 53, 55]);
  const scale = random() >= 0.5 ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10];
  const progression = choose([[0, 5, 3, 4], [0, 3, 4, 0], [0, 5, 1, 4], [0, 4, 5, 3]]);
  const anchor = choose([0, 1, 2, 4]), lift = choose([2, 3, 4]), turn = choose([-2, -1, 1]);
  const motif = [anchor, anchor + lift, anchor + lift + turn, anchor + choose([-1, 1, 2]),
    anchor, anchor + lift, anchor + lift + choose([-2, 0, 1]), choose([1, 2, 4])];
  const first = choose([1, 2, 3]), second = choose([1, 2, 3]);
  const third = 1 + Math.floor(random() * (7 - first - second)), answer = choose([0, 1]), push = choose([0, 0.5]);
  const rhythm = [first, second + push, third, 8 - first - second - third - push,
    first, second + push, Math.max(1, third - answer), 8 - first - second - Math.max(1, third - answer) - push];
  return { root, scale, progression, motif, rhythm, pitch: degree => root + scale[((degree % 7) + 7) % 7] + Math.floor(degree / 7) * 12 };
}

/** Develop the shared hook over the chord at an onset measured in seconds. */
export function vocal_pitch(seed: Seed, index: number, start: number, duration_seconds = DURATION): number {
  const plan = musical_plan(seed);
  const form = musical_form(duration_seconds);
  const chord = chord_degree(plan, Math.floor(start / 2), form);
  let degree = plan.motif[index % 8];
  if (start < form.hook_start_seconds) degree -= 2;
  const answering = start >= form.hook_start_seconds + 4;
  if (answering && index % 8 >= 6) degree = index % 8 === 7 ? 0 : 1;
  if (index % 4 === 3) {
    const tones = [chord - 7, chord - 5, chord - 3, chord, chord + 2, chord + 4, chord + 7];
    degree = tones.reduce((nearest, tone) => Math.abs(tone - degree) < Math.abs(nearest - degree) ? tone : nearest);
  }
  return plan.pitch(degree + 7);
}

/** Scale-degree chord root for a zero-based bar, including dominant-to-tonic closure. */
export function chord_degree(plan: MusicalPlan, bar: number, form: MusicalForm): number {
  if (bar * 2 >= form.cadence_start_seconds) return 0;
  if (bar * 2 === form.cadence_start_seconds - 2) return 4;
  return plan.progression[bar % plan.progression.length];
}

/** Compose developed two-bar phrases with sparse verse, fuller hook and tonic ending.
 * @param duration_seconds - Whole-bar duration, 12-30 seconds; legacy callers default to 30.
 */
export function compose(index: Seed, duration_seconds = DURATION): Note[] {
  const plan = musical_plan(index);
  const form = musical_form(duration_seconds);
  const notes: Note[] = [];
  let voicing = [plan.pitch(0), plan.pitch(2), plan.pitch(4)];
  for (let bar = 0; bar < duration_seconds / 2; bar++) {
    const chord = chord_degree(plan, bar, form);
    const start = bar * 2;
    const hook = start >= form.hook_start_seconds, closing = start === form.cadence_start_seconds;
    const inversions = [0, 1, 2].flatMap(inversion => [-12, 0].map(octave =>
      [0, 2, 4].map((degree, voice) => plan.pitch(chord + degree) + octave + (voice < inversion ? 12 : 0)).sort((a, b) => a - b)));
    voicing = inversions.reduce((best, candidate) =>
      candidate.reduce((sum, pitch, voice) => sum + Math.abs(pitch - voicing[voice]), 0) <
      best.reduce((sum, pitch, voice) => sum + Math.abs(pitch - voicing[voice]), 0) ? candidate : best);
    voicing.forEach(pitch => notes.push({ start, duration: closing ? 2 : 1.95, pitch, instrument: "pad", gain: hook ? 0.055 : 0.04 }));
    for (const [step, offset] of (closing ? [0] : hook ? [0, 0.75, 1, 1.75] : [0, 1.25]).entries()) {
      notes.push({ start: start + offset, duration: closing ? 1.6 : step % 2 ? 0.19 : 0.4,
        pitch: plan.pitch(chord + (step % 2 ? 4 : 0)) - 12, instrument: "bass", gain: step % 2 ? 0.1 : 0.15 });
    }
    for (const offset of closing ? [0] : hook ? [0, 0.75, 1] : [0, 1]) {
      notes.push({ start: start + offset, duration: 0.16, pitch: 36, instrument: "kick", gain: offset === 0.75 ? 0.1 : 0.18 });
    }
    if (!closing) {
      if (hook) for (const offset of [0.5, 1.5]) notes.push({ start: start + offset, duration: 0.12, pitch: 38, instrument: "snare", gain: 0.075 });
      for (let tick = 0; tick < (hook ? 8 : 4); tick++) {
        notes.push({ start: start + tick * (hook ? 0.25 : 0.5), duration: 0.045, pitch: 42, instrument: "hat", gain: tick % 2 ? 0.016 : 0.024 });
      }
    }
    if (closing) {
      notes.push({ start, duration: 1.75, pitch: plan.pitch(7), instrument: "lead", gain: 0.09 });
      continue;
    }
    const phrase_start = hook ? form.hook_start_seconds : 0;
    const position = ((start - phrase_start) % 4) * 4;
    let cursor = 0;
    plan.rhythm.forEach((length, step) => {
      if (cursor >= position && cursor < position + 8 && (hook || step % 2 === 0)) {
        const onset = start + (cursor - position) * 0.25;
        notes.push({ start: onset, duration: length * 0.25 * (step % 4 === 3 ? 0.94 : 0.78),
          pitch: vocal_pitch(index, step, onset, duration_seconds), instrument: "lead", gain: hook ? 0.075 : 0.045 });
      }
      cursor += length;
    });
  }
  return notes;
}

function validate_note(note: Note, duration_seconds = DURATION): void {
  if (![note.start, note.duration, note.pitch, note.gain].every(Number.isFinite) || note.start < 0 || note.duration <= 0 || note.start + note.duration > duration_seconds + 1e-9 || !Number.isInteger(note.pitch) || note.pitch < 0 || note.pitch > 127 || note.gain < 0 || !["pad", "bass", "lead", "vocal", "kick", "hat", "snare"].includes(note.instrument)) throw new RangeError("Invalid note timing, pitch or instrument");
}

/**
 * Render oscillator instruments and seeded noise.
 *
 * @param options - Omit `tempo_bpm` for legacy whole-bar durations; 100-140 BPM enables 8-12 bar score durations.
 */
export function synthesize(notes: readonly Note[], { seed, duration_seconds = DURATION, tempo_bpm }: { seed: Seed; duration_seconds?: number; tempo_bpm?: number }): Audio {
  duration_seconds = validate_render_duration(duration_seconds, tempo_bpm);
  const output = new Float64Array(Math.round(duration_seconds * SAMPLE_RATE));
  const random = seeded_random(seed);
  for (const note of notes) {
    validate_note(note, duration_seconds);
    const count = Math.round(note.duration * SAMPLE_RATE);
    const audio = ["kick", "hat", "snare"].includes(note.instrument) ? new Float64Array(count) : tone(note.pitch, note.duration, { bright: note.instrument === "vocal" });
    let previous = 0;
    const start = Math.round(note.start * SAMPLE_RATE);
    for (let i = 0; i < count && start + i < output.length; i++) {
      const t = i / SAMPLE_RATE;
      if (note.instrument === "kick") audio[i] = Math.sin(2 * Math.PI * (48 * t + 7 * (1 - Math.exp(-35 * t)))) * Math.exp(-25 * t);
      else if (note.instrument === "hat" || note.instrument === "snare") {
        const noise = Math.sqrt(-2 * Math.log(Math.max(Number.EPSILON, random()))) * Math.cos(2 * Math.PI * random());
        audio[i] = (noise - previous) * Math.exp(-(note.instrument === "hat" ? 65 : 28) * t);
        previous = noise;
      } else if (note.instrument === "lead") audio[i] *= (0.65 + 0.35 * Math.exp(-12 * t)) * Math.exp(-1.7 * t);
      else if (note.instrument === "bass") audio[i] *= Math.exp(-4 * t);
      else if (note.instrument === "pad") audio[i] *= Math.min(1, t / 0.12) * Math.min(1, (note.duration - t) / 0.18);
      output[start + i] += note.gain * audio[i];
    }
  }
  return output;
}

function peak(audio: Audio): number {
  let maximum = 0;
  for (const sample of audio) {
    if (!Number.isFinite(sample)) throw new RangeError("Audio samples must be finite");
    maximum = Math.max(maximum, Math.abs(sample));
  }
  return maximum;
}

/**
 * Return faded, -1 dB peak-normalized audio.
 *
 * @param tempo_bpm - Optional 100-140 BPM score tempo for sample-rounded 8-12 bar audio.
 */
export function normalize(audio: Audio, tempo_bpm?: number): Audio {
  if (!valid_render_duration(audio.length / SAMPLE_RATE, tempo_bpm)) {
    throw new RangeError(tempo_bpm === undefined
      ? "Audio must contain 12 to 30 seconds in whole bars"
      : "Audio must match 8-12 bars at 100-140 BPM");
  }
  const maximum = peak(audio);
  if (maximum < 1e-8) throw new RangeError("Refusing to export silent audio");
  const output = audio.slice();
  fade_edges(output, Math.round(0.03 * SAMPLE_RATE));
  const gain = 10 ** (-1 / 20) / maximum;
  for (let i = 0; i < output.length; i++) output[i] *= gain;
  return output;
}

/** Butterworth biquad, retaining state across the complete input buffer. */
function filter(audio: Audio, cutoff: number, highpass = false): Audio {
  const w = 2 * Math.PI * cutoff / SAMPLE_RATE;
  const c = Math.cos(w), alpha = Math.sin(w) / Math.SQRT2, a0 = 1 + alpha;
  const b0 = (1 + (highpass ? c : -c)) / 2 / a0;
  const b1 = (highpass ? -(1 + c) : 1 - c) / a0, b2 = b0;
  const a1 = -2 * c / a0, a2 = (1 - alpha) / a0;
  const out = new Float64Array(audio.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < audio.length; i++) {
    const x = audio[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    out[i] = y; x2 = x1; x1 = x; y2 = y1; y1 = y;
  }
  return out;
}

/**
 * Duck the bed using vocal energy.
 *
 * @param tempo_bpm - Optional 100-140 BPM score tempo for sample-rounded 8-12 bar inputs.
 */
export function mix(bed: Audio, vocal: Audio, tempo_bpm?: number): Audio {
  if (bed.length !== vocal.length || !valid_render_duration(bed.length / SAMPLE_RATE, tempo_bpm)) throw new RangeError("Mix inputs must contain equal supported score durations");
  peak(bed);
  const maximum = peak(vocal);
  if (maximum < 1e-8) throw new RangeError("Vocal is silent");
  const normalized = vocal.map(value => value / maximum);
  const envelope = filter(normalized.map(Math.abs), 12);
  return normalize(bed.map((value, i) => value * (0.55 - 0.35 * Math.max(0, Math.min(1, envelope[i] * 12))) + normalized[i] * 0.7), tempo_bpm);
}

/** Estimate a voiced period in samples; zero denotes silence or an aperiodic frame. */
function voiced_period(audio: Audio, center: number): number {
  const start = Math.max(0, center - 480), end = Math.min(audio.length, center + 480);
  if (end - start < 480) return 0;
  let mean = 0;
  for (let i = start; i < end; i += 4) mean += audio[i];
  mean /= Math.ceil((end - start) / 4);
  const correlations: number[] = [];
  let best = 0;
  for (let lag = 48; lag <= 344; lag += 4) {
    let cross = 0, left = 0, right = 0;
    for (let i = start; i < end - lag; i += 4) {
      const a = audio[i] - mean, b = audio[i + lag] - mean;
      cross += a * b; left += a * a; right += b * b;
    }
    const correlation = left > 1e-10 && right > 1e-10 ? cross / Math.sqrt(left * right) : 0;
    correlations.push(correlation); best = Math.max(best, correlation);
  }
  if (best < 0.75) return 0;
  // Prefer the first strong peak, not a multiple of the fundamental period.
  for (let i = 0; i < correlations.length; i++) {
    const middle = correlations[i], left = correlations[i - 1] ?? middle, right = correlations[i + 1] ?? middle;
    if (middle >= best * 0.95 && middle >= left && middle >= right) {
      const curvature = left - 2 * middle + right;
      const offset = i > 0 && i < correlations.length - 1 && Math.abs(curvature) > 1e-12 ? 0.5 * (left - right) / curvature : 0;
      return 48 + 4 * (i + offset);
    }
  }
  return 0;
}

/**
 * Retune aligned voiced speech with pitch-synchronous waveform overlap-add.
 * Unvoiced frames and uncovered samples retain their source waveform; no carrier is mixed in.
 * Notes must be ordered, non-overlapping vocal intervals within the audio; pitches fold to MIDI 48-67.
 * Returns an owned, equal-length buffer without modifying inputs. Pulse tracking is limited to 70-500 Hz.
 */
export function pitch_vocal(audio: Audio, notes: readonly Note[]): Audio {
  peak(audio);
  const output = audio.slice();
  let previous_end = 0;
  for (const note of notes) {
    validate_note(note, audio.length / SAMPLE_RATE);
    if (note.instrument !== "vocal" || note.start + 1e-9 < previous_end) throw new RangeError("Vocal notes must be ordered and non-overlapping");
    previous_end = note.start + note.duration;
    let pitch = note.pitch;
    while (pitch > 67) pitch -= 12;
    while (pitch < 48) pitch += 12;
    const target_period = SAMPLE_RATE / (440 * 2 ** ((pitch - 69) / 12));
    const start = Math.round(note.start * SAMPLE_RATE), end = Math.round(previous_end * SAMPLE_RATE);
    const source = audio.subarray(start, end);
    const hop = 240;
    const periods = Array.from({ length: Math.ceil(source.length / hop) }, (_, i) => voiced_period(source, i * hop + hop / 2));
    for (let frame = 0; frame < periods.length;) {
      if (!periods[frame]) { frame++; continue; }
      const first = frame;
      while (frame < periods.length && periods[frame]) frame++;
      const left = first * hop, right = Math.min(source.length, frame * hop);
      const marks: Array<{ index: number; period: number }> = [];
      let position = left;
      while (position < right) {
        const period = periods[Math.min(periods.length - 1, Math.floor(position / hop))] || periods[first];
        const search = marks.length ? period * 0.2 : period;
        let mark = Math.round(position), maximum = -Infinity;
        for (let i = Math.max(left, Math.round(position - search)); i < Math.min(right, position + search); i++) {
          if (source[i] > maximum) { maximum = source[i]; mark = i; }
        }
        if (marks.length && mark <= marks[marks.length - 1].index) break;
        marks.push({ index: mark, period });
        position = mark + period;
      }
      if (!marks.length) continue;
      const wet = new Float64Array(right - left), weights = new Float64Array(wet.length);
      let nearest = 0;
      for (let target = marks[0].index; target < right; target += target_period) {
        while (nearest + 1 < marks.length && Math.abs(marks[nearest + 1].index - target) < Math.abs(marks[nearest].index - target)) nearest++;
        const mark = marks[nearest], radius = Math.min(mark.period, target_period);
        for (let i = Math.max(left, Math.ceil(target - radius)); i < Math.min(right, target + radius); i++) {
          const offset = i - target, source_index = mark.index + offset;
          if (source_index < 0 || source_index >= source.length - 1) continue;
          const index = Math.floor(source_index), fraction = source_index - index;
          const weight = 0.5 + 0.5 * Math.cos(Math.PI * offset / radius);
          wet[i - left] += (source[index] * (1 - fraction) + source[index + 1] * fraction) * weight;
          weights[i - left] += weight;
        }
      }
      const fade = Math.min(120, Math.floor(wet.length / 2));
      for (let i = 0; i < wet.length; i++) {
        const blend = Math.min(1, i / Math.max(1, fade), (wet.length - 1 - i) / Math.max(1, fade));
        const sample = weights[i] >= 0.1 ? wet[i] / weights[i] : 0;
        output[start + left + i] = source[left + i] * (1 - blend) + sample * blend;
      }
    }
  }
  return output;
}

/** Legacy 18-band carrier effect, including dry speech; production vocals use pitch_vocal instead. */
export function vocode(modulator: Audio, carrier: Audio): Audio {
  if (modulator.length !== carrier.length) throw new RangeError("Vocoder inputs must have equal lengths");
  peak(modulator); peak(carrier);
  const output = new Float64Array(modulator.length);
  for (let band = 0; band < 18; band++) {
    const low = 90 * (10500 / 90) ** (band / 18), high = 90 * (10500 / 90) ** ((band + 1) / 18);
    const speech = filter(filter(modulator, low, true), high);
    const envelope = filter(speech.map(Math.abs), 35);
    const sound = filter(filter(carrier, low, true), high);
    let square = 0;
    for (const sample of sound) square += sample * sample;
    const rms = Math.sqrt(square / Math.max(1, sound.length));
    if (rms > 1e-8) for (let i = 0; i < output.length; i++) output[i] += envelope[i] * sound[i] / rms;
  }
  let speech_square = 0, wet_square = 0;
  for (let i = 0; i < output.length; i++) {
    speech_square += modulator[i] * modulator[i];
    wet_square += output[i] * output[i];
  }
  const wet_gain = wet_square > 1e-16 ? Math.sqrt(speech_square / wet_square) : 0;
  const consonants = filter(modulator, 3000, true);
  for (let i = 0; i < output.length; i++) {
    output[i] = 0.75 * output[i] * wet_gain + 0.25 * modulator[i] + 0.15 * consonants[i];
  }
  return output;
}

/** Synchronously write mono PCM16; reject nonfinite or clipping samples. */
export function write_wav(path: string, audio: Audio): void {
  if (!audio.length || peak(audio) > 1) throw new RangeError("PCM samples must be nonempty, finite and within [-1, 1]");
  const buffer = Buffer.alloc(44 + audio.length * 2);
  buffer.write("RIFF", 0); buffer.writeUInt32LE(buffer.length - 8, 4); buffer.write("WAVEfmt ", 8);
  buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(1, 20); buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24); buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32); buffer.writeUInt16LE(16, 34); buffer.write("data", 36); buffer.writeUInt32LE(audio.length * 2, 40);
  audio.forEach((sample, i) => buffer.writeInt16LE(Math.round(sample * 32767), 44 + i * 2));
  writeFileSync(path, buffer);
}

function variable_length(value: number): number[] {
  const result = [value & 127];
  while ((value = Math.floor(value / 128)) > 0) result.unshift((value & 127) | 128);
  return result;
}

const GM_PALETTES = [
  { name: "acoustic-pop", pad: 0, bass: 33, lead: 25 },
  { name: "bright-commercial", pad: 4, bass: 34, lead: 27 },
  { name: "electronic", pad: 89, bass: 38, lead: 81 },
] as const;

/** Repeatable instrument palette independent of score length and speech fit. Programs are zero-based. */
export function instrument_palette(seed: Seed) {
  const random = seeded_random(seed);
  random(); // The first draw selects the duration.
  return GM_PALETTES[Math.floor(random() * GM_PALETTES.length)];
}

export type InstrumentPalette = (typeof GM_PALETTES)[number];

/**
 * Synchronously write type-0, 480 PPQ MIDI.
 *
 * @param tempo_bpm - Optional 100-140 BPM score tempo; omission retains legacy whole-bar 120-BPM output.
 */
export function write_midi(
  path: string,
  notes: readonly Note[],
  duration_seconds = DURATION,
  palette: InstrumentPalette = GM_PALETTES[0],
  tempo_bpm?: number,
): void {
  duration_seconds = validate_render_duration(duration_seconds, tempo_bpm);
  const tempo = tempo_bpm === undefined ? 120 : ScoreTempo.parse(tempo_bpm);
  const ticks_per_second = tempo * 8;
  const microseconds_per_quarter = Math.round(60_000_000 / tempo);
  const channels: Record<string, number> = { pad: 0, bass: 1, lead: 2, vocal: 3, kick: 9, hat: 9, snare: 9 };
  const events: [number, number[]][] = [[0, [255, 81, 3,
    (microseconds_per_quarter >> 16) & 255, (microseconds_per_quarter >> 8) & 255, microseconds_per_quarter & 255]]];
  for (const instrument of ["pad", "bass", "lead", "vocal"] as const) {
    if (notes.some(note => note.instrument === instrument)) {
      events.push([0, [192 | channels[instrument], instrument === "vocal" ? 54 : palette[instrument]]]);
    }
  }
  for (const note of notes) {
    validate_note(note, duration_seconds);
    const channel = channels[note.instrument], velocity = Math.max(1, Math.min(127, Math.round(note.gain * 300)));
    events.push([Math.round(note.start * ticks_per_second), [144 | channel, note.pitch, velocity]],
      [Math.round((note.start + note.duration) * ticks_per_second), [128 | channel, note.pitch, 0]]);
  }
  // At tick zero, programs must precede the first notes. Otherwise retain note-off before note-on.
  const order = (message: number[]) => message[0] === 255 && message[1] === 81 ? -1 : (message[0] & 240) === 192 ? 0 : message[0];
  events.sort((a, b) => a[0] - b[0] || order(a[1]) - order(b[1]) || Buffer.compare(Buffer.from(a[1]), Buffer.from(b[1])));
  const track: number[] = [];
  let previous = 0;
  for (const [tick, message] of events) { track.push(...variable_length(tick - previous), ...message); previous = tick; }
  track.push(...variable_length(Math.max(0, Math.round(duration_seconds * ticks_per_second) - previous)), 255, 47, 0);
  const header = Buffer.alloc(22);
  header.write("MThd", 0); header.writeUInt32BE(6, 4); header.writeUInt16BE(0, 8); header.writeUInt16BE(1, 10); header.writeUInt16BE(480, 12); header.write("MTrk", 14); header.writeUInt32BE(track.length, 18);
  writeFileSync(path, Buffer.concat([header, Buffer.from(track)]));
}
