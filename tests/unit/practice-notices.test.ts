import { test } from "node:test";
import assert from "node:assert/strict";
import { BREATHINGS } from "../../content/breathing.ts";
import { SPACES } from "../../content/spaces.ts";
import { breathingNotice, isEmotional } from "../../lib/practice/notices.ts";

test("intense or with retention: only 4·7·8 and the breath of fire", () => {
  const intense = BREATHINGS.filter((b) => breathingNotice(b) === "intense").map((b) => b.id);
  assert.deepEqual(intense, ["478", "fuelle"]);
  assert.equal(breathingNotice(BREATHINGS.find((b) => b.id === "cuadrada")!), "gentle", "the design shows the square breathing with the gentle notice");
});

test("the emotional notice: spaces Sanar mis emociones and Calmar mi ansiedad", () => {
  const emotional = SPACES.filter((s) => isEmotional(s.group)).map((s) => s.slug);
  assert.deepEqual(emotional.sort(), ["calmar-mi-ansiedad", "sanar-mis-emociones"]);
});
