import { evaluateCondition, resolveLocalizedEntry, speakerName } from "./store.js";
import { collectRevealedBalloonIdsForBeat, visiblePanelsInBeat } from "./navigation.js";

function normalizeText(str) {
  return String(str || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/**
 * Spoiler-aware full-text dialogue search:
 * - scope="read" (default): ONLY searches balloons actually revealed to the reader
 *   (tracked by stable balloon IDs in `tab.revealedBalloonIds`, falling back to
 *   the current beat's currently visible balloons if the set has not been initialized).
 * - scope="all": searches the entire work, flagging unrevealed/locked matches clearly so
 *   jumping to them enters Explore Mode without executing narrative actions.
 */
export function searchComicDialogues(tab, query, { scope = "read" } = {}) {
  const q = normalizeText(query).trim();
  if (!q || !tab) return [];

  const beats = tab.timeline?.beats || [];
  let revealedBalloons;
  if (tab.revealedBalloonIds instanceof Set) {
    revealedBalloons = tab.revealedBalloonIds;
  } else {
    const curBeat = beats[tab.beatIndex];
    revealedBalloons = new Set(
      collectRevealedBalloonIdsForBeat(curBeat, tab.narrativeState, {
        currentStep: tab.currentStep || 0,
        revealedHotspotIds: tab.revealedHotspotIds || new Set(),
        showAllDialogues: false,
      })
    );
  }

  const results = [];

  for (const beat of beats) {
    const visiblePanels = new Set(
      visiblePanelsInBeat(beat, tab.narrativeState).map((rp) => rp.panel.id)
    );

    for (const rp of beat.panels) {
      const panelVisible = visiblePanels.has(rp.panel.id);
      for (const b of rp.panel.balloons || []) {
        const condMet = panelVisible && evaluateCondition(b.condition, tab.narrativeState);
        const balloonRevealed = revealedBalloons.has(b.id);
        if (scope === "read" && !balloonRevealed) continue;

        const primary = resolveLocalizedEntry(tab.localePack, b.textKey, tab.fallbackLocalePack).text;
        const secondary = tab.secondaryLocalePack
          ? resolveLocalizedEntry(tab.secondaryLocalePack, b.textKey, null).text
          : "";
        const speaker = speakerName(tab.localePack, b.speaker) || "";

        const inPrimary = normalizeText(`${speaker} ${primary}`).includes(q);
        const inSecondary = Boolean(secondary) && normalizeText(secondary).includes(q);
        if (!inPrimary && !inSecondary) continue;

        results.push({
          beatIndex: beat.index,
          pageIndex: beat.pageIndex,
          panelId: rp.panel.id,
          balloonId: b.id,
          hotspotId: b.hotspotId || null,
          stepIndex: b.stepIndex || 0,
          speaker,
          text: primary,
          matchedInSecondary: !inPrimary && inSecondary,
          secondaryLangLabel: tab.secondaryLocalePack?.label || tab.secondaryLocale || null,
          isLocked: !condMet,
          isUnread: !balloonRevealed,
        });
      }
    }
  }
  return results;
}
