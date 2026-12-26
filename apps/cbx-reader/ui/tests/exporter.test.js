import test from "node:test";
import assert from "node:assert/strict";
import { drawLettering } from "../src/exporter.js";

// Use a fixed-width font so line breaks depend on the exporter, not on fonts
// installed on the test machine. art_region uses the same layout without Path2D.
function printLines(text) {
  const lines = [];
  const canvas = {
    save() {}, restore() {}, translate() {}, rotate() {},
    measureText(value) {
      return { width: Array.from(value).length * Number(this.font.match(/([\d.]+)px/)[1]) };
    },
    fillText(line) { lines.push(line); },
  };
  const balloon = { kind: "art_region", rect: { x: 0, y: 0, w: 100, h: 100 } };
  drawLettering(canvas, balloon, { text }, { x: 0, y: 0, w: 226, h: 360 }, [700, 900], "monospace");
  return lines;
}

test("CJK lettering wraps without adding spaces or leaving punctuation on the wrong side", () => {
  for (const text of ["時計の針は今、十時十分を指している。", "小猫看着我说：“你开花了！”"]) {
    const lines = printLines(text);
    assert.ok(lines.length > 1);
    assert.equal(lines.join(""), text);
    for (const line of lines) {
      assert.ok(Array.from(line).length <= 6);
      assert.doesNotMatch(line, /^[、。！：”]|[“「]$/u);
    }
  }
});

test("Mixed lines keep times intact, and western lines still wrap at spaces", () => {
  const mixed = printLines("時計は10:10を指す。");
  assert.equal(mixed.join(""), "時計は10:10を指す。");
  assert.ok(mixed.some(line => line.includes("10:10")));
  assert.deepEqual(printLines("Una vez más"), ["Una", "vez", "más"]);
  assert.deepEqual(printLines("Un bol"), ["Un bol"]);
});
