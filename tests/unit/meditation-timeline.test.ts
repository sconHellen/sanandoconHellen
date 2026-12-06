import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clock, emphasisParts, indexAt, musicGainAt, resumePoint, speakingAt } from "../../lib/meditation/timeline.ts";

const data = JSON.parse(readFileSync(new URL("../../content/meditations.json", import.meta.url), "utf8"));

test("current line and chapter", () => {
  const ln: [number, string][] = [[0, "a"], [10, "b"], [25.5, "c"]];
  assert.equal(indexAt(ln, -1), -1);
  assert.equal(indexAt(ln, 0), 0);
  assert.equal(indexAt(ln, 9.99), 0);
  assert.equal(indexAt(ln, 10), 1);
  assert.equal(indexAt(ln, 999), 2);
  assert.equal(indexAt([], 5), -1);
});

test("music ducks while the voice speaks", () => {
  const env = "0011";
  assert.equal(speakingAt(env, 0.4), false);
  assert.equal(speakingAt(env, 1.0), true);
  assert.equal(speakingAt(env, 99), false, "after the envelope ends");
  assert.equal(speakingAt(undefined, 1), false);
  assert.equal(musicGainAt(env, 1.2), 0.45);
  assert.equal(musicGainAt(env, 0), 1);
});

test("every meditation has a voice envelope covering its length, sorted lines and chapters", () => {
  for (const m of Object.values<{ id: string; env: string; end: number; ln: [number, string][]; ch: [number, string][] }>(data.meditations)) {
    assert.match(m.env, /^[01]+$/, m.id);
    assert.ok(Math.abs(m.env.length / 2 - m.end) < 40, `${m.id}: envelope ${m.env.length / 2}s vs ${m.end}s`);
    for (const list of [m.ln, m.ch]) for (let i = 1; i < list.length; i++) assert.ok(list[i]![0] >= list[i - 1]![0], `${m.id} sorted`);
  }
});

test("formatting and emphasis without HTML", () => {
  assert.equal(clock(0), "0:00");
  assert.equal(clock(724.77), "12:04");
  assert.equal(clock(3725), "1:02:05");
  assert.deepEqual(emphasisParts("Baja <em>los párpados</em>."), [
    { text: "Baja ", em: false },
    { text: "los párpados", em: true },
    { text: ".", em: false },
  ]);
  assert.deepEqual(emphasisParts("<script>x</script>hola"), [{ text: "xhola", em: false }], "tags other than <em> are dropped");
});

test("resume only from a meaningful point", () => {
  assert.equal(resumePoint(undefined, 600), 0);
  assert.equal(resumePoint(10, 600), 0);
  assert.equal(resumePoint(300, 600), 300);
  assert.equal(resumePoint(590, 600), 0);
});
