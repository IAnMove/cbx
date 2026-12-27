import test from "node:test";
import assert from "node:assert/strict";
import { scrollAnchorY, scrollTargetY } from "../src/page-renderer.js";

// El mar de arriba, phone viewport 375 × 760. Pages 6, 7, 12 and 13
// have two panels each. Their height is less than 40% of the reading area.
const phone = { scrollHeight: 6871, clientHeight: 703 };

test("Back and Next put each short panel under the reading line, even on the last page", () => {
  for (const pageTop of [2608, 3130, 5738, 6260]) {
    const upper = scrollTargetY(phone, pageTop, 250, 0);
    const lower = scrollTargetY(phone, pageTop + 266, 250, 0);
    assert.ok(upper < lower);
    const line = scrollAnchorY({ ...phone, scrollTop: upper });
    assert.ok(line >= pageTop && line < pageTop + 250);
    assert.ok(scrollAnchorY({ ...phone, scrollTop: lower }) >= pageTop + 266);
  }
});

test("reopening restores the precise scroll fraction when its panel is visible", () => {
  assert.equal(scrollTargetY(phone, 3651, 516, 3700 / 6168), 3700);
  assert.equal(scrollTargetY(phone, 6526, 250, 1), 6168);
});

test("Back from the last panel visibly moves the strip on a tall, narrow phone", () => {
  const tall = { scrollHeight: 5933, clientHeight: 843 };
  const upper = scrollTargetY(tall, 5352, 213, 0);
  const lower = scrollTargetY(tall, 5579, 213, 0);
  assert.ok(upper < lower);
  assert.equal(lower, tall.scrollHeight - tall.clientHeight);
});

test("a changed layout cannot leave the restored panel entirely off screen", () => {
  const top = scrollTargetY(phone, 3651, 516, 0.3);
  assert.ok(top <= 3651 && top + phone.clientHeight >= 3651 + 516);
  assert.equal(scrollTargetY(phone, 0, 250, 0), 0);
  assert.equal(scrollTargetY(phone, 1620, 1400, 0), 1620);
  assert.equal(scrollTargetY({ scrollHeight: 600, clientHeight: 600 }, 420, 100, 0), 0);
});
