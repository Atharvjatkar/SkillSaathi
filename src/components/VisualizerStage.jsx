import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { computeStageLayout } from '../utils/visualizerLayout.js';
import { VisualIllustration } from './VisualizerIcons.jsx';

function getToneClasses(tone, highlighted) {
  if (highlighted) return 'bg-yellow text-ink';
  switch (tone) {
    case 'primary':
      return 'bg-sky text-ink';
    case 'accent':
      return 'bg-pink/25 text-ink';
    case 'success':
      return 'bg-green/30 text-ink';
    case 'warning':
      return 'bg-yellow/45 text-ink';
    default:
      return 'bg-surface text-ink';
  }
}

function TreeNodeIcon({ node }) {
  const txt = `${node.icon || ''} ${node.label || ''} ${node.sublabel || ''}`.toLowerCase();
  if (txt.includes('sun') || txt.includes('heat') || txt.includes('evapor')) {
    return (
      <g transform="translate(-14, -14) scale(0.42)">
        <circle cx="24" cy="24" r="10" fill="#FFD23F" stroke="#17123A" strokeWidth="4" />
      </g>
    );
  }
  return null;
}

function renderTreeGraphSvgContent(el, box, animate = true) {
  const { layout = 'tree', nodes = [], edges = [], title } = el.props || {};
  const padX = 14;
  const headerH = title ? 28 : 10;
  const innerW = box.w - padX * 2;
  const innerH = box.h - headerH - 12;

  const positions = new Map();
  if (layout === 'cycle' && nodes.length > 0) {
    const cx = box.x + box.w / 2;
    const cy = box.y + headerH + innerH / 2;
    const rx = Math.max(54, innerW * 0.34);
    const ry = Math.max(42, innerH * 0.34);
    nodes.forEach((n, idx) => {
      const angle = (idx / nodes.length) * Math.PI * 2 - Math.PI / 2;
      positions.set(n.id, {
        x: cx + rx * Math.cos(angle),
        y: cy + ry * Math.sin(angle),
      });
    });
  } else {
    const inDeg = new Map(nodes.map((n) => [n.id, 0]));
    edges.forEach((e) => {
      if (inDeg.has(e.to)) inDeg.set(e.to, inDeg.get(e.to) + 1);
    });
    const roots = nodes.filter((n) => (inDeg.get(n.id) || 0) === 0);
    const queue = (roots.length ? roots : nodes.slice(0, 1)).map((n) => ({ id: n.id, depth: 0 }));
    const depths = new Map();
    while (queue.length > 0) {
      const cur = queue.shift();
      if (depths.has(cur.id)) continue;
      depths.set(cur.id, cur.depth);
      edges
        .filter((e) => e.from === cur.id)
        .forEach((e) => {
          if (!depths.has(e.to)) queue.push({ id: e.to, depth: cur.depth + 1 });
        });
    }
    nodes.forEach((n, i) => {
      if (!depths.has(n.id)) depths.set(n.id, Math.floor(i / 3));
    });

    const levels = new Map();
    for (const n of nodes) {
      const d = depths.get(n.id) || 0;
      if (!levels.has(d)) levels.set(d, []);
      levels.get(d).push(n);
    }
    const maxDepth = Math.max(0, ...levels.keys());
    const rowStep = innerH / Math.max(1, maxDepth + 1);

    for (const [d, rowNodes] of levels.entries()) {
      const colStep = innerW / Math.max(1, rowNodes.length);
      rowNodes.forEach((n, idx) => {
        positions.set(n.id, {
          x: box.x + padX + colStep * (idx + 0.5),
          y: box.y + headerH + rowStep * (d + 0.5),
        });
      });
    }
  }

  return (
    <g>
      <rect x={box.x} y={box.y + 4} width={box.w} height={box.h} rx="18" fill="#17123A" />
      <rect
        x={box.x}
        y={box.y}
        width={box.w}
        height={box.h}
        rx="18"
        fill="#FFFFFF"
        stroke="#17123A"
        strokeWidth="3"
      />
      {title && (
        <text x={box.x + 14} y={box.y + 22} fill="#17123A" fontSize="12" fontWeight="800">
          {title}
        </text>
      )}
      {edges.map((e, idx) => {
        const a = positions.get(e.from);
        const b = positions.get(e.to);
        if (!a || !b) return null;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        return (
          <g key={`edge-${idx}`}>
            <motion.path
              d={`M ${a.x} ${a.y} L ${b.x} ${b.y}`}
              fill="none"
              stroke="#17123A"
              strokeWidth="2.5"
              markerEnd="url(#viz-arrow-head)"
              initial={animate ? { pathLength: 0, opacity: 0 } : false}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{ duration: 0.45, delay: Math.min(0.4, idx * 0.08) }}
            />
            {e.label && (
              <g>
                <rect
                  x={mx - 26}
                  y={my - 9}
                  width="52"
                  height="16"
                  rx="6"
                  fill="#BDEBFF"
                  stroke="#17123A"
                  strokeWidth="1.5"
                />
                <text x={mx} y={my + 3} textAnchor="middle" fill="#17123A" fontSize="9.5" fontWeight="800">
                  {e.label.slice(0, 10)}
                </text>
              </g>
            )}
          </g>
        );
      })}
      {nodes.map((n, nIdx) => {
        const pos = positions.get(n.id);
        if (!pos) return null;
        const pillW = Math.min(136, Math.max(76, (n.label?.length || 4) * 7.8 + 20));
        const pillH = n.sublabel ? 40 : 30;
        return (
          <motion.g
            key={n.id}
            initial={animate ? { scale: 0.85, opacity: 0 } : false}
            animate={{ scale: n.highlight ? 1.05 : 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 240, damping: 20, delay: nIdx * 0.05 }}
            style={{ originX: `${pos.x}px`, originY: `${pos.y}px` }}
          >
            <rect
              x={pos.x - pillW / 2}
              y={pos.y - pillH / 2 + 3}
              width={pillW}
              height={pillH}
              rx="12"
              fill="#17123A"
            />
            <rect
              x={pos.x - pillW / 2}
              y={pos.y - pillH / 2}
              width={pillW}
              height={pillH}
              rx="12"
              fill={n.highlight || el.highlighted ? '#FFD23F' : '#BDEBFF'}
              stroke="#17123A"
              strokeWidth="2.5"
            />
            <g transform={`translate(${pos.x - pillW / 2 + 8}, ${pos.y})`}>
              <TreeNodeIcon node={n} />
            </g>
            <text
              x={pos.x}
              y={pos.y + (n.sublabel ? -3 : 4)}
              textAnchor="middle"
              fill="#17123A"
              fontSize="11.5"
              fontWeight="800"
            >
              {String(n.label || n.id).slice(0, 18)}
            </text>
            {n.sublabel && (
              <text x={pos.x} y={pos.y + 12} textAnchor="middle" fill="#4C4773" fontSize="9.5" fontWeight="700">
                {String(n.sublabel).slice(0, 20)}
              </text>
            )}
          </motion.g>
        );
      })}
    </g>
  );
}

function ElementHtmlCard({ box, isFocused, isDimmed, compact, isPlaying }) {
  const { element: el } = box;
  const p = el.props || {};
  const highlightRing = isFocused || el.highlighted ? 'ring-4 ring-yellow' : '';
  const dimClass = isDimmed ? 'opacity-80' : 'opacity-100';

  if (el.type === 'text') {
    const isHeading = p.variant === 'heading';
    const bg =
      p.variant === 'badge'
        ? 'bg-pink/25 text-ink'
        : p.variant === 'note'
          ? 'bg-yellow/35 text-ink'
          : 'bg-sky/60 text-ink';
    return (
      <div
        className={`w-full h-full rounded-2xl border-3 border-ink ${bg} px-3.5 py-2 shadow-[0_4px_0_#17123A] flex flex-col justify-center ${highlightRing}`}
      >
        <div className={`${isHeading ? (compact ? 'text-sm font-extrabold' : 'text-base font-extrabold') : 'text-xs font-extrabold'} leading-snug`}>
          {p.text}
        </div>
        {p.subtext && <div className="text-[11px] font-semibold text-muted mt-0.5 truncate">{p.subtext}</div>}
      </div>
    );
  }

  if (el.type === 'box') {
    const toneClass = getToneClasses(p.tone, isFocused || el.highlighted);
    const frac = p.fraction;
    return (
      <div
        className={`w-full h-full rounded-2xl border-3 border-ink ${toneClass} p-3 shadow-[0_5px_0_#17123A] flex flex-col justify-between gap-1.5 transition-opacity duration-300 ${dimClass} ${highlightRing}`}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <VisualIllustration
            icon={p.icon}
            title={p.title}
            body={p.body}
            size={compact ? 32 : 40}
            animate={isPlaying}
          />
          <div className="space-y-0.5 min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1.5 flex-wrap">
              {p.title && (
                <div className={`${compact ? 'text-xs' : 'text-sm'} font-extrabold text-ink leading-snug`}>
                  {p.title}
                </div>
              )}
              {p.speaker && (
                <span className="px-2 py-0.5 rounded-full bg-ink text-yellow text-[10px] font-extrabold shrink-0">
                  {p.speaker}
                </span>
              )}
            </div>
            {p.body && <div className="text-xs font-semibold text-ink leading-snug">{p.body}</div>}
            {p.pronunciation && (
              <div className="text-[11px] font-bold text-violet">Say: {p.pronunciation}</div>
            )}
            {p.subtext && <div className="text-[10px] font-semibold text-muted">{p.subtext}</div>}
          </div>
        </div>

        {Array.isArray(p.tokens) && p.tokens.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {p.tokens.map((tok, i) => (
              <div key={i} className="rounded-xl border-2 border-ink bg-surface px-2 py-0.5 text-center">
                <div className="text-[11px] font-extrabold text-ink">{tok.word}</div>
                {tok.gloss && <div className="text-[9.5px] font-bold text-violet">{tok.gloss}</div>}
              </div>
            ))}
          </div>
        )}

        {frac && frac.denominator > 0 && (
          <div className="space-y-1 pt-0.5">
            <div className="flex items-center justify-between text-[11px] font-extrabold text-ink">
              <span>{frac.label || `${frac.numerator}/${frac.denominator}`}</span>
              <span>
                {frac.numerator} of {frac.denominator}
              </span>
            </div>
            <div
              className="grid gap-1 h-5"
              style={{ gridTemplateColumns: `repeat(${Math.min(12, frac.denominator)}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: Math.min(12, frac.denominator) }).map((_, i) => (
                <div
                  key={i}
                  className={`rounded-md border-2 border-ink ${
                    i < frac.numerator ? 'bg-green' : 'bg-surface'
                  }`}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (el.type === 'code_block') {
    const hlSet = new Set(p.highlightLines || []);
    const out = p.computedStdout || p.output;
    return (
      <div
        className={`w-full h-full rounded-2xl border-3 border-ink bg-ink text-white p-3 shadow-[0_5px_0_#17123A] flex flex-col justify-between gap-1.5 overflow-hidden transition-opacity duration-300 ${dimClass} ${highlightRing}`}
      >
        <div className="space-y-0.5 overflow-auto font-mono text-[11px] sm:text-xs leading-snug">
          {(p.lines || []).map((line, idx) => {
            const lineNum = idx + 1;
            const active = hlSet.has(lineNum);
            return (
              <div
                key={idx}
                className={`flex gap-2 px-1.5 py-0.5 rounded-md ${
                  active ? 'bg-yellow text-ink font-extrabold' : 'text-yellow/95'
                }`}
              >
                <span className={`select-none w-3.5 text-right ${active ? 'text-ink' : 'text-white/45'}`}>
                  {lineNum}
                </span>
                <span className="whitespace-pre">{line || ' '}</span>
              </div>
            );
          })}
        </div>
        {out && (
          <div className="rounded-xl bg-white/10 border border-white/25 px-2.5 py-1 font-mono text-[10.5px] text-green font-bold whitespace-pre-wrap truncate">
            Output: {out}
          </div>
        )}
      </div>
    );
  }

  if (el.type === 'variable_panel') {
    return (
      <div
        className={`w-full h-full rounded-2xl border-3 border-ink bg-surface p-3 shadow-[0_5px_0_#17123A] flex flex-col gap-1.5 transition-opacity duration-300 ${dimClass} ${highlightRing}`}
      >
        <div className="flex items-center gap-1.5">
          <VisualIllustration icon="variable" size={24} animate={false} />
          <div className="text-xs font-extrabold uppercase tracking-wider text-violet">
            {p.title || 'Variables'}
          </div>
        </div>
        <div className="space-y-1 overflow-auto">
          {(p.variables || []).map((v) => (
            <motion.div
              key={v.name}
              layout
              className={`flex items-center justify-between gap-2 rounded-xl border-2 border-ink px-2 py-1 text-xs font-mono transition-colors duration-200 ${
                v.changed ? 'bg-yellow font-extrabold' : 'bg-[#F6F7FC] font-bold'
              }`}
            >
              <span className="text-ink truncate">{v.name}</span>
              <motion.span
                key={`${v.name}:${v.value}`}
                initial={v.changed ? { scale: 1.25 } : false}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 360, damping: 18 }}
                className="px-2 py-0.5 rounded-md bg-ink text-yellow shrink-0"
              >
                {v.value}
              </motion.span>
            </motion.div>
          ))}
        </div>
      </div>
    );
  }

  if (el.type === 'array') {
    const items = p.items || [];
    const ptrByIdx = new Map();
    (p.pointers || []).forEach((ptr) => {
      const arr = ptrByIdx.get(ptr.index) || [];
      arr.push(ptr.name);
      ptrByIdx.set(ptr.index, arr);
    });
    return (
      <div
        className={`w-full h-full rounded-2xl border-3 border-ink bg-surface p-3 shadow-[0_5px_0_#17123A] flex flex-col justify-center gap-1.5 transition-opacity duration-300 ${dimClass} ${highlightRing}`}
      >
        {p.title && <div className="text-xs font-extrabold text-ink">{p.title}</div>}
        <div className="flex flex-wrap items-end justify-center gap-1.5">
          {items.map((it, idx) => {
            const ptrs = ptrByIdx.get(idx);
            return (
              <div key={idx} className="flex flex-col items-center gap-0.5 min-w-[38px]">
                {ptrs ? (
                  <span className="px-1.5 py-0.5 rounded-full bg-pink text-white text-[9.5px] font-extrabold border border-ink">
                    {ptrs.join(',')}
                  </span>
                ) : (
                  <span className="h-3.5" />
                )}
                <div
                  className={`px-2.5 py-1.5 rounded-xl border-3 border-ink font-mono text-xs sm:text-sm font-extrabold shadow-[0_3px_0_#17123A] ${
                    it.highlight ? 'bg-yellow text-ink' : 'bg-sky/50 text-ink'
                  }`}
                >
                  {it.value}
                </div>
                <span className="text-[9.5px] font-mono font-bold text-muted">{it.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (el.type === 'table') {
    return (
      <div
        className={`w-full h-full rounded-2xl border-3 border-ink bg-surface p-2.5 shadow-[0_5px_0_#17123A] overflow-auto transition-opacity duration-300 ${dimClass} ${highlightRing}`}
      >
        {p.title && <div className="text-xs font-extrabold text-ink mb-1.5">{p.title}</div>}
        <table className="w-full text-[11px] border-collapse">
          {p.headers?.length > 0 && (
            <thead>
              <tr className="bg-sky/60">
                {p.headers.map((h, i) => (
                  <th
                    key={i}
                    className={`border-2 border-ink px-2 py-1 text-left font-extrabold text-ink ${
                      p.highlightCol === i ? 'bg-yellow' : ''
                    }`}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {(p.rows || []).map((row, rIdx) => (
              <tr key={rIdx} className={p.highlightRow === rIdx ? 'bg-yellow/55 font-extrabold' : 'bg-surface'}>
                {row.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    className={`border-2 border-ink px-2 py-1 font-semibold text-ink ${
                      p.highlightCol === cIdx ? 'bg-yellow/40' : ''
                    }`}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return null;
}

export default function VisualizerStage({
  frame,
  sceneCount,
  currentIndex,
  sceneProgress = 1,
  isPlaying = false,
  compact = false,
}) {
  const rawLayout = useMemo(
    () => computeStageLayout(frame?.elements || [], { compact }),
    [frame, compact]
  );

  // Track exiting elements so old elements finish leaving (160ms) before newly overlapping elements appear
  const [exitingHold, setExitingHold] = useState(false);
  const prevBoxesRef = useRef([]);
  const holdTimerRef = useRef(null);

  useEffect(() => {
    clearTimeout(holdTimerRef.current);
    const nextIds = new Set(rawLayout.boxes.map((b) => b.element.id));
    const leavingBoxes = prevBoxesRef.current.filter((b) => !nextIds.has(b.element.id));

    const prevIdSet = new Set(prevBoxesRef.current.map((b) => b.element.id));
    const enteringBoxes = rawLayout.boxes.filter((b) => !prevIdSet.has(b.element.id));

    const anySpaceOverlap = leavingBoxes.some((lb) =>
      enteringBoxes.some(
        (eb) =>
          lb.x < eb.x + eb.w &&
          eb.x < lb.x + lb.w &&
          lb.y < eb.y + eb.h &&
          eb.y < lb.y + lb.h
      )
    );

    prevBoxesRef.current = rawLayout.boxes;

    if (anySpaceOverlap) {
      setExitingHold(true);
      holdTimerRef.current = setTimeout(() => {
        setExitingHold(false);
      }, 170);
    } else {
      setExitingHold(false);
    }
    return () => clearTimeout(holdTimerRef.current);
  }, [rawLayout]);

  const persistentPrevIds = useMemo(
    () => new Set(rawLayout.boxes.filter((b) => !b.element.appearing).map((b) => b.element.id)),
    [rawLayout]
  );

  const visibleBoxes = useMemo(() => {
    if (!exitingHold) return rawLayout.boxes;
    return rawLayout.boxes.filter((b) => persistentPrevIds.has(b.element.id));
  }, [rawLayout.boxes, exitingHold, persistentPrevIds]);

  const layout = useMemo(
    () => ({ ...rawLayout, boxes: visibleBoxes, arrows: exitingHold ? [] : rawLayout.arrows }),
    [rawLayout, visibleBoxes, exitingHold]
  );

  // Sync action beats (appear -> connect -> highlight) to narration progress
  const activeBeat = useMemo(() => {
    const actions = frame?.actions || [];
    if (actions.length === 0) {
      return { unlockedCount: 99, focusId: null };
    }
    const unlockedCount = isPlaying
      ? Math.max(1, Math.min(actions.length, Math.ceil(sceneProgress * actions.length)))
      : actions.length;
    const activeActions = actions.slice(0, unlockedCount);
    const reversed = [...activeActions].reverse();
    const lastFocus = reversed.find(
      (a) => a.type === 'highlight' || a.type === 'change_value' || a.type === 'appear'
    );
    return {
      unlockedCount,
      focusId: lastFocus?.targetId || null,
    };
  }, [frame, sceneProgress, isPlaying]);

  if (!frame) return null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex-1 min-h-0 w-full rounded-2xl border-3 border-ink bg-[#F6F7FC] p-2 sm:p-3 flex flex-col overflow-hidden">
        {/* Compact Status Pill Row */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 px-1 pb-1.5 text-[11px] font-extrabold shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            <span className="px-2 py-0.5 rounded-full bg-ink text-yellow">
              {frame.scene?.sectionTitle} • {currentIndex + 1}/{sceneCount}
            </span>
            <span className="text-ink truncate">{frame.scene?.title}</span>
          </div>

          {frame.scene?.traceStatus === 'computed' ? (
            <span className="px-2 py-0.5 rounded-full bg-green/35 border-2 border-ink text-ink shrink-0">
              Code trace verified
            </span>
          ) : frame.scene?.illustrative ? (
            <span className="px-2 py-0.5 rounded-full bg-yellow/45 border-2 border-ink text-ink shrink-0">
              Illustrative example
            </span>
          ) : null}
        </div>

        {/* SVG Stage scaled to fit available flex height without scrolling */}
        <div className="flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
          <svg
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            preserveAspectRatio="xMidYMid meet"
            className="w-full h-full max-w-full max-h-full block select-none"
            role="img"
            aria-label={frame.scene?.title || 'Animated visual explainer stage'}
          >
            <defs>
              <marker
                id="viz-arrow-head"
                markerWidth="9"
                markerHeight="9"
                refX="7"
                refY="4.5"
                orient="auto"
              >
                <path d="M0,0 L9,4.5 L0,9 Z" fill="#17123A" />
              </marker>
            </defs>

            {/* Stage stays unclipped inside viewport bounds; active focus animates cleanly on each card */}
            <g>
              {/* Arrows draw in cleanly with Motion pathLength */}
              <AnimatePresence>
                {layout.arrows.map((arr, aIdx) => {
                  const mx = (arr.x1 + arr.x2) / 2;
                  const my = (arr.y1 + arr.y2) / 2;
                  return (
                    <motion.g
                      key={arr.element.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0, transition: { duration: 0.12 } }}
                      transition={{ duration: 0.22, delay: Math.min(0.25, aIdx * 0.08) }}
                    >
                      <motion.path
                        d={`M ${arr.x1} ${arr.y1} L ${arr.x2} ${arr.y2}`}
                        fill="none"
                        stroke="#17123A"
                        strokeWidth="3"
                        strokeDasharray={arr.style === 'dashed' ? '6 5' : undefined}
                        markerEnd="url(#viz-arrow-head)"
                        initial={{ pathLength: 0 }}
                        animate={{ pathLength: 1 }}
                        transition={{ duration: 0.45, ease: 'easeOut' }}
                      />
                      {arr.label && arr.pillW > 0 && (
                        <g>
                          <rect
                            x={mx - arr.pillW / 2}
                            y={my - 10}
                            width={arr.pillW}
                            height="20"
                            rx="8"
                            fill="#FFD23F"
                            stroke="#17123A"
                            strokeWidth="2"
                          />
                          <text
                            x={mx}
                            y={my + 4}
                            textAnchor="middle"
                            fill="#17123A"
                            fontSize="10"
                            fontWeight="800"
                          >
                            {arr.label}
                          </text>
                        </g>
                      )}
                    </motion.g>
                  );
                })}
              </AnimatePresence>

              {/* Persistent stage objects keep their IDs and smoothly move / transform */}
              <AnimatePresence>
                {layout.boxes.map((box) => {
                  const isFocused = activeBeat.focusId === box.element.id;
                  const isDimmed =
                    Boolean(activeBeat.focusId) &&
                    activeBeat.focusId !== box.element.id &&
                    box.element.type !== 'text' &&
                    layout.boxes.some((b) => b.element.id === activeBeat.focusId && b.element.type !== 'text');

                  if (box.element.type === 'tree_graph') {
                    return (
                      <motion.g
                        key={box.element.id}
                        data-viz-box={box.element.id}
                        data-viz-rect={`${Math.round(box.x)},${Math.round(box.y)},${Math.round(box.w)},${Math.round(box.h)}`}
                        initial={{ opacity: 0, scale: 0.94 }}
                        animate={{ opacity: isDimmed ? 0.82 : 1, scale: isFocused ? 1.012 : 1 }}
                        exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.14 } }}
                        transition={{ type: 'spring', stiffness: 210, damping: 24 }}
                      >
                        {renderTreeGraphSvgContent(box.element, box, isPlaying)}
                      </motion.g>
                    );
                  }

                  return (
                    <motion.foreignObject
                      key={box.element.id}
                      data-viz-box={box.element.id}
                      data-viz-rect={`${Math.round(box.x)},${Math.round(box.y)},${Math.round(box.w)},${Math.round(box.h)}`}
                      initial={{ opacity: 0, x: box.x, y: box.y + 8, width: box.w, height: box.h }}
                      animate={{
                        opacity: 1,
                        x: box.x,
                        y: box.y,
                        width: box.w,
                        height: box.h,
                      }}
                      exit={{ opacity: 0, transition: { duration: 0.14 } }}
                      transition={{ type: 'spring', stiffness: 220, damping: 25 }}
                      className="overflow-visible"
                    >
                      <motion.div
                        xmlns="http://www.w3.org/1999/xhtml"
                        className="w-full h-full"
                        animate={{ scale: isFocused ? 1.016 : 1 }}
                        transition={{ type: 'spring', stiffness: 240, damping: 22 }}
                      >
                        <ElementHtmlCard
                          box={box}
                          isFocused={isFocused}
                          isDimmed={isDimmed}
                          compact={compact}
                          isPlaying={isPlaying}
                        />
                      </motion.div>
                    </motion.foreignObject>
                  );
                })}
              </AnimatePresence>
            </g>
          </svg>
        </div>
      </div>
    </MotionConfig>
  );
}
