import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { render_backing } from "../apps/api/src/backing.js";
import { SAMPLE_RATE, normalize, synthesize, write_midi, write_wav } from "../apps/api/src/dsp.js";
import { LyricDraft, LyricRequest, lyric_syllables, validate_draft } from "../apps/api/src/lyrics.js";
import { REPOSITORY_ROOT, load_inputs, save_json } from "../apps/api/src/render.js";
import { NewArrangementScore, compile_score, score_lyric_timing } from "../apps/api/src/score_dsl.js";

/** Write an original instrumental jingle guide and lyrics locally; existing output directories are never overwritten. */
export async function main(args = process.argv.slice(2)): Promise<void> {
  const { values } = parseArgs({ args, options: { output: { type: "string", default: "renders/coherent-jingle-20261128" } } });
  const directory = resolve(REPOSITORY_ROOT, values.output!);
  const brief = load_inputs()[0]![0];
  const lines = [
    `${brief.name}, tune ups for your ride`,
    `Call ${brief.name} today`,
  ];
  const request = LyricRequest.parse({ brief, cta: lines[1], product_path: "spoken" });
  const draft = validate_draft(request, LyricDraft.parse({
    hook: lines[0], lyrics: lines.join("\n"), cta: lines[1],
    syllables_per_line: lines.map(line => lyric_syllables(line, {}).length),
    rhyme_scheme: "--", brand_count: 2,
  }));
  const score = NewArrangementScore.parse({
    schema_version: 2, style: "retro-synth", tempo_bpm: 120, time_signature: "4/4",
    key_root: 2, mode: "major", bars: 8, progression: [0, 5, 3, 4], hook_motif: [0, 2, 4, 2, 0],
    tracks: [
      { instrument: "pad", events: [{ step: 0, degree: 0, duration_steps: 8 }] },
      { instrument: "bass", events: [{ step: 0, degree: 0, duration_steps: 2 }, { step: 4, degree: 4, duration_steps: 2 }] },
      { instrument: "lead", events: [{ step: 0, degree: 0, duration_steps: 2 }, { step: 2, degree: 2, duration_steps: 1 }, { step: 4, degree: 4, duration_steps: 2 }] },
      { instrument: "kick", events: [{ step: 0, duration_steps: 1 }, { step: 4, duration_steps: 1 }] },
      { instrument: "snare", events: [{ step: 2, duration_steps: 1 }, { step: 6, duration_steps: 1 }] },
      { instrument: "hat", events: [{ step: 0, duration_steps: 1 }, { step: 2, duration_steps: 1 }, { step: 4, duration_steps: 1 }, { step: 6, duration_steps: 1 }] },
    ],
  });
  const compiled = compile_score(score, score_lyric_timing(score, lines, {}));
  const seed = 20261128;
  const rendered = await render_backing(compiled.backing, seed, compiled.duration_seconds, score.tempo_bpm);
  const audio = normalize(rendered.audio, score.tempo_bpm);
  const lead = compiled.backing.filter(note => note.instrument === "lead");
  const pitched = compiled.backing.filter(note => ["pad", "bass", "lead"].includes(note.instrument));
  const clashes = pitched.filter(note => compiled.chords.some(chord =>
    note.start < chord.start_seconds + chord.duration_seconds - 1e-9 &&
    note.start + note.duration > chord.start_seconds + 1e-9 &&
    !chord.pitches.some(pitch => pitch % 12 === note.pitch % 12))).length;
  const overlaps = lead.filter((note, index) => index > 0 && note.start < lead[index - 1]!.start + lead[index - 1]!.duration - 1e-9).length;
  const hook = lead.slice(0, score.hook_motif.length).map(note => note.pitch);
  const hook_recalled = hook.every((pitch, index) => pitch === lead[index + hook.length]!.pitch);
  const rhythm_variants = new Set(compiled.vocal.map(note => note.duration.toFixed(6))).size;
  const pad_matches = compiled.chords.every(chord => {
    const played = compiled.backing.filter(note => note.instrument === "pad" && Math.abs(note.start - chord.start_seconds) < 1e-9);
    return played.length === chord.pitches.length && played.every((note, index) => note.pitch === chord.pitches[index]);
  });
  let peak = 0, square = 0;
  for (const sample of audio) { peak = Math.max(peak, Math.abs(sample)); square += sample * sample; }
  if (clashes || overlaps || !hook_recalled || !pad_matches || rhythm_variants < 2 ||
      lead.at(-1)!.pitch % 12 !== score.key_root || compiled.duration_seconds >= 20 ||
      audio.length !== Math.round(compiled.duration_seconds * SAMPLE_RATE) ||
      !audio.every(Number.isFinite) || peak <= 0 || peak > 1) {
    throw new Error("The sample did not meet its musical structure or PCM checks");
  }
  mkdirSync(dirname(directory), { recursive: true });
  mkdirSync(directory);
  write_wav(join(directory, "jingle.wav"), audio);
  write_wav(join(directory, "melody.wav"), normalize(synthesize(lead, {
    seed, duration_seconds: compiled.duration_seconds, tempo_bpm: score.tempo_bpm,
  }), score.tempo_bpm));
  write_midi(join(directory, "score.mid"), [...compiled.backing, ...compiled.vocal], compiled.duration_seconds, rendered.palette, score.tempo_bpm);
  save_json(join(directory, "arrangement.json"), score);
  save_json(join(directory, "score.json"), [...compiled.backing, ...compiled.vocal]);
  save_json(join(directory, "timing.json"), compiled.timing);
  writeFileSync(join(directory, "lyrics.txt"), `${draft.lyrics}\n`);
  save_json(join(directory, "manifest.json"), {
    origin: "Original locally authored sample; no model or Speech request",
    treatment: "Instrumental melody guide, not sung vocals",
    brief_id: brief.brief_id, seed, score_schema_version: score.schema_version,
    duration_seconds: audio.length / SAMPLE_RATE, tempo_bpm: score.tempo_bpm,
    renderer: rendered.renderer, soundfont: rendered.soundfont,
    peak_dbfs: 20 * Math.log10(peak), rms_dbfs: 20 * Math.log10(Math.sqrt(square / audio.length)),
    checks: { chord_clashes: clashes, lead_overlaps: overlaps, hook_recalled, pad_matches, rhythm_variants, passed: true },
    similarity: compiled.similarity,
    human_listening: "Pending user audition", rights_review: "Pending human review",
  });
  console.error(`INFO: Wrote a ${compiled.duration_seconds}-second instrumental jingle to ${directory}; listening approval remains pending.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    console.error("ERROR: Local sample render failed", error);
    process.exitCode = 1;
  });
}
