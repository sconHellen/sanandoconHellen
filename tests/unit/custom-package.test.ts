import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { SCENE_STYLE, parseLiteral, playerFromPage, sceneFromPage, unpackPackage } from "../../lib/custom-meditation/package.ts";
import { makeZip } from "../fixtures/zip-writer.ts";

const PAGE = readFileSync("design/meditaciones/Espacio divino/meditaciones/Conectar con lo divino.html", "utf8");
const VOICE = readFileSync("tests/fixtures/media/meditaciones/espacio-divino/divino/voz.mp4");
const MUSIC = readFileSync("tests/fixtures/media/meditaciones/espacio-divino/divino/musica.mp4");
const CATALOG = JSON.parse(readFileSync("content/meditations.json", "utf8")).meditations as Record<string, { id: string; n: string; ch: unknown; ln: unknown; end: number; env?: string }>;

test("parses her JS literals without running them", () => {
  assert.deepEqual(parseLiteral(`[{t:0, n:"Uno: dos", l:[[1.5,'it\\'s <em>x</em>'],]},]`), [{ t: 0, n: "Uno: dos", l: [[1.5, "it's <em>x</em>"]] }]);
  assert.deepEqual(parseLiteral(`{a:1e3,b:true}`), { a: 1000, b: true });
  assert.throws(() => parseLiteral(`[alert(1)]`));
});

test("every standalone page of the catalog gives the same data and scene already published", () => {
  const byTitle = new Map(Object.values(CATALOG).map((m) => [m.n, m]));
  const strip = (s: string) => s.split(SCENE_STYLE).join("").replace(/\n/g, "");
  let checked = 0;
  for (const space of readdirSync("design/meditaciones")) {
    const dir = join("design/meditaciones", space, "meditaciones");
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) {
      const html = readFileSync(join(dir, f), "utf8");
      const r = playerFromPage(html);
      assert.ok(r.ok, f);
      const m = byTitle.get(r.player.title);
      if (!m) continue; // a title renamed in the catalog
      assert.deepEqual([r.player.ch, r.player.ln, r.player.end, r.player.env], [m.ch, m.ln, m.end, m.env], f);
      assert.equal(strip(sceneFromPage(html)!), strip(readFileSync(join("content/escenas", `${m.id}.html`), "utf8")), f);
      checked++;
    }
  }
  assert.ok(checked >= 16, `only ${checked} pages checked`);
});

test("the scene has no audio of its own, no fonts from Google and the player's clock", () => {
  const scene = sceneFromPage(PAGE)!;
  assert.ok(scene.includes(SCENE_STYLE));
  assert.ok(!/src="(voz|musica)/.test(scene));
  assert.ok(!scene.includes("fonts.googleapis.com"));
  assert.ok(scene.includes("addEventListener('message'"));
  assert.equal(sceneFromPage("<html><body>hola</body></html>"), null);
});

test("unpacks a package: voice and music by the names the page uses, inside a folder or not", () => {
  const page = PAGE.replace('src="voz.mp4"', 'src="voz-v3.mp4"');
  const zip = makeZip({ "Conectar/index.html": page, "Conectar/voz-v3.mp4": VOICE, "Conectar/voz-vieja.mp4": VOICE, "Conectar/musica.mp4": MUSIC, "__MACOSX/Conectar/._index.html": "x" }, { deflate: true });
  const r = unpackPackage(zip);
  assert.ok(r.ok);
  assert.equal(r.voice.name, "voz-v3.mp4");
  assert.equal(r.music?.name, "musica.mp4");
  assert.equal(r.player.title, "Conectar con lo divino");
  assert.equal(r.player.end, 836.5);
  assert.equal(r.player.music, true);
  assert.ok(r.player.ln.length > 10);

  const noMusic = unpackPackage(makeZip({ "index.html": PAGE, "voz.mp4": VOICE }));
  assert.ok(noMusic.ok && noMusic.music === null && noMusic.player.music === false);
});

test("explains what is missing or wrong", () => {
  const err = (files: Record<string, Buffer | string>) => {
    const r = unpackPackage(makeZip(files));
    return r.ok ? "" : r.error;
  };
  assert.match(err({ "voz.mp4": VOICE }), /index\.html/);
  assert.match(err({ "index.html": PAGE }), /voz/);
  assert.match(err({ "index.html": PAGE, "voz.mp4": "no soy un video" }), /no parece un archivo \.mp4/);
  assert.match(err({ "index.html": "<html><title>x</title></html>", "voz.mp4": VOICE }), /capítulos/);
  const r = unpackPackage(Buffer.from("esto no es un zip"));
  assert.ok(!r.ok && /\.zip/.test(r.error));
});

test("a package's files sit together, and erasing the account removes all of them", async () => {
  const { packageKeys, packagePart } = await import("../../lib/custom-meditation/service.ts");
  const { storedFilesOf } = await import("../../lib/admin/ops.ts");
  const k = packageKeys("abc", "n1");
  assert.deepEqual(k, { voice: "personalizadas/abc/n1/voz.mp4", music: "personalizadas/abc/n1/musica.mp4", scene: "personalizadas/abc/n1/escena.html" });
  assert.equal(packagePart(k.voice, "music"), k.music);
  assert.equal(packagePart(k.voice, "scene"), k.scene);
  assert.deepEqual(storedFilesOf(k.voice, { end: 1 }), [k.voice, k.music, k.scene]);
  assert.deepEqual(storedFilesOf("personalizadas/abc/x.mp3", null), ["personalizadas/abc/x.mp3"]);
  assert.deepEqual(storedFilesOf(null, null), []);
});
