import { z } from "zod";
import { ScoreTempo, type Note } from "./dsp.js";
import { Chord, SyllableNote, type SyllableNote as TimedSyllable } from "./melody.js";
import { lyric_stresses, lyric_syllables } from "./lyrics.js";
import { screen, type SimilarityReport } from "./similarity.js";

const Step = z.number().int().min(0).max(7);
const ScaleDegree = z.number().int().min(-7).max(14);
const DurationSteps = z.number().int().min(1).max(8);

const MelodicEvent = z.strictObject({
  step: Step,
  degree: ScaleDegree,
  duration_steps: DurationSteps,
}).superRefine((event, ctx) => {
  if (event.step + event.duration_steps > 8) ctx.addIssue({ code: "custom", message: "Events must end within their bar" });
});

const DrumEvent = z.strictObject({
  step: Step,
  duration_steps: DurationSteps,
}).superRefine((event, ctx) => {
  if (event.step + event.duration_steps > 8) ctx.addIssue({ code: "custom", message: "Events must end within their bar" });
});

// The disjoint instrument sets allow anyOf, which Azure supports in structured outputs.
const Track = z.union([
  z.strictObject({ instrument: z.enum(["pad", "bass", "lead"]), events: z.array(MelodicEvent).min(1).max(16) }),
  z.strictObject({ instrument: z.enum(["kick", "snare", "hat"]), events: z.array(DrumEvent).min(1).max(16) }),
]);

/** V1 preserves repeated patterns; v2 interprets them as a short, shared-hook jingle grammar. */
export const ArrangementScore = z.strictObject({
  schema_version: z.union([z.literal(1), z.literal(2)]),
  style: z.literal("retro-synth"),
  tempo_bpm: ScoreTempo,
  time_signature: z.literal("4/4"),
  key_root: z.number().int().min(0).max(11),
  mode: z.enum(["major", "minor"]),
  bars: z.number().int().min(8).max(12),
  progression: z.array(z.number().int().min(0).max(6)).length(4),
  hook_motif: z.array(ScaleDegree).min(3).max(7),
  tracks: z.array(Track).min(3).max(6),
}).superRefine((score, ctx) => {
  const instruments = score.tracks.map(track => track.instrument);
  if (new Set(instruments).size !== instruments.length) ctx.addIssue({ code: "custom", message: "Track instruments must be unique" });
  for (const required of ["pad", "bass", "lead"] as const) {
    if (!instruments.includes(required)) ctx.addIssue({ code: "custom", message: `The ${required} track is required` });
  }
  if (score.schema_version === 2) {
    if (new Set(score.hook_motif).size < 2) ctx.addIssue({ code: "custom", message: "The hook must change pitch" });
    for (const track of score.tracks) {
      const events = [...track.events].sort((a, b) => a.step - b.step);
      if (events.some((event, index) => index > 0 && event.step < events[index - 1]!.step + events[index - 1]!.duration_steps)) {
        ctx.addIssue({ code: "custom", message: `The ${track.instrument} pattern must not overlap` });
      }
    }
  }
});

export type ArrangementScore = z.infer<typeof ArrangementScore>;
/** Strict provider output for newly composed jingles; stored v1 scores remain accepted separately. */
export const NewArrangementScore = ArrangementScore.safeExtend({ schema_version: z.literal(2) });

function score_syllables(lines: readonly string[], pronunciations: Record<string, string[]>): string[][] {
  const syllables = lines.map(line => lyric_syllables(line, pronunciations));
  const count = syllables.reduce((total, line) => total + line.length, 0);
  if (count < 8 || count > 176) throw new RangeError("Score timing requires 8 to 176 lyric syllables");
  return syllables;
}

/** Shared capacity calculation for fitting and timing, including intro, phrase rests and cadence. */
function phrase_layout(score: ArrangementScore, counts: readonly number[]) {
  const bar_seconds = 240 / score.tempo_bpm;
  const first_bar = Math.max(2, Math.ceil(3 / bar_seconds - 1e-9));
  const bars = counts.map(count => Math.ceil((count + 2) / 8));
  if (counts.some(count => !count)) throw new RangeError("Lyrics do not fit the score's rhythmic phrases");
  const minimum_bars = first_bar + bars.reduce((sum, length) => sum + length, 0) + 2;
  const vocal_limit_bar = Math.floor(25 / bar_seconds + 1e-9);
  return { first_bar, bars, minimum_bars, end_bar: Math.min(score.bars - 2, vocal_limit_bar), vocal_limit_bar };
}

/**
 * Extend an undersized v2 score to the smallest fitting whole-bar form without changing its music.
 *
 * V1 scores and already-fitting forms are unchanged. The provider score is not mutated.
 * @throws A `RangeError` when all syllables and phrase rests cannot fit within 12 bars and the 25-second vocal limit.
 */
export function fit_score_to_lyrics(
  input: unknown,
  lines: readonly string[],
  pronunciations: Record<string, string[]>,
): ArrangementScore {
  const score = ArrangementScore.parse(input);
  if (score.schema_version === 1) return score;
  const { minimum_bars, vocal_limit_bar } = phrase_layout(score, score_syllables(lines, pronunciations).map(line => line.length));
  if (minimum_bars > 12 || minimum_bars - 2 > vocal_limit_bar) {
    throw new RangeError("Lyrics do not fit within twelve bars and the score's vocal window");
  }
  return ArrangementScore.parse({ ...score, bars: Math.max(score.bars, minimum_bars) });
}

/**
 * Places complete lyric syllables in the vocal window; v2 uses stressed eighth-note phrases with rests.
 *
 * @param input - A versioned arrangement score; use `fit_score_to_lyrics` first to extend an undersized v2 form.
 * @param lines - Accepted lyric lines in their displayed order.
 * @param pronunciations - The pronunciation overrides used when the lyrics were accepted.
 * @throws A `RangeError` when the lyrics cannot fit the score's bounded vocal window.
 */
export function score_lyric_timing(
  input: unknown,
  lines: readonly string[],
  pronunciations: Record<string, string[]>,
): TimedSyllable[] {
  const score = ArrangementScore.parse(input);
  const syllables = score_syllables(lines, pronunciations);
  const count = syllables.reduce((total, line) => total + line.length, 0);
  if (score.schema_version === 2) return phrase_timing(score, syllables, lines.map(line => lyric_stresses(line, pronunciations)));

  const duration_seconds = score.bars * 240 / score.tempo_bpm;
  const window_end = Math.min(25, duration_seconds - 2);
  const spacing = (window_end - 3) / count;
  if (spacing < 0.125) throw new RangeError("Lyrics do not fit the score's vocal window");

  let index = 0;
  return syllables.flatMap((line, line_index) => line.map((syllable, syllable_index) => {
    const start_seconds = 3 + index++ * spacing;
    return SyllableNote.parse({
      line_index, syllable_index, syllable, start_seconds,
      duration_seconds: Math.min(1, spacing), midi_note: 60,
    });
  }));
}

function phrase_slots(count: number, budget: number, weights: readonly number[], maximum: number): number[] {
  const slots = Array.from({ length: count }, () => 1);
  for (let remaining = budget - count; remaining > 0; remaining--) {
    let next = -1;
    for (let i = 0; i < count; i++) {
      if (slots[i]! < maximum && (next < 0 || weights[i]! / slots[i]! > weights[next]! / slots[next]!)) next = i;
    }
    if (next < 0) break;
    slots[next]!++;
  }
  return slots;
}

function phrase_timing(score: ArrangementScore, syllables: string[][], stresses: number[][]): TimedSyllable[] {
  const bar_seconds = 240 / score.tempo_bpm, step_seconds = bar_seconds / 8;
  const { first_bar, end_bar, bars, minimum_bars } = phrase_layout(score, syllables.map(line => line.length));
  if (minimum_bars - 2 > end_bar) {
    throw new RangeError("Lyrics do not fit the score's rhythmic phrases");
  }
  let remaining = end_bar - first_bar - bars.reduce((sum, length) => sum + length, 0);
  while (remaining-- > 0) {
    const next = syllables.reduce((best, line, index) => line.length / bars[index]! > syllables[best]!.length / bars[best]! ? index : best, 0);
    bars[next]!++;
  }
  let tick = first_bar * 8;
  return syllables.flatMap((line, line_index) => {
    const phrase_start = tick;
    const weights = stresses[line_index]!.map((stress, index) => index === line.length - 1 ? 5 : stress === 1 ? 3 : stress === 2 ? 2 : 1);
    const slots = phrase_slots(line.length, bars[line_index]! * 8 - 2, weights, Math.floor(1 / step_seconds + 1e-9));
    const rows = line.map((syllable, syllable_index) => {
      const start_seconds = tick * step_seconds;
      // A held syllable must not carry its old pitch into a different chord.
      const duration_seconds = Math.min(slots[syllable_index]! * step_seconds, (8 - tick % 8) * step_seconds);
      tick += slots[syllable_index]!;
      return SyllableNote.parse({ line_index, syllable_index, syllable, start_seconds, duration_seconds, midi_note: 60 });
    });
    tick = phrase_start + bars[line_index]! * 8;
    return rows;
  });
}

/** Expanded backing, lyric-aligned guide melody, harmony, and screening inputs. */
export interface CompiledScore {
  duration_seconds: number;
  backing: Note[];
  vocal: Note[];
  chords: z.infer<typeof Chord>[];
  timing: TimedSyllable[];
  melodies: Record<string, number[]>;
  similarity: SimilarityReport;
}

const SCALE_STEPS = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
} as const;

const ROOT_PITCH = { pad: 48, bass: 36, lead: 72, vocal: 60 } as const;
const GAIN = { pad: 0.04, bass: 0.1, lead: 0.075, kick: 0.18, snare: 0.075, hat: 0.02, vocal: 0.25 } as const;
const DRUM_PITCH = { kick: 36, snare: 38, hat: 42 } as const;

function scale_pitch(score: ArrangementScore, chord_degree: number, degree: number, base: number): number {
  const total_degree = chord_degree + degree;
  const octave = Math.floor(total_degree / 7);
  const scale_index = ((total_degree % 7) + 7) % 7;
  return base + score.key_root + SCALE_STEPS[score.mode][scale_index]! + octave * 12;
}

/** Require complete, ordered lyric slots that fit before the score's final second. */
function validate_timing(timing: readonly TimedSyllable[], duration_seconds: number): TimedSyllable[] {
  const rows = z.array(SyllableNote).min(8).max(176).parse(timing);
  let line_index = 0, syllable_index = 0, previous_end = 0;
  if (rows[0]!.line_index !== 0 || rows[0]!.syllable_index !== 0) throw new RangeError("Lyric timing must start at the first line and syllable");
  for (const row of rows) {
    if (row.line_index !== line_index || row.syllable_index !== syllable_index) {
      if (row.line_index !== line_index + 1 || row.syllable_index !== 0) throw new RangeError("Lyric timing must cover ordered lines and syllables");
      line_index = row.line_index;
      syllable_index = 1;
    } else {
      syllable_index++;
    }
    if (row.start_seconds + 1e-9 < previous_end || row.start_seconds + row.duration_seconds > duration_seconds - 1 + 1e-9) {
      throw new RangeError("Lyric timing must be ordered and fit before the score ending");
    }
    previous_end = row.start_seconds + row.duration_seconds;
  }
  return rows;
}

/**
 * Expand a score into deterministic backing, harmony, and lyric-aligned guide notes.
 *
 * @param input - A versioned compact arrangement; v1 retains its legacy interpretation.
 * @param lyric_timing - Ordered accepted syllables; each keeps its start and duration.
 * @param history - Previously accepted melodies to include in the similarity screen.
 * @returns Notes and chords in chronological order, with updated vocal pitches and the screening report.
 * @throws A Zod error for invalid score or timing shapes, a `RangeError` when timing is incomplete, unordered, or too late, or a `SimilarityError` when a melody is too similar.
 */
export function compile_score(
  input: unknown,
  lyric_timing: readonly TimedSyllable[],
  history: Readonly<Record<string, readonly number[]>> | null = null,
): CompiledScore {
  const score = ArrangementScore.parse(input);
  const bar_seconds = 240 / score.tempo_bpm;
  const step_seconds = bar_seconds / 8;
  const duration_seconds = score.bars * bar_seconds;
  const timing = validate_timing(lyric_timing, duration_seconds);
  if (score.schema_version === 2) return compile_jingle(score, timing, history);
  const backing: Note[] = [];
  const chords: z.infer<typeof Chord>[] = [];

  for (let bar = 0; bar < score.bars; bar++) {
    const chord_degree = score.progression[bar % score.progression.length]!;
    const start_seconds = bar * bar_seconds;
    const pitches = [0, 2, 4].map(degree => scale_pitch(score, chord_degree, degree, ROOT_PITCH.pad));
    chords.push(Chord.parse({
      start_seconds,
      duration_seconds: bar_seconds,
      root_midi: pitches[0],
      pitches,
    }));

    for (const track of score.tracks) {
      if (track.instrument === "pad" || track.instrument === "bass" || track.instrument === "lead") {
        for (const event of track.events) {
          backing.push({
            start: start_seconds + event.step * step_seconds,
            duration: event.duration_steps * step_seconds,
            pitch: scale_pitch(score, chord_degree, event.degree, ROOT_PITCH[track.instrument]),
            instrument: track.instrument,
            gain: GAIN[track.instrument],
          });
        }
      } else {
        for (const event of track.events) {
          backing.push({
            start: start_seconds + event.step * step_seconds,
            duration: event.duration_steps * step_seconds,
            pitch: DRUM_PITCH[track.instrument],
            instrument: track.instrument,
            gain: GAIN[track.instrument],
          });
        }
      }
    }
  }

  const vocal: Note[] = [];
  const compiled_timing = timing.map((row, index) => {
    const bar = Math.floor(row.start_seconds / bar_seconds);
    const chord_degree = score.progression[bar % score.progression.length]!;
    const degree = score.hook_motif[index % score.hook_motif.length]!;
    const pitch = scale_pitch(score, chord_degree, degree, ROOT_PITCH.vocal);
    vocal.push({ start: row.start_seconds, duration: row.duration_seconds, pitch, instrument: "vocal", gain: GAIN.vocal });
    return { ...row, midi_note: pitch };
  });

  const by_time = (left: Note, right: Note) =>
    left.start - right.start || left.instrument.localeCompare(right.instrument) || left.pitch - right.pitch;
  backing.sort(by_time);
  vocal.sort(by_time);

  const melodies = {
    lead: backing.filter(note => note.instrument === "lead").map(note => note.pitch),
    vocal: vocal.map(note => note.pitch),
  };
  const similarity = screen(melodies, history);

  return {
    duration_seconds,
    backing,
    vocal,
    chords,
    timing: compiled_timing,
    melodies,
    similarity,
  };
}

function chord_tone(score: ArrangementScore, chord: number, target: number, low: number, high: number): number {
  const candidates = [-14, -7, 0, 7, 14].flatMap(octave => [0, 2, 4].map(degree =>
    scale_pitch(score, chord, degree + octave, 48))).filter(pitch => pitch >= low && pitch <= high);
  return candidates.reduce((best, pitch) => Math.abs(pitch - target) < Math.abs(best - target) ? pitch : best);
}

function compile_jingle(score: ArrangementScore, timing: TimedSyllable[], history: Readonly<Record<string, readonly number[]>> | null): CompiledScore {
  const bar_seconds = 240 / score.tempo_bpm, step_seconds = bar_seconds / 8;
  if (timing[0]!.start_seconds < 2 * bar_seconds ||
      timing.some((row, index) => row.syllable_index === 0 &&
        (Math.abs(row.start_seconds / bar_seconds - Math.round(row.start_seconds / bar_seconds)) > 1e-7 ||
          index > 0 && row.start_seconds - timing[index - 1]!.start_seconds - timing[index - 1]!.duration_seconds < step_seconds - 1e-9))) {
    throw new RangeError("Jingle phrases need bar-aligned starts after the intro and rests between lines");
  }
  const phrase_bars = new Set(timing.filter(row => row.syllable_index === 0)
    .map(row => Math.floor((row.start_seconds + 1e-9) / bar_seconds)));
  const phrase_ends = new Set(timing.filter((row, index) => timing[index + 1]?.line_index !== row.line_index)
    .map(row => Math.floor((row.start_seconds + 1e-9) / bar_seconds)));
  const progression = Array.from({ length: score.bars }, (_, bar) =>
    bar === score.bars - 1 ? 0 : bar === score.bars - 2 ? 4 :
      bar < 2 || phrase_bars.has(bar) || phrase_ends.has(bar) ? 0 : score.progression[bar % 4]!);
  const hook = score.hook_motif.map(degree => chord_tone(score, 0, scale_pitch(score, 0, degree, 48), 48, 67));
  if (new Set(hook).size < 2) throw new RangeError("The hook needs distinct audible pitches in the vocal range");
  const vocal: Note[] = [];
  const compiled_timing = timing.map((row, index) => {
    const bar = Math.floor((row.start_seconds + 1e-9) / bar_seconds);
    if (bar >= score.bars - 2 || Math.abs(row.start_seconds / step_seconds - Math.round(row.start_seconds / step_seconds)) > 1e-7) {
      throw new RangeError("Jingle syllables must use the eighth-note grid before the cadence");
    }
    const ending = timing[index + 1]?.line_index !== row.line_index;
    const target = ending ? 48 + score.key_root : hook[row.syllable_index % hook.length]!;
    const pitch = chord_tone(score, progression[bar]!, target, 48, 67);
    const duration = Math.min(row.duration_seconds, (bar + 1) * bar_seconds - row.start_seconds);
    const event = SyllableNote.parse({ ...row, midi_note: pitch, duration_seconds: duration });
    vocal.push({ start: event.start_seconds, duration, pitch, instrument: "vocal", gain: GAIN.vocal });
    return event;
  });
  const backing: Note[] = [];
  const chords: z.infer<typeof Chord>[] = [];
  let voicing = [0, 2, 4].map(degree => scale_pitch(score, 0, degree, 48));
  for (let bar = 0; bar < score.bars; bar++) {
    const chord = progression[bar]!, start = bar * bar_seconds;
    const closing = bar === score.bars - 1;
    const inversions = [0, 1, 2].flatMap(inversion => [-12, 0].map(octave =>
      [0, 2, 4].map((degree, voice) => scale_pitch(score, chord, degree, 48) + octave + (voice < inversion ? 12 : 0)).sort((a, b) => a - b)));
    const movement = (pitches: number[]) => pitches.reduce((sum, pitch, voice) => sum + Math.abs(pitch - voicing[voice]!), 0);
    voicing = inversions.reduce((best, pitches) => movement(pitches) < movement(best) ? pitches : best);
    chords.push(Chord.parse({ start_seconds: start, duration_seconds: bar_seconds,
      root_midi: scale_pitch(score, chord, 0, 48), pitches: voicing }));
    for (const track of score.tracks) {
      if (track.instrument === "lead") continue;
      if (track.instrument === "pad" || track.instrument === "bass") {
        const events = closing ? [{ step: 0, duration_steps: 8, degree: 0 }] : track.events;
        for (const event of events) {
          const pitches = track.instrument === "pad" ? voicing :
            [chord_tone(score, chord, scale_pitch(score, chord, event.degree, 36), 24, 55)];
          for (const pitch of pitches) backing.push({
            start: start + event.step * step_seconds, duration: event.duration_steps * step_seconds, pitch,
            instrument: track.instrument, gain: GAIN[track.instrument] * (event.step % 2 ? 0.8 : 1),
          });
        }
      } else {
        for (const event of track.events) {
          if (closing && (track.instrument !== "kick" || event.step !== 0)) continue;
          backing.push({ start: start + event.step * step_seconds, duration: event.duration_steps * step_seconds,
            pitch: DRUM_PITCH[track.instrument], instrument: track.instrument, gain: GAIN[track.instrument] * (event.step % 2 ? 0.8 : 1) });
        }
      }
    }
  }
  // The spoken mix hears the guide; the vocoded mix doubles the same melody, never a counterline.
  backing.push(...vocal.map(note => ({ ...note, pitch: note.pitch + 12, instrument: "lead", gain: 0.045 })));
  const rhythm_track = score.tracks.find(track => track.instrument === "lead")!;
  const weights = hook.map((_, index) => rhythm_track.events[index % rhythm_track.events.length]!.duration_steps);
  const slots = phrase_slots(hook.length, 7, weights, 3);
  for (const bar of [0, 1]) {
    let tick = bar * 8;
    hook.forEach((pitch, index) => {
      backing.push({ start: tick * step_seconds, duration: slots[index]! * step_seconds * 0.85,
        pitch: pitch + 12, instrument: "lead", gain: index === 0 ? 0.075 : 0.06 });
      tick += slots[index]!;
    });
  }
  backing.push({ start: (score.bars - 1) * bar_seconds, duration: bar_seconds * 0.9,
    pitch: 60 + score.key_root, instrument: "lead", gain: 0.075 });
  const by_time = (left: Note, right: Note) => left.start - right.start || left.instrument.localeCompare(right.instrument) || left.pitch - right.pitch;
  backing.sort(by_time);
  const melodies = { lead: backing.filter(note => note.instrument === "lead").map(note => note.pitch), vocal: vocal.map(note => note.pitch) };
  return { duration_seconds: score.bars * bar_seconds, backing, vocal, chords, timing: compiled_timing,
    melodies, similarity: screen(melodies, history) };
}
