import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Play,
  Pause,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  Volume2,
  VolumeX,
  Sparkles,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { createAudioFromBase64 } from '../api/client.js';

const STRUCTURES = [
  { value: 'array', label: 'Array' },
  { value: 'stack', label: 'Stack' },
  { value: 'linked_list', label: 'Linked List' },
];

const OPERATIONS_BY_STRUCTURE = {
  array: [
    { value: 'traversal', label: 'Traversal' },
    { value: 'search', label: 'Search' },
    { value: 'insert', label: 'Insert' },
    { value: 'delete', label: 'Delete' },
  ],
  linked_list: [
    { value: 'traversal', label: 'Traversal' },
    { value: 'search', label: 'Search' },
    { value: 'insert', label: 'Insert' },
    { value: 'delete', label: 'Delete' },
  ],
  stack: [
    { value: 'push', label: 'Push' },
    { value: 'pop', label: 'Pop' },
  ],
};

const DEFAULT_VALUES_STRING = '12, 27, 45, 63, 81';

function detectRelevantStructure(topic) {
  const lower = String(topic || '').toLowerCase();
  if (/\b(stack|stacks|lifo|push|pop|call stack)\b/.test(lower)) {
    return 'stack';
  }
  if (
    /\b(linked[\s_-]?list|linked[\s_-]?lists|singly linked|doubly linked|node|nodes|pointer|pointers)\b/.test(
      lower
    )
  ) {
    return 'linked_list';
  }
  if (
    /\b(array|arrays|list|lists|slice|slices|index|indexing|binary search|linear search)\b/.test(
      lower
    )
  ) {
    return 'array';
  }
  return null;
}

function inferStructureFromTopic(topic) {
  return detectRelevantStructure(topic) || 'array';
}

function parseInitialValues(rawText) {
  const parsed = String(rawText || '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 9)
    .map((token) => {
      const num = Number(token);
      return Number.isFinite(num) && token !== '' ? num : token;
    });
  return parsed.length > 0 ? parsed : [12, 27, 45, 63, 81];
}

function extractValuesFromStep(rawStep, fallbackValues) {
  const candidate =
    rawStep?.dataSnapshot ??
    rawStep?.values ??
    rawStep?.items ??
    rawStep?.array ??
    rawStep?.elements ??
    rawStep?.nodes ??
    rawStep?.stack;

  if (!Array.isArray(candidate)) return fallbackValues;
  return candidate.map((item) =>
    item && typeof item === 'object' && 'value' in item ? item.value : item
  );
}

function normalizeSteps(rawSteps, fallbackValues) {
  if (!Array.isArray(rawSteps) || rawSteps.length === 0) return [];
  let runningValues = [...fallbackValues];

  return rawSteps.map((step, idx) => {
    const values = extractValuesFromStep(step, runningValues);
    runningValues = values;

    const activeIndex =
      typeof step?.activeIndex === 'number'
        ? step.activeIndex
        : typeof step?.currentIndex === 'number'
          ? step.currentIndex
          : typeof step?.highlightIndex === 'number'
            ? step.highlightIndex
            : typeof step?.index === 'number'
              ? step.index
              : null;

    const comparingIndices = Array.isArray(step?.comparingIndices)
      ? step.comparingIndices.filter((n) => typeof n === 'number')
      : typeof step?.comparingIndex === 'number'
        ? [step.comparingIndex]
        : typeof step?.compareIndex === 'number'
          ? [step.compareIndex]
          : step?.action === 'compare' && activeIndex !== null
            ? [activeIndex]
            : [];

    const foundIndex =
      typeof step?.foundIndex === 'number'
        ? step.foundIndex
        : typeof step?.successIndex === 'number'
          ? step.successIndex
          : typeof step?.insertedIndex === 'number'
            ? step.insertedIndex
            : (step?.action === 'found' || step?.action === 'insert' || step?.action === 'push') &&
                activeIndex !== null
              ? activeIndex
              : null;

    return {
      id: step?.id ?? idx,
      values,
      activeIndex: comparingIndices.length || foundIndex !== null ? null : activeIndex,
      comparingIndices,
      foundIndex,
      pointerLabel:
        step?.pointerLabel ||
        step?.label ||
        (step?.action ? String(step.action).toUpperCase() : ''),
      narration:
        step?.narration ||
        step?.explanation ||
        step?.description ||
        step?.caption ||
        step?.text ||
        `Step ${idx + 1}`,
    };
  });
}

function buildLocalSteps({ structure, operation, values, target }) {
  const list = [...values];
  const parsedTarget = (() => {
    const trimmed = String(target ?? '').trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : trimmed;
  })();

  if (structure === 'stack') {
    if (operation === 'push') {
      const pushVal = parsedTarget ?? 99;
      const afterPush = [...list, pushVal];
      return [
        {
          values: list,
          activeIndex: list.length ? list.length - 1 : null,
          comparingIndices: [],
          foundIndex: null,
          pointerLabel: 'TOP',
          narration: `Start with ${list.length} frame${list.length === 1 ? '' : 's'} in the stack. TOP points to the highest frame.`,
        },
        {
          values: afterPush,
          activeIndex: afterPush.length - 1,
          comparingIndices: [],
          foundIndex: null,
          pointerLabel: 'PUSH',
          narration: `Place ${pushVal} onto the top of the stack in O(1) time without shifting any lower frames.`,
        },
        {
          values: afterPush,
          activeIndex: null,
          comparingIndices: [],
          foundIndex: afterPush.length - 1,
          pointerLabel: 'TOP',
          narration: `Push complete! TOP now points to ${pushVal} at index ${afterPush.length - 1}.`,
        },
      ];
    }

    // pop
    if (list.length === 0) {
      return [
        {
          values: [],
          activeIndex: null,
          comparingIndices: [],
          foundIndex: null,
          pointerLabel: 'EMPTY',
          narration: 'The stack is empty (stack underflow). Push an item first before popping.',
        },
      ];
    }
    const popped = list[list.length - 1];
    const remaining = list.slice(0, -1);
    return [
      {
        values: list,
        activeIndex: list.length - 1,
        comparingIndices: [],
        foundIndex: null,
        pointerLabel: 'TOP',
        narration: `Inspect TOP frame (${popped}). Last-In, First-Out means only the top item can be removed.`,
      },
      {
        values: remaining,
        activeIndex: null,
        comparingIndices: [],
        foundIndex: remaining.length ? remaining.length - 1 : null,
        pointerLabel: remaining.length ? 'NEW TOP' : 'EMPTY',
        narration: `Popped ${popped} in O(1) time! ${
          remaining.length
            ? `TOP moves down to ${remaining[remaining.length - 1]}.`
            : 'The stack is now empty.'
        }`,
      },
    ];
  }

  const structName = structure === 'linked_list' ? 'linked list' : 'array';
  const ptrWord = structure === 'linked_list' ? 'CURR' : 'i';

  if (operation === 'search') {
    const searchVal = parsedTarget ?? list[Math.floor(list.length / 2)] ?? list[0];
    const steps = [
      {
        values: list,
        activeIndex: 0,
        comparingIndices: [],
        foundIndex: null,
        pointerLabel: `${ptrWord} = 0`,
        narration: `Begin linear search for ${searchVal} in the ${structName} starting at index 0.`,
      },
    ];
    for (let i = 0; i < list.length; i += 1) {
      const match = String(list[i]) === String(searchVal);
      steps.push({
        values: list,
        activeIndex: match ? null : i,
        comparingIndices: match ? [] : [i],
        foundIndex: match ? i : null,
        pointerLabel: match ? 'FOUND' : `${ptrWord} = ${i}`,
        narration: match
          ? `Found ${searchVal} at position ${i}! Search finishes after ${i + 1} comparison${i === 0 ? '' : 's'}.`
          : `Compare position ${i} (${list[i]}) with target ${searchVal}. Not a match, move forward.`,
      });
      if (match) return steps;
    }
    steps.push({
      values: list,
      activeIndex: null,
      comparingIndices: [],
      foundIndex: null,
      pointerLabel: 'DONE',
      narration: `Reached the end of the ${structName}. ${searchVal} was not found.`,
    });
    return steps;
  }

  if (operation === 'insert') {
    const insertVal = parsedTarget ?? 99;
    const insertIdx = Math.min(2, list.length);
    const updated = [...list.slice(0, insertIdx), insertVal, ...list.slice(insertIdx)];
    return [
      {
        values: list,
        activeIndex: Math.min(insertIdx, Math.max(0, list.length - 1)),
        comparingIndices: [],
        foundIndex: null,
        pointerLabel: `POS ${insertIdx}`,
        narration:
          structure === 'linked_list'
            ? `Walk from HEAD to position ${insertIdx} to locate the insertion point for ${insertVal}.`
            : `Locate index ${insertIdx} where ${insertVal} will be inserted. Trailing elements must make room.`,
      },
      {
        values: updated,
        activeIndex: null,
        comparingIndices:
          structure === 'array' ? updated.map((_, idx) => idx).filter((idx) => idx > insertIdx) : [],
        foundIndex: insertIdx,
        pointerLabel: 'INSERTED',
        narration:
          structure === 'linked_list'
            ? `Create node ${insertVal} and rewire the next pointers in O(1) once positioned.`
            : `Inserted ${insertVal} at index ${insertIdx} and shifted trailing elements right in O(n) time.`,
      },
    ];
  }

  if (operation === 'delete') {
    if (list.length === 0) {
      return [
        {
          values: [],
          activeIndex: null,
          comparingIndices: [],
          foundIndex: null,
          pointerLabel: 'EMPTY',
          narration: `The ${structName} is empty — nothing to delete.`,
        },
      ];
    }
    const targetIdx =
      parsedTarget !== null
        ? Math.max(
            0,
            list.findIndex((item) => String(item) === String(parsedTarget))
          )
        : Math.min(1, list.length - 1);
    const removedVal = list[targetIdx];
    const remaining = list.filter((_, idx) => idx !== targetIdx);
    return [
      {
        values: list,
        activeIndex: targetIdx,
        comparingIndices: [],
        foundIndex: null,
        pointerLabel: `REMOVE ${targetIdx}`,
        narration: `Target ${removedVal} at position ${targetIdx} for removal from the ${structName}.`,
      },
      {
        values: remaining,
        activeIndex: null,
        comparingIndices:
          remaining.length && targetIdx < remaining.length ? [targetIdx] : [],
        foundIndex: null,
        pointerLabel: 'DELETED',
        narration:
          structure === 'linked_list'
            ? `Bypass node ${removedVal} by linking its predecessor directly to the next node.`
            : `Removed ${removedVal} and shifted remaining elements left to keep memory contiguous.`,
      },
    ];
  }

  // traversal
  const steps = list.map((val, idx) => ({
    values: list,
    activeIndex: idx,
    comparingIndices: idx > 0 ? [idx - 1] : [],
    foundIndex: null,
    pointerLabel: `${ptrWord} = ${idx}`,
    narration:
      structure === 'linked_list'
        ? `Visit node ${idx} with value ${val}, then follow its next pointer${
            idx === list.length - 1 ? ' to null.' : ` to node ${idx + 1}.`
          }`
        : `Visit element at index ${idx} with value ${val}.`,
  }));
  steps.push({
    values: list,
    activeIndex: null,
    comparingIndices: [],
    foundIndex: list.length ? list.length - 1 : null,
    pointerLabel: 'COMPLETE',
    narration: `Traversal complete! Visited all ${list.length} elements in O(n) time.`,
  });
  return steps;
}

function getCellFill({ index, activeIndex, comparingIndices, foundIndex }) {
  if (foundIndex === index) return '#22C58B';
  if (activeIndex === index) return '#FFD23F';
  if (comparingIndices.includes(index)) return '#BDEBFF';
  return '#FFFFFF';
}

function ArraySvg({ step }) {
  const { values, activeIndex, comparingIndices, foundIndex, pointerLabel } = step;
  const count = Math.max(values.length, 1);
  const boxW = 74;
  const boxH = 56;
  const gap = 14;
  const padX = 28;
  const totalW = Math.max(540, padX * 2 + count * boxW + Math.max(0, count - 1) * gap);
  const startX = (totalW - (count * boxW + Math.max(0, count - 1) * gap)) / 2;
  const boxY = 66;
  const pointerIndex =
    activeIndex !== null ? activeIndex : foundIndex !== null ? foundIndex : null;

  return (
    <svg
      viewBox={`0 0 ${totalW} 175`}
      className="w-full h-auto max-h-60 select-none"
      role="img"
      aria-label="Array data structure diagram"
    >
      <defs>
        <marker
          id="array-pointer-head"
          markerWidth="8"
          markerHeight="8"
          refX="4"
          refY="4"
          orient="auto"
        >
          <path d="M0,0 L8,4 L0,8 Z" fill="#17123A" />
        </marker>
      </defs>

      {values.length === 0 ? (
        <text
          x={totalW / 2}
          y="96"
          textAnchor="middle"
          fill="#4C4773"
          fontSize="16"
          fontWeight="700"
        >
          [ Empty Array ]
        </text>
      ) : (
        values.map((val, idx) => {
          const x = startX + idx * (boxW + gap);
          const fill = getCellFill({ index: idx, activeIndex, comparingIndices, foundIndex });
          return (
            <g key={`${idx}-${String(val)}`}>
              {/* Pointer arrow above active/found index */}
              {pointerIndex === idx && (
                <g>
                  <text
                    x={x + boxW / 2}
                    y="22"
                    textAnchor="middle"
                    fill="#17123A"
                    fontSize="12"
                    fontWeight="800"
                  >
                    {pointerLabel || `i = ${idx}`}
                  </text>
                  <line
                    x1={x + boxW / 2}
                    y1="28"
                    x2={x + boxW / 2}
                    y2="54"
                    stroke="#17123A"
                    strokeWidth="3"
                    markerEnd="url(#array-pointer-head)"
                  />
                </g>
              )}

              {/* Solid tactile shadow */}
              <rect
                x={x}
                y={boxY + 5}
                width={boxW}
                height={boxH}
                rx="14"
                fill="#17123A"
              />
              {/* Box */}
              <rect
                x={x}
                y={boxY}
                width={boxW}
                height={boxH}
                rx="14"
                fill={fill}
                stroke="#17123A"
                strokeWidth="3"
              />
              <text
                x={x + boxW / 2}
                y={boxY + boxH / 2 + 6}
                textAnchor="middle"
                fill="#17123A"
                fontSize="18"
                fontWeight="800"
              >
                {String(val)}
              </text>
              {/* Index below */}
              <text
                x={x + boxW / 2}
                y={boxY + boxH + 26}
                textAnchor="middle"
                fill="#4C4773"
                fontSize="13"
                fontWeight="800"
                fontFamily="monospace"
              >
                [{idx}]
              </text>
            </g>
          );
        })
      )}
    </svg>
  );
}

function StackSvg({ step }) {
  const { values, activeIndex, comparingIndices, foundIndex, pointerLabel } = step;
  const visible = values.slice(-6);
  const offset = values.length - visible.length;
  const frameW = 160;
  const frameH = 38;
  const gap = 8;
  const maxFrames = Math.max(visible.length, 4);
  const containerH = maxFrames * (frameH + gap) + 22;
  const viewH = Math.max(230, containerH + 46);
  const centerX = 270;
  const boxX = centerX - frameW / 2;
  const baseBottomY = viewH - 24;

  const topVisibleIdx = visible.length - 1;
  const topY =
    visible.length > 0
      ? baseBottomY - 12 - (topVisibleIdx + 1) * frameH - topVisibleIdx * gap + frameH / 2
      : baseBottomY - 26;

  return (
    <svg
      viewBox={`0 0 540 ${viewH}`}
      className="w-full h-auto max-h-68 select-none"
      role="img"
      aria-label="Stack data structure diagram"
    >
      <defs>
        <marker
          id="stack-top-head"
          markerWidth="8"
          markerHeight="8"
          refX="6"
          refY="4"
          orient="auto"
        >
          <path d="M0,0 L8,4 L0,8 Z" fill="#17123A" />
        </marker>
      </defs>

      {/* Open-top stack bucket */}
      <path
        d={`M ${boxX - 16} ${baseBottomY - containerH} L ${boxX - 16} ${baseBottomY} L ${
          boxX + frameW + 16
        } ${baseBottomY} L ${boxX + frameW + 16} ${baseBottomY - containerH}`}
        fill="none"
        stroke="#17123A"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* TOP pointer arrow */}
      <g>
        <rect
          x={boxX - 122}
          y={topY - 15}
          width="66"
          height="30"
          rx="10"
          fill={foundIndex !== null ? '#22C58B' : '#FFD23F'}
          stroke="#17123A"
          strokeWidth="2.5"
        />
        <text
          x={boxX - 89}
          y={topY + 4}
          textAnchor="middle"
          fill="#17123A"
          fontSize="11"
          fontWeight="800"
        >
          {pointerLabel || 'TOP'}
        </text>
        <line
          x1={boxX - 54}
          y1={topY}
          x2={boxX - 22}
          y2={topY}
          stroke="#17123A"
          strokeWidth="3"
          markerEnd="url(#stack-top-head)"
        />
      </g>

      {visible.length === 0 ? (
        <text
          x={centerX}
          y={baseBottomY - 22}
          textAnchor="middle"
          fill="#4C4773"
          fontSize="14"
          fontWeight="700"
        >
          Empty Stack
        </text>
      ) : (
        visible.map((val, visIdx) => {
          const realIdx = offset + visIdx;
          const y = baseBottomY - 12 - (visIdx + 1) * frameH - visIdx * gap;
          const fill = getCellFill({
            index: realIdx,
            activeIndex,
            comparingIndices,
            foundIndex,
          });
          return (
            <g key={`${realIdx}-${String(val)}`}>
              <rect x={boxX} y={y + 4} width={frameW} height={frameH} rx="12" fill="#17123A" />
              <rect
                x={boxX}
                y={y}
                width={frameW}
                height={frameH}
                rx="12"
                fill={fill}
                stroke="#17123A"
                strokeWidth="3"
              />
              <text
                x={centerX}
                y={y + frameH / 2 + 5}
                textAnchor="middle"
                fill="#17123A"
                fontSize="16"
                fontWeight="800"
              >
                {String(val)}
              </text>
              <text
                x={boxX + frameW + 26}
                y={y + frameH / 2 + 4}
                textAnchor="start"
                fill="#4C4773"
                fontSize="12"
                fontWeight="700"
                fontFamily="monospace"
              >
                #{realIdx}
              </text>
            </g>
          );
        })
      )}
    </svg>
  );
}

function LinkedListSvg({ step }) {
  const { values, activeIndex, comparingIndices, foundIndex, pointerLabel } = step;
  const valW = 58;
  const nextW = 34;
  const nodeW = valW + nextW;
  const nodeH = 52;
  const arrowGap = 32;
  const nullW = 56;
  const count = values.length;
  const contentW =
    count > 0 ? count * nodeW + count * arrowGap + nullW : nullW + 60;
  const totalW = Math.max(580, contentW + 48);
  const startX = (totalW - contentW) / 2;
  const nodeY = 66;
  const pointerIndex =
    activeIndex !== null ? activeIndex : foundIndex !== null ? foundIndex : null;

  return (
    <svg
      viewBox={`0 0 ${totalW} 170`}
      className="w-full h-auto max-h-60 select-none"
      role="img"
      aria-label="Linked list data structure diagram"
    >
      <defs>
        <marker
          id="ll-arrow-head"
          markerWidth="8"
          markerHeight="8"
          refX="6"
          refY="4"
          orient="auto"
        >
          <path d="M0,0 L8,4 L0,8 Z" fill="#17123A" />
        </marker>
      </defs>

      {count === 0 ? (
        <g>
          <text
            x={totalW / 2 - 40}
            y="96"
            textAnchor="middle"
            fill="#17123A"
            fontSize="14"
            fontWeight="800"
          >
            HEAD →
          </text>
          <rect
            x={totalW / 2 - 4}
            y={nodeY + 6}
            width={nullW}
            height="40"
            rx="10"
            fill="#F6F7FC"
            stroke="#17123A"
            strokeWidth="3"
            strokeDasharray="5 4"
          />
          <text
            x={totalW / 2 - 4 + nullW / 2}
            y={nodeY + 31}
            textAnchor="middle"
            fill="#4C4773"
            fontSize="13"
            fontWeight="800"
            fontFamily="monospace"
          >
            null
          </text>
        </g>
      ) : (
        <>
          {values.map((val, idx) => {
            const x = startX + idx * (nodeW + arrowGap);
            const fill = getCellFill({ index: idx, activeIndex, comparingIndices, foundIndex });
            const cy = nodeY + nodeH / 2;

            return (
              <g key={`${idx}-${String(val)}`}>
                {/* HEAD tag on node 0 when no separate pointer on node 0 */}
                {idx === 0 && pointerIndex !== 0 && (
                  <text
                    x={x + valW / 2}
                    y="46"
                    textAnchor="middle"
                    fill="#5B2EE5"
                    fontSize="11"
                    fontWeight="800"
                  >
                    HEAD
                  </text>
                )}

                {/* Active pointer arrow above node */}
                {pointerIndex === idx && (
                  <g>
                    <text
                      x={x + nodeW / 2}
                      y="22"
                      textAnchor="middle"
                      fill="#17123A"
                      fontSize="12"
                      fontWeight="800"
                    >
                      {pointerLabel || (idx === 0 ? 'HEAD' : `node ${idx}`)}
                    </text>
                    <line
                      x1={x + nodeW / 2}
                      y1="28"
                      x2={x + nodeW / 2}
                      y2="54"
                      stroke="#17123A"
                      strokeWidth="3"
                      markerEnd="url(#ll-arrow-head)"
                    />
                  </g>
                )}

                {/* Shadow */}
                <rect x={x} y={nodeY + 5} width={nodeW} height={nodeH} rx="14" fill="#17123A" />
                {/* Node box [val | next] */}
                <rect
                  x={x}
                  y={nodeY}
                  width={nodeW}
                  height={nodeH}
                  rx="14"
                  fill={fill}
                  stroke="#17123A"
                  strokeWidth="3"
                />
                <line
                  x1={x + valW}
                  y1={nodeY}
                  x2={x + valW}
                  y2={nodeY + nodeH}
                  stroke="#17123A"
                  strokeWidth="3"
                />
                {/* Value */}
                <text
                  x={x + valW / 2}
                  y={cy + 6}
                  textAnchor="middle"
                  fill="#17123A"
                  fontSize="16"
                  fontWeight="800"
                >
                  {String(val)}
                </text>
                {/* Next pointer dot */}
                <circle cx={x + valW + nextW / 2} cy={cy} r="5" fill="#17123A" />
                {/* Arrow connector to next node or null */}
                <line
                  x1={x + valW + nextW / 2 + 5}
                  y1={cy}
                  x2={x + nodeW + arrowGap - 6}
                  y2={cy}
                  stroke="#17123A"
                  strokeWidth="3"
                  markerEnd="url(#ll-arrow-head)"
                />
              </g>
            );
          })}

          {/* null tail */}
          {(() => {
            const nullX = startX + count * (nodeW + arrowGap);
            return (
              <g>
                <rect
                  x={nullX}
                  y={nodeY + 6}
                  width={nullW}
                  height="40"
                  rx="12"
                  fill="#FFFFFF"
                  stroke="#17123A"
                  strokeWidth="3"
                  strokeDasharray="5 4"
                />
                <text
                  x={nullX + nullW / 2}
                  y={nodeY + 31}
                  textAnchor="middle"
                  fill="#4C4773"
                  fontSize="13"
                  fontWeight="800"
                  fontFamily="monospace"
                >
                  null
                </text>
              </g>
            );
          })()}
        </>
      )}
    </svg>
  );
}

export default function VisualizerModal({
  open,
  onClose,
  lessonTitle = '',
  defaultTopic = '',
  language = 'en',
  sarvamConfigured = false,
  onGenerateScene,
  onSpeakText,
}) {
  const [structure, setStructure] = useState('array');
  const [operation, setOperation] = useState('traversal');
  const [valuesInput, setValuesInput] = useState(DEFAULT_VALUES_STRING);
  const [targetInput, setTargetInput] = useState('45');

  const [sceneTitle, setSceneTitle] = useState('Array Traversal');
  const [steps, setSteps] = useState([]);
  const [currentStep, setCurrentStep] = useState(0);
  const [generating, setGenerating] = useState(false);
  const [sceneNotice, setSceneNotice] = useState('');
  const [isDemoScene, setIsDemoScene] = useState(false);
  const [topicUnsupported, setTopicUnsupported] = useState(false);
  const [showSandboxAnyway, setShowSandboxAnyway] = useState(false);

  const [isPlaying, setIsPlaying] = useState(false);
  const [ttsStatus, setTtsStatus] = useState('idle'); // idle | loading | playing
  const [audioNotice, setAudioNotice] = useState('');

  const audioRef = useRef(null);
  const audioUrlRef = useRef(null);
  const timerRef = useRef(null);
  const playbackTokenRef = useRef(0);
  const sceneReqSeqRef = useRef(0);

  const stopPlaybackResources = useCallback(() => {
    playbackTokenRef.current += 1;
    clearTimeout(timerRef.current);
    timerRef.current = null;
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setTtsStatus('idle');
  }, []);

  const loadScene = useCallback(
    async ({ nextStructure, nextOperation, nextValuesText, nextTarget }) => {
      const seq = ++sceneReqSeqRef.current;
      stopPlaybackResources();
      setIsPlaying(false);
      setAudioNotice('');
      setSceneNotice('');
      setGenerating(true);

      const parsedValues = parseInitialValues(nextValuesText);
      const structLabel =
        STRUCTURES.find((s) => s.value === nextStructure)?.label || nextStructure;
      const opLabel =
        OPERATIONS_BY_STRUCTURE[nextStructure]?.find((o) => o.value === nextOperation)
          ?.label || nextOperation;
      const fallbackTitle = `${structLabel} ${opLabel}`;

      try {
        let normalized = [];
        let title = fallbackTitle;
        let demoFlag = false;

        if (typeof onGenerateScene === 'function') {
          const raw = await onGenerateScene({
            structure: nextStructure,
            operation: nextOperation,
            values: parsedValues,
            target: String(nextTarget ?? '').trim(),
            topic: defaultTopic,
            language,
          });
          if (sceneReqSeqRef.current !== seq) return;
          const payload = raw?.scene || raw;
          normalized = normalizeSteps(payload?.steps, parsedValues);
          if (payload?.title) title = payload.title;
          demoFlag = Boolean(raw?.isDemo ?? payload?.isDemo);
        }

        if (normalized.length === 0) {
          normalized = buildLocalSteps({
            structure: nextStructure,
            operation: nextOperation,
            values: parsedValues,
            target: nextTarget,
          });
        }

        setSceneTitle(title);
        setSteps(normalized);
        setCurrentStep(0);
        setIsDemoScene(demoFlag);
      } catch (err) {
        if (sceneReqSeqRef.current !== seq) return;
        const fallback = buildLocalSteps({
          structure: nextStructure,
          operation: nextOperation,
          values: parsedValues,
          target: nextTarget,
        });
        setSceneTitle(fallbackTitle);
        setSteps(fallback);
        setCurrentStep(0);
        setSceneNotice(
          `${err?.message || 'Could not reach scene generator'} — showing interactive local simulation.`
        );
      } finally {
        if (sceneReqSeqRef.current === seq) {
          setGenerating(false);
        }
      }
    },
    [defaultTopic, language, onGenerateScene, stopPlaybackResources]
  );

  // Auto-load inferred default visualization when opened (only if topic matches supported DS)
  useEffect(() => {
    if (!open) {
      sceneReqSeqRef.current += 1;
      stopPlaybackResources();
      setIsPlaying(false);
      return;
    }

    const detected = detectRelevantStructure(`${lessonTitle} ${defaultTopic}`);
    const isUnsupported = detected === null;
    const inferredStructure = detected || 'array';
    const inferredOp = inferredStructure === 'stack' ? 'push' : 'traversal';
    const initialTarget = inferredStructure === 'stack' ? '99' : '45';

    setStructure(inferredStructure);
    setOperation(inferredOp);
    setValuesInput(DEFAULT_VALUES_STRING);
    setTargetInput(initialTarget);
    setTopicUnsupported(isUnsupported);
    setShowSandboxAnyway(false);
    setSceneNotice('');
    setAudioNotice('');

    if (isUnsupported) {
      setGenerating(false);
      setSteps([]);
      setCurrentStep(0);
      setIsDemoScene(false);
      setSceneTitle('Visualizer Scope');
      return;
    }

    loadScene({
      nextStructure: inferredStructure,
      nextOperation: inferredOp,
      nextValuesText: DEFAULT_VALUES_STRING,
      nextTarget: initialTarget,
    });
  }, [open, lessonTitle, defaultTopic, loadScene, stopPlaybackResources]);

  // Escape key closes modal
  useEffect(() => {
    if (!open) return undefined;
    function onKeyDown(e) {
      if (e.key === 'Escape') {
        stopPlaybackResources();
        setIsPlaying(false);
        onClose?.();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, stopPlaybackResources]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopPlaybackResources();
    };
  }, [stopPlaybackResources]);

  // Playback engine: Bulbul TTS or timed text fallback
  useEffect(() => {
    if (!open || !isPlaying || steps.length === 0) return undefined;

    const step = steps[currentStep];
    if (!step) {
      setIsPlaying(false);
      return undefined;
    }

    stopPlaybackResources();
    const token = playbackTokenRef.current;

    const advanceOrFinish = () => {
      if (playbackTokenRef.current !== token) return;
      if (currentStep < steps.length - 1) {
        setCurrentStep((prev) => prev + 1);
      } else {
        setIsPlaying(false);
      }
    };

    const startTimerFallback = (noticeMessage) => {
      if (playbackTokenRef.current !== token) return;
      setTtsStatus('idle');
      setAudioNotice(noticeMessage);
      timerRef.current = setTimeout(advanceOrFinish, 2800);
    };

    if (!sarvamConfigured || typeof onSpeakText !== 'function') {
      startTimerFallback(
        'Voice narration is disabled in Demo Mode. Showing full step narration with auto-advance timer.'
      );
      return () => stopPlaybackResources();
    }

    (async () => {
      try {
        setAudioNotice('');
        setTtsStatus('loading');
        const res = await onSpeakText(step.narration, language);
        if (playbackTokenRef.current !== token) return;

        if (!res?.audioBase64) {
          throw new Error('No audio returned');
        }

        const { audio, url } = createAudioFromBase64(
          res.audioBase64,
          res.mimeType || 'audio/wav'
        );
        if (playbackTokenRef.current !== token) {
          audio.pause();
          URL.revokeObjectURL(url);
          return;
        }

        audioRef.current = audio;
        audioUrlRef.current = url;
        setTtsStatus('playing');

        audio.onended = () => {
          if (playbackTokenRef.current !== token) return;
          audioRef.current = null;
          audioUrlRef.current = null;
          setTtsStatus('idle');
          advanceOrFinish();
        };

        audio.onerror = () => {
          if (playbackTokenRef.current !== token) return;
          if (audioUrlRef.current) {
            URL.revokeObjectURL(audioUrlRef.current);
            audioUrlRef.current = null;
          }
          audioRef.current = null;
          startTimerFallback(
            'Audio playback failed — keeping text narration visible with auto-advance.'
          );
        };

        await audio.play();
      } catch (err) {
        if (playbackTokenRef.current !== token) return;
        startTimerFallback(
          `${err?.message || 'Voice synthesis failed'} — reading text narration instead.`
        );
      }
    })();

    return () => {
      stopPlaybackResources();
    };
  }, [open, isPlaying, currentStep, steps, sarvamConfigured, onSpeakText, language, stopPlaybackResources]);

  const availableOps = useMemo(
    () => OPERATIONS_BY_STRUCTURE[structure] || OPERATIONS_BY_STRUCTURE.array,
    [structure]
  );

  if (!open) return null;

  const activeStep = steps[currentStep] || {
    values: parseInitialValues(valuesInput),
    activeIndex: null,
    comparingIndices: [],
    foundIndex: null,
    pointerLabel: '',
    narration: 'Choose a structure and click Visualize.',
  };

  function handleStructureChange(nextStruct) {
    setStructure(nextStruct);
    setShowSandboxAnyway(true);
    const validOps = OPERATIONS_BY_STRUCTURE[nextStruct] || [];
    if (!validOps.some((op) => op.value === operation)) {
      setOperation(validOps[0]?.value || 'traversal');
    }
  }

  function handleOpenSandboxAnyway() {
    setShowSandboxAnyway(true);
    loadScene({
      nextStructure: structure,
      nextOperation: operation,
      nextValuesText: valuesInput,
      nextTarget: targetInput,
    });
  }

  function handlePlay() {
    if (steps.length === 0) return;
    if (currentStep >= steps.length - 1) {
      setCurrentStep(0);
    }
    setIsPlaying(true);
  }

  function handlePause() {
    setIsPlaying(false);
    stopPlaybackResources();
  }

  function handleReplay() {
    stopPlaybackResources();
    setCurrentStep(0);
    setIsPlaying(true);
  }

  function handlePrevStep() {
    setIsPlaying(false);
    stopPlaybackResources();
    setCurrentStep((prev) => Math.max(0, prev - 1));
  }

  function handleNextStep() {
    setIsPlaying(false);
    stopPlaybackResources();
    setCurrentStep((prev) => Math.min(steps.length - 1, prev + 1));
  }

  function handleClose() {
    stopPlaybackResources();
    setIsPlaying(false);
    onClose?.();
  }

  const showTargetField = operation !== 'traversal' && operation !== 'pop';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="visualizer-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="tactile-card-lg bg-surface p-6 max-w-3xl w-full my-auto space-y-5 max-h-[94vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-yellow border-3 border-ink flex items-center justify-center text-ink shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="visualizer-modal-title"
                  className="text-xl font-extrabold text-ink leading-tight"
                >
                  {sceneTitle}
                </h2>
                {isDemoScene && (
                  <span className="px-2.5 py-0.5 rounded-full bg-sky border-2 border-ink text-[11px] font-extrabold text-ink">
                    Demo Scene
                  </span>
                )}
              </div>
              <p className="text-xs font-semibold text-muted mt-0.5">
                Step through memory states with interactive diagrams and voice narration.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Close Visualizer modal"
            className="tactile-btn bg-surface hover:bg-sky/30 text-ink p-2 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {topicUnsupported && !showSandboxAnyway ? (
          <div className="rounded-2xl border-3 border-ink bg-sky/35 p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-6 h-6 text-ink shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <h3 className="text-base font-extrabold text-ink">
                  No relevant diagram for “{lessonTitle || defaultTopic || 'this lesson'}”
                </h3>
                <p className="text-sm font-semibold text-ink leading-relaxed">
                  Interactive SVG step animations are built specifically for{' '}
                  <strong>Arrays</strong>, <strong>Stacks</strong>, and{' '}
                  <strong>Linked Lists</strong>. Because this lesson covers another topic, we
                  didn’t load a misleading array diagram—please use the lesson text, code
                  examples, or Voice Tutor instead.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleClose}
                className="tactile-btn bg-yellow text-ink px-4 py-2 text-xs font-extrabold cursor-pointer"
              >
                Back to lesson
              </button>
              <button
                type="button"
                onClick={handleOpenSandboxAnyway}
                className="tactile-btn bg-surface text-ink px-4 py-2 text-xs font-extrabold cursor-pointer"
              >
                Try Array / Stack / Linked List sandbox anyway
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Controls Row */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setShowSandboxAnyway(true);
                loadScene({
                  nextStructure: structure,
                  nextOperation: operation,
                  nextValuesText: valuesInput,
                  nextTarget: targetInput,
                });
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
          <div className="sm:col-span-3">
            <label
              htmlFor="viz-structure"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-muted mb-1"
            >
              Structure
            </label>
            <select
              id="viz-structure"
              value={structure}
              onChange={(e) => handleStructureChange(e.target.value)}
              className="tactile-input w-full px-3 py-2 text-sm font-bold text-ink"
            >
              {STRUCTURES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="viz-operation"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-muted mb-1"
            >
              Operation
            </label>
            <select
              id="viz-operation"
              value={operation}
              onChange={(e) => setOperation(e.target.value)}
              className="tactile-input w-full px-3 py-2 text-sm font-bold text-ink"
            >
              {availableOps.map((op) => (
                <option key={op.value} value={op.value}>
                  {op.label}
                </option>
              ))}
            </select>
          </div>

          <div className={showTargetField ? 'sm:col-span-3' : 'sm:col-span-5'}>
            <label
              htmlFor="viz-values"
              className="block text-[11px] font-extrabold uppercase tracking-wider text-muted mb-1"
            >
              Initial Values
            </label>
            <input
              id="viz-values"
              type="text"
              value={valuesInput}
              onChange={(e) => setValuesInput(e.target.value)}
              placeholder="12, 27, 45, 63, 81"
              className="tactile-input w-full px-3 py-2 text-sm font-bold text-ink font-mono"
            />
          </div>

          {showTargetField && (
            <div className="sm:col-span-2">
              <label
                htmlFor="viz-target"
                className="block text-[11px] font-extrabold uppercase tracking-wider text-muted mb-1"
              >
                {operation === 'push' || operation === 'insert' ? 'Value' : 'Target'}
              </label>
              <input
                id="viz-target"
                type="text"
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                placeholder="45"
                className="tactile-input w-full px-3 py-2 text-sm font-bold text-ink font-mono"
              />
            </div>
          )}

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={generating}
              className="tactile-btn bg-yellow text-ink w-full px-4 py-2 text-sm font-extrabold cursor-pointer inline-flex items-center justify-center gap-1.5"
            >
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              <span>Visualize</span>
            </button>
          </div>
        </form>

        {sceneNotice && (
          <div className="flex items-center gap-2 rounded-xl bg-yellow/30 border-2 border-ink px-3 py-2 text-xs font-bold text-ink">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{sceneNotice}</span>
          </div>
        )}

        {/* SVG Diagram Stage */}
        <div className="rounded-2xl border-3 border-ink bg-[#F6F7FC] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-extrabold text-muted">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-yellow border-2 border-ink inline-block" />
                Active
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-sky border-2 border-ink inline-block" />
                Comparing / Shifting
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-green border-2 border-ink inline-block" />
                Found / Complete
              </span>
            </div>
            <span className="font-mono text-ink">
              {steps.length ? `Step ${currentStep + 1} / ${steps.length}` : 'Ready'}
            </span>
          </div>

          <div className="min-h-44 flex items-center justify-center">
            {generating ? (
              <div className="flex flex-col items-center gap-2 py-10 text-muted">
                <Loader2 className="w-7 h-7 animate-spin text-violet" />
                <span className="text-sm font-bold">Building step-by-step visualization...</span>
              </div>
            ) : structure === 'stack' ? (
              <StackSvg step={activeStep} />
            ) : structure === 'linked_list' ? (
              <LinkedListSvg step={activeStep} />
            ) : (
              <ArraySvg step={activeStep} />
            )}
          </div>
        </div>

        {/* Narration Box */}
        <div className="rounded-2xl border-3 border-ink bg-surface p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-violet inline-flex items-center gap-1.5">
              {ttsStatus === 'playing' ? (
                <Volume2 className="w-3.5 h-3.5 text-pink" />
              ) : ttsStatus === 'loading' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-violet" />
              ) : !sarvamConfigured ? (
                <VolumeX className="w-3.5 h-3.5 text-muted" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-muted" />
              )}
              Step Narration
            </span>
            {ttsStatus === 'playing' && (
              <span className="px-2 py-0.5 rounded-full bg-pink/20 border-2 border-ink text-[10px] font-extrabold text-ink">
                Speaking...
              </span>
            )}
          </div>
          <p className="text-sm font-bold text-ink leading-relaxed">{activeStep.narration}</p>
          {audioNotice && (
            <p className="text-xs font-semibold text-muted bg-yellow/25 border-2 border-ink/40 rounded-xl px-3 py-1.5">
              {audioNotice}
            </p>
          )}
        </div>

        {/* Audio & Playback Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePlay}
              disabled={generating || steps.length === 0 || isPlaying}
              className="tactile-btn bg-green text-ink px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Play
            </button>
            <button
              type="button"
              onClick={handlePause}
              disabled={!isPlaying}
              className="tactile-btn bg-pink text-white px-4 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" />
              Pause
            </button>
            <button
              type="button"
              onClick={handleReplay}
              disabled={generating || steps.length === 0}
              className="tactile-btn bg-sky text-ink px-3.5 py-2 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Replay
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrevStep}
              disabled={generating || currentStep <= 0}
              className="tactile-btn bg-surface text-ink px-3 py-2 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              Prev Step
            </button>
            <span className="px-3 py-1.5 rounded-xl bg-[#F6F7FC] border-2 border-ink text-xs font-extrabold font-mono text-ink">
              Step {steps.length ? currentStep + 1 : 0} / {steps.length}
            </span>
            <button
              type="button"
              onClick={handleNextStep}
              disabled={generating || currentStep >= steps.length - 1}
              className="tactile-btn bg-yellow text-ink px-3 py-2 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
            >
              Next Step
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
          </>
        )}
      </div>
    </div>
  );
}
