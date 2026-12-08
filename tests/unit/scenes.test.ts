import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { SCENE_CSP, sceneRequirement } from "../../lib/media/scenes.ts";
import { designMeditations, sanitizeScene } from "../../scripts/design/import-spaces.ts";

const data = JSON.parse(readFileSync(new URL("../../content/meditations.json", import.meta.url), "utf8"));
const ids = Object.keys(data.meditations);
const sceneDir = new URL("../../content/escenas/", import.meta.url);

test("scene access: free samples for everyone, the rest with a plan, unknown ids refused", () => {
  assert.equal(sceneRequirement("gratitud", ids, ["gratitud"]), "gift");
  assert.equal(sceneRequirement("escalera", ids, ["gratitud"]), "plan");
  assert.equal(sceneRequirement("no-existe", ids, []), null);
  assert.equal(sceneRequirement("../secret", ids, []), null);
  assert.equal(sceneRequirement("constructor", ids, []), null);
});

test("scenes are sandboxed, offline and framed only by the site", () => {
  assert.match(SCENE_CSP, /sandbox allow-scripts(;|$)/);
  assert.doesNotMatch(SCENE_CSP, /allow-same-origin/);
  assert.match(SCENE_CSP, /default-src 'none'/);
  assert.match(SCENE_CSP, /frame-ancestors 'self'/);
  assert.doesNotMatch(SCENE_CSP, /connect-src/);
});

test("every meditation has its own embeddable scene, without third-party requests", () => {
  const files = new Set(readdirSync(sceneDir));
  for (const id of ids) {
    assert.ok(files.has(`${id}.html`), `scene missing for ${id}`);
    const html = readFileSync(new URL(`${id}.html`, sceneDir), "utf8");
    assert.ok(html.includes("addEventListener('message'"), `${id}: scene does not follow the player's time`);
    assert.doesNotMatch(html, /https?:\/\//, `${id}: scene loads something from outside`);
  }
});

test("design import reads the space's meditations and strips Google Fonts", () => {
  const html = `<script>const MEDS=[{"id":"x","n":"X","ch":[[0,"a"]]}];\nconst SCN=[];</script>`;
  assert.deepEqual(designMeditations(html).map((m) => m.id), ["x"]);
  const scene = `<head><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=A"></head>`;
  assert.equal(sanitizeScene(scene), "<head></head>");
});

test("every meditation has its texts from Hellen's space design", () => {
  for (const m of Object.values<{ id: string; d: string; ben: string[]; dato: string }>(data.meditations)) {
    assert.ok(m.d, `${m.id}: description`);
    assert.ok(m.ben.length, `${m.id}: "Lo que te puede regalar"`);
    assert.ok(m.dato, `${m.id}: "Un dato curioso"`);
  }
});
