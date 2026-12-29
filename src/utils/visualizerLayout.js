/**
 * Deterministic cumulative scene resolver and responsive non-overlapping auto-layout engine
 * for SkillSaathi YouTube-style explainers (desktop 960x430 & compact mobile 420x360).
 */

export const STAGE_WIDTH = 960;
export const BASE_STAGE_HEIGHT = 430;
export const COMPACT_STAGE_WIDTH = 420;
export const COMPACT_BASE_HEIGHT = 360;

/**
 * Resolve sequential scene deltas into concrete per-scene stage frames,
 * keeping persistent objects mounted by ID and preserving ordered action beats for audio sync.
 */
export function buildCumulativeFrames(scenes = []) {
  const frames = [];
  const activeMap = new Map();

  for (let idx = 0; idx < scenes.length; idx += 1) {
    const scene = scenes[idx];
    if (!scene) continue;

    const incomingIds = new Set((scene.elements || []).map((e) => e.id));
    const actionIds = new Set(
      (scene.actions || [])
        .flatMap((a) => [a.targetId, a.fromId, a.toId])
        .filter(Boolean)
    );
    const explicitRemovals = new Set(scene.removedIds || []);
    for (const act of scene.actions || []) {
      if (act.type === 'remove' && act.targetId) {
        explicitRemovals.add(act.targetId);
      }
    }

    let reusedCount = 0;
    for (const existingId of activeMap.keys()) {
      if (incomingIds.has(existingId) || actionIds.has(existingId) || explicitRemovals.has(existingId)) {
        reusedCount += 1;
      }
    }

    const hasIncomingVarPanel = (scene.elements || []).some((e) => e.type === 'variable_panel');
    const prevVarsPanel = activeMap.get('vars_main');

    if (activeMap.size > 0 && reusedCount === 0 && (scene.elements || []).length > 0) {
      activeMap.clear();
      // Preserve single persistent variable panel across section switches when the new scene also tracks variables
      if (hasIncomingVarPanel && prevVarsPanel) {
        activeMap.set('vars_main', prevVarsPanel);
      }
    }

    for (const remId of explicitRemovals) {
      activeMap.delete(remId);
    }

    const appearingIds = new Set();
    const highlightedIds = new Set();
    const changedIds = new Set();

    const idRemap = new Map();

    for (const el of scene.elements || []) {
      let normalizedId = el.type === 'variable_panel' ? 'vars_main' : el.id;

      // Also deduplicate persistent boxes by normalized title so e.g. two "Ocean" cards never appear side-by-side
      if (el.type === 'box' && el.props?.title && !activeMap.has(normalizedId)) {
        const incomingTitle = String(el.props.title).trim().toLowerCase();
        for (const [existingId, existingEl] of activeMap.entries()) {
          if (
            existingEl.type === 'box' &&
            String(existingEl.props?.title || '').trim().toLowerCase() === incomingTitle
          ) {
            idRemap.set(normalizedId, existingId);
            normalizedId = existingId;
            break;
          }
        }
      }

      const existed = activeMap.has(normalizedId);
      if (!existed) appearingIds.add(normalizedId);
      else changedIds.add(normalizedId);

      const prev = activeMap.get(normalizedId);
      let nextProps = { ...(prev?.props || {}), ...(el.props || {}) };
      if (el.type === 'arrow') {
        if (nextProps.fromId && idRemap.has(nextProps.fromId)) {
          nextProps.fromId = idRemap.get(nextProps.fromId);
        }
        if (nextProps.toId && idRemap.has(nextProps.toId)) {
          nextProps.toId = idRemap.get(nextProps.toId);
        }
      }

      // Keep each variable entry in vars_main under one stable name and mark changed when value updates
      if (el.type === 'variable_panel') {
        const mergedMap = new Map();
        for (const pv of prev?.props?.variables || []) {
          if (!pv?.name) continue;
          mergedMap.set(pv.name, { name: pv.name, value: String(pv.value ?? ''), changed: false });
        }
        for (const nv of el.props?.variables || []) {
          if (!nv?.name) continue;
          const prevVar = mergedMap.get(nv.name);
          const nextVal = String(nv.value ?? '');
          const didChange = prevVar ? prevVar.value !== nextVal : Boolean(nv.changed);
          mergedMap.set(nv.name, {
            name: nv.name,
            value: nextVal,
            changed: Boolean(nv.changed) || didChange,
          });
        }
        nextProps = {
          title: el.props?.title || prev?.props?.title || 'Variables',
          variables: [...mergedMap.values()].slice(0, 8),
        };
      }

      activeMap.set(normalizedId, {
        id: normalizedId,
        type: el.type,
        zone: el.zone || prev?.zone || (el.type === 'variable_panel' ? 'right' : 'center'),
        props: nextProps,
      });
    }

    for (const act of scene.actions || []) {
      const tgt = act.targetId ? (idRemap.get(act.targetId) || act.targetId) : '';
      const fId = act.fromId ? (idRemap.get(act.fromId) || act.fromId) : '';
      const tId = act.toId ? (idRemap.get(act.toId) || act.toId) : '';
      if (act.type === 'appear' && tgt) {
        appearingIds.add(tgt);
      } else if (act.type === 'highlight' && tgt) {
        highlightedIds.add(tgt);
      } else if (act.type === 'move' && tgt && activeMap.has(tgt) && act.zone) {
        const cur = activeMap.get(tgt);
        activeMap.set(tgt, { ...cur, zone: act.zone });
      } else if (act.type === 'change_value' && tgt && activeMap.has(tgt)) {
        changedIds.add(tgt);
        const cur = activeMap.get(tgt);
        const nextProps = { ...cur.props };
        if (act.value !== undefined) {
          if (cur.type === 'text') nextProps.text = act.value;
          else if (cur.type === 'box') nextProps.body = act.value;
          else if (cur.type === 'code_block') nextProps.output = act.value;
        }
        activeMap.set(tgt, { ...cur, props: nextProps });
      } else if (act.type === 'connect' && fId && tId) {
        const connId = `arrow_${fId}_${tId}`;
        if (!activeMap.has(connId)) {
          activeMap.set(connId, {
            id: connId,
            type: 'arrow',
            zone: 'center',
            props: {
              fromId: fId,
              toId: tId,
              label: act.label || '',
              style: 'solid',
            },
          });
          appearingIds.add(connId);
        }
      }
    }

    const nonArrows = [...activeMap.values()].filter((e) => e.type !== 'arrow');
    if (nonArrows.length > 5) {
      const keepIds = new Set(nonArrows.slice(-5).map((e) => e.id));
      for (const item of nonArrows) {
        if (!keepIds.has(item.id)) activeMap.delete(item.id);
      }
    }

    frames.push({
      sceneIndex: idx,
      scene,
      actions: scene.actions || [],
      elements: [...activeMap.values()].map((e) => ({
        ...e,
        props: { ...e.props },
        highlighted: highlightedIds.has(e.id),
        appearing: appearingIds.has(e.id),
        changed: changedIds.has(e.id),
      })),
    });
  }

  return frames;
}

function estimateLines(text, maxCharsPerLine) {
  if (!text) return 0;
  const paragraphs = String(text).split('\n');
  let count = 0;
  for (const p of paragraphs) {
    count += Math.max(1, Math.ceil(p.length / Math.max(12, maxCharsPerLine)));
  }
  return count;
}

function estimateElementHeight(el, boxWidth, compact = false) {
  const p = el.props || {};
  const charsPerLine = Math.max(18, Math.floor((boxWidth - 28) / (compact ? 7.6 : 8.4)));

  switch (el.type) {
    case 'text': {
      const mainLines = estimateLines(p.text, charsPerLine);
      const subLines = p.subtext ? estimateLines(p.subtext, charsPerLine + 6) : 0;
      return Math.max(compact ? 42 : 48, Math.min(92, 22 + mainLines * 19 + subLines * 15));
    }
    case 'box': {
      const titleLines = p.title ? estimateLines(p.title, charsPerLine - 6) : 0;
      const bodyLines = p.body ? estimateLines(p.body, charsPerLine) : 0;
      const subLines = p.subtext || p.pronunciation ? 1.2 : 0;
      const tokensExtra = Array.isArray(p.tokens) && p.tokens.length ? 54 : 0;
      const fracExtra = p.fraction ? 48 : 0;
      return Math.max(
        compact ? 82 : 94,
        Math.min(compact ? 210 : 235, 34 + titleLines * 20 + bodyLines * 18 + subLines * 16 + tokensExtra + fracExtra)
      );
    }
    case 'code_block': {
      const lineCount = Math.min(8, Math.max(2, (p.lines || []).length));
      const outLines = p.output ? Math.min(2, estimateLines(p.output, charsPerLine)) : 0;
      return Math.max(110, Math.min(265, 38 + lineCount * 18 + (outLines ? 28 + outLines * 15 : 0)));
    }
    case 'array':
      return (compact ? 115 : 132) + (Array.isArray(p.pointers) && p.pointers.length ? 18 : 0);
    case 'table': {
      const rows = Math.min(5, Math.max(1, (p.rows || []).length));
      return Math.max(110, Math.min(240, 58 + rows * 28));
    }
    case 'tree_graph': {
      const nCount = Math.max(1, (p.nodes || []).length);
      return compact ? (nCount > 4 ? 225 : 195) : (nCount > 5 ? 255 : 220);
    }
    case 'variable_panel': {
      const vars = Math.min(5, Math.max(1, (p.variables || []).length));
      return Math.max(106, Math.min(260, 56 + vars * 40));
    }
    default:
      return 110;
  }
}

function resolveOverlaps(rects, gap = 12) {
  const sorted = [...rects].sort((a, b) => a.y - b.y || a.x - b.x);
  for (let i = 0; i < sorted.length; i += 1) {
    for (let j = i + 1; j < sorted.length; j += 1) {
      const a = sorted[i];
      const b = sorted[j];
      const overlapX = a.x < b.x + b.w + gap && b.x < a.x + a.w + gap;
      const overlapY = a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
      if (overlapX && overlapY) {
        b.y = a.y + a.h + gap;
      }
    }
  }
  return sorted;
}

/**
 * Compute non-overlapping SVG bounding boxes for desktop (960x430+) or compact mobile (420x360+).
 */
export function computeStageLayout(elements = [], { compact = false } = {}) {
  const stageW = compact ? COMPACT_STAGE_WIDTH : STAGE_WIDTH;
  const baseH = compact ? COMPACT_BASE_HEIGHT : BASE_STAGE_HEIGHT;
  const arrows = elements.filter((e) => e.type === 'arrow');
  const nodes = elements.filter((e) => e.type !== 'arrow');

  const topNodes = nodes.filter((e) => e.zone === 'top' || (e.type === 'text' && e.zone !== 'bottom'));
  const bottomNodes = nodes.filter((e) => e.zone === 'bottom' && !topNodes.includes(e));
  const bodyNodes = nodes.filter((e) => !topNodes.includes(e) && !bottomNodes.includes(e));

  const placed = [];
  const padX = compact ? 12 : 24;
  const vGap = compact ? 34 : 38;
  const hGap = !compact && arrows.length > 0 ? 78 : compact ? 10 : 18;
  let cursorY = compact ? 10 : 14;

  for (const el of topNodes) {
    const w = stageW - padX * 2;
    const h = estimateElementHeight(el, w, compact);
    placed.push({ element: el, x: padX, y: cursorY, w, h });
    cursorY += h + (arrows.length > 0 ? vGap : compact ? 12 : 16);
  }

  const bodyStartY = cursorY;

  if (compact) {
    let y = bodyStartY;
    const fullW = stageW - padX * 2;
    for (const el of [...bodyNodes, ...bottomNodes]) {
      const h = estimateElementHeight(el, fullW, true);
      placed.push({ element: el, x: padX, y, w: fullW, h });
      y += h + vGap;
    }
  } else {
    const leftNodes = bodyNodes.filter((e) => e.zone === 'left');
    const rightNodes = bodyNodes.filter((e) => e.zone === 'right');
    const centerNodes = bodyNodes.filter((e) => e.zone !== 'left' && e.zone !== 'right');

    if (leftNodes.length > 0 && rightNodes.length > 0) {
      const leftW = arrows.length > 0 ? 500 : 548;
      const rightW = stageW - padX * 2 - leftW - hGap;
      const rightX = padX + leftW + hGap;

      let leftY = bodyStartY;
      for (const el of leftNodes) {
        const h = estimateElementHeight(el, leftW, false);
        placed.push({ element: el, x: padX, y: leftY, w: leftW, h });
        leftY += h + vGap;
      }

      let rightY = bodyStartY;
      for (const el of rightNodes) {
        const h = estimateElementHeight(el, rightW, false);
        placed.push({ element: el, x: rightX, y: rightY, w: rightW, h });
        rightY += h + vGap;
      }

      const centerY = Math.max(leftY, rightY);
      if (centerNodes.length > 0) {
        const colCount = Math.min(2, centerNodes.length);
        const colW = (stageW - padX * 2 - hGap * (colCount - 1)) / colCount;
        centerNodes.forEach((el, idx) => {
          const col = idx % colCount;
          const row = Math.floor(idx / colCount);
          const h = estimateElementHeight(el, colW, false);
          placed.push({
            element: el,
            x: padX + col * (colW + hGap),
            y: centerY + row * (h + vGap),
            w: colW,
            h,
          });
        });
      }
    } else {
      const allBody = [...leftNodes, ...centerNodes, ...rightNodes];
      if (allBody.length === 1) {
        const el = allBody[0];
        const w = ['code_block', 'array', 'table', 'tree_graph'].includes(el.type) ? 800 : 660;
        const h = estimateElementHeight(el, w, false);
        placed.push({ element: el, x: (stageW - w) / 2, y: bodyStartY, w, h });
      } else if (allBody.length === 2) {
        const w = (stageW - padX * 2 - hGap) / 2;
        const sharedH = Math.max(...allBody.map((e) => estimateElementHeight(e, w, false)));
        placed.push({ element: allBody[0], x: padX, y: bodyStartY, w, h: sharedH });
        placed.push({ element: allBody[1], x: padX + w + hGap, y: bodyStartY, w, h: sharedH });
      } else if (allBody.length === 3) {
        const g3 = arrows.length > 0 ? 52 : 14;
        const w = (stageW - padX * 2 - g3 * 2) / 3;
        const sharedH = Math.max(...allBody.map((e) => estimateElementHeight(e, w, false)));
        allBody.forEach((el, i) => {
          placed.push({ element: el, x: padX + i * (w + g3), y: bodyStartY, w, h: sharedH });
        });
      } else if (allBody.length >= 4) {
        const colW = (stageW - padX * 2 - hGap) / 2;
        let rowY = bodyStartY;
        for (let i = 0; i < allBody.length; i += 2) {
          const pair = allBody.slice(i, i + 2);
          const rowH = Math.max(...pair.map((e) => estimateElementHeight(e, colW, false)));
          pair.forEach((el, cIdx) => {
            placed.push({
              element: el,
              x: padX + cIdx * (colW + hGap),
              y: rowY,
              w: pair.length === 1 ? stageW - padX * 2 : colW,
              h: rowH,
            });
          });
          rowY += rowH + vGap;
        }
      }
    }

    const maxBodyBottom = placed.reduce((m, r) => Math.max(m, r.y + r.h), bodyStartY);
    const bottomY = maxBodyBottom + (placed.length > topNodes.length ? vGap : 0);
    if (bottomNodes.length > 0) {
      const colCount = Math.min(2, bottomNodes.length);
      const colW = (stageW - padX * 2 - hGap * (colCount - 1)) / colCount;
      const rowH = Math.max(...bottomNodes.map((e) => estimateElementHeight(e, colW, false)));
      bottomNodes.forEach((el, idx) => {
        placed.push({
          element: el,
          x: padX + (idx % colCount) * (colW + hGap),
          y: bottomY + Math.floor(idx / colCount) * (rowH + vGap),
          w: bottomNodes.length === 1 ? stageW - padX * 2 : colW,
          h: rowH,
        });
      });
    }
  }

  resolveOverlaps(placed, arrows.length > 0 ? vGap : (compact ? 12 : 16));

  const boxById = new Map(placed.map((p) => [p.element.id, p]));
  const routedArrows = [];

  const segmentIntersectsRect = (x1, y1, x2, y2, r) => {
    const pad = 3;
    const rx1 = r.x - pad;
    const ry1 = r.y - pad;
    const rx2 = r.x + r.w + pad;
    const ry2 = r.y + r.h + pad;
    // Sample points along the segment (excludes 0 and 1 endpoints cleanly touching source/target edge)
    for (let t = 0.08; t <= 0.92; t += 0.06) {
      const px = x1 + (x2 - x1) * t;
      const py = y1 + (y2 - y1) * t;
      if (px >= rx1 && px <= rx2 && py >= ry1 && py <= ry2) return true;
    }
    return false;
  };

  for (const arr of arrows) {
    const fromRect = boxById.get(arr.props?.fromId);
    const toRect = boxById.get(arr.props?.toId);
    if (!fromRect || !toRect || fromRect === toRect) continue;

    // Prefer clean vertical/horizontal orthogonal connectors whenever X or Y spans overlap
    const overlapLeft = Math.max(fromRect.x, toRect.x);
    const overlapRight = Math.min(fromRect.x + fromRect.w, toRect.x + toRect.w);
    const overlapTop = Math.max(fromRect.y, toRect.y);
    const overlapBottom = Math.min(fromRect.y + fromRect.h, toRect.y + toRect.h);

    let x1, y1, x2, y2;
    if (overlapRight - overlapLeft >= 24 && (fromRect.y + fromRect.h <= toRect.y || toRect.y + toRect.h <= fromRect.y)) {
      const xMid = (overlapLeft + overlapRight) / 2;
      x1 = xMid;
      x2 = xMid;
      if (fromRect.y < toRect.y) {
        y1 = fromRect.y + fromRect.h + 5;
        y2 = toRect.y - 3;
      } else {
        y1 = fromRect.y - 3;
        y2 = toRect.y + toRect.h + 5;
      }
    } else if (overlapBottom - overlapTop >= 24 && (fromRect.x + fromRect.w <= toRect.x || toRect.x + toRect.w <= fromRect.x)) {
      const yMid = (overlapTop + overlapBottom) / 2;
      y1 = yMid;
      y2 = yMid;
      if (fromRect.x < toRect.x) {
        x1 = fromRect.x + fromRect.w + 4;
        x2 = toRect.x - 3;
      } else {
        x1 = fromRect.x - 3;
        x2 = toRect.x + toRect.w + 4;
      }
    } else {
      const fx = fromRect.x + fromRect.w / 2;
      const fy = fromRect.y + fromRect.h / 2;
      const tx = toRect.x + toRect.w / 2;
      const ty = toRect.y + toRect.h / 2;
      const dx = tx - fx;
      const dy = ty - fy;
      if (Math.abs(dy) >= Math.abs(dx)) {
        x1 = fx;
        x2 = tx;
        if (dy >= 0) {
          y1 = fromRect.y + fromRect.h + 5;
          y2 = toRect.y - 3;
        } else {
          y1 = fromRect.y - 3;
          y2 = toRect.y + toRect.h + 5;
        }
      } else {
        y1 = fy;
        y2 = ty;
        if (dx >= 0) {
          x1 = fromRect.x + fromRect.w + 4;
          x2 = toRect.x - 3;
        } else {
          x1 = fromRect.x - 3;
          x2 = toRect.x + toRect.w + 4;
        }
      }
    }

    const label = String(arr.props?.label || '').slice(0, 14);
    const pillW = label ? Math.min(90, Math.max(40, label.length * 6.8 + 16)) : 0;
    const pillH = label ? 20 : 0;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;

    // Simplify away arrows whose line or label pill crosses any box interior or overlaps box edges
    const crossesAnyBox = placed.some((b) => segmentIntersectsRect(x1, y1, x2, y2, b));
    const pillRect = { x: mx - pillW / 2, y: my - pillH / 2, w: pillW, h: pillH };
    const pillOverlapsBox =
      Boolean(label) &&
      placed.some(
        (b) =>
          pillRect.x < b.x + b.w + 2 &&
          b.x - 2 < pillRect.x + pillRect.w &&
          pillRect.y < b.y + b.h + 2 &&
          b.y - 2 < pillRect.y + pillRect.h
      );

    if (crossesAnyBox) {
      continue;
    }

    const dist = Math.hypot(x2 - x1, y2 - y1);
    const safeLabel = !pillOverlapsBox && dist >= 22 ? label : '';

    routedArrows.push({
      element: arr,
      x1,
      y1,
      x2,
      y2,
      label: safeLabel,
      pillW: safeLabel ? pillW : 0,
      style: arr.props?.style || 'solid',
    });
  }

  const maxY = placed.reduce((m, r) => Math.max(m, r.y + r.h), 0);
  const stageHeight = Math.max(baseH, Math.ceil(maxY + 18));

  return {
    width: stageW,
    height: stageHeight,
    boxes: placed,
    arrows: routedArrows,
  };
}
