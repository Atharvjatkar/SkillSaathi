import React from 'react';
import { motion } from 'motion/react';

const ICON_KEYWORDS = [
  ['sun', ['sun', 'solar', 'heat', 'evaporat', 'warm', 'day', 'light']],
  ['cloud', ['cloud', 'condens', 'vapor', 'steam', 'mist', 'fog']],
  ['rain', ['rain', 'precipit', 'drop', 'shower', 'monsoon', 'storm', 'water']],
  ['ocean', ['ocean', 'sea', 'river', 'lake', 'collect', 'runoff', 'wave', 'water']],
  ['loop', ['loop', 'repeat', 'iterat', 'while', 'for ', 'cycle', 'range']],
  ['variable', ['variable', 'var', 'assign', 'store', 'value', 'count', 'total', 'index']],
  ['math', ['fraction', 'denominator', 'numerator', 'half', 'quarter', 'equation', 'math', 'add', 'sum']],
  ['chat', ['greet', 'hello', 'dialogue', 'say', 'speak', 'namaskar', 'conversation', 'tense', 'pronounc']],
  ['clock', ['tense', 'past', 'present', 'future', 'time', 'timeline', 'duration', 'year', '1930']],
  ['history', ['march', 'history', 'gandhi', 'dandi', 'kingdom', 'war', 'empire', 'salt', 'law', 'civil']],
  ['warning', ['mistake', 'error', 'bug', 'trap', 'avoid', 'wrong', 'infinite', 'pitfall']],
  ['check', ['correct', 'recap', 'summary', 'success', 'solved', 'done', 'takeaway']],
  ['lightbulb', ['idea', 'concept', 'why', 'hook', 'tip', 'key', 'insight']],
];

export function resolveVisualIconKey(explicitIcon, title = '', body = '') {
  const clean = String(explicitIcon || '').trim().toLowerCase();
  const valid = new Set([
    'sun', 'cloud', 'rain', 'ocean', 'loop', 'variable', 'math', 'chat', 'clock',
    'history', 'warning', 'check', 'lightbulb', 'gear', 'book', 'spark',
  ]);
  if (valid.has(clean)) return clean;

  const text = `${title} ${body}`.toLowerCase();
  for (const [key, keywords] of ICON_KEYWORDS) {
    if (keywords.some((kw) => text.includes(kw))) return key;
  }
  return 'spark';
}

export function VisualIllustration({ icon, title = '', body = '', size = 44, animate = true }) {
  const key = resolveVisualIconKey(icon, title, body);
  const cls = 'shrink-0 select-none';

  switch (key) {
    case 'sun':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <motion.g
            animate={animate ? { rotate: [0, 360] } : undefined}
            transition={{ duration: 16, repeat: Infinity, ease: 'linear' }}
            style={{ originX: '24px', originY: '24px' }}
          >
            {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
              <line
                key={deg}
                x1="24"
                y1="4"
                x2="24"
                y2="10"
                stroke="#17123A"
                strokeWidth="3"
                strokeLinecap="round"
                transform={`rotate(${deg} 24 24)`}
              />
            ))}
          </motion.g>
          <circle cx="24" cy="24" r="10.5" fill="#FFD23F" stroke="#17123A" strokeWidth="3" />
        </svg>
      );

    case 'cloud':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <motion.path
            d="M14 34h21a8 8 0 0 0 .9-15.95A10.5 10.5 0 0 0 15.8 15.2 7.5 7.5 0 0 0 14 34Z"
            fill="#BDEBFF"
            stroke="#17123A"
            strokeWidth="3"
            strokeLinejoin="round"
            animate={animate ? { y: [0, -2, 0] } : undefined}
            transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
          />
        </svg>
      );

    case 'rain':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <path
            d="M13 27h22a7 7 0 0 0 .8-13.95A9.2 9.2 0 0 0 15 10.8 6.8 6.8 0 0 0 13 27Z"
            fill="#BDEBFF"
            stroke="#17123A"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {[16, 24, 32].map((x, idx) => (
            <motion.line
              key={x}
              x1={x}
              y1="31"
              x2={x - 2}
              y2="39"
              stroke="#5B2EE5"
              strokeWidth="3"
              strokeLinecap="round"
              animate={animate ? { y: [0, 4, 0], opacity: [0.4, 1, 0.4] } : undefined}
              transition={{ duration: 1.4, delay: idx * 0.25, repeat: Infinity }}
            />
          ))}
        </svg>
      );

    case 'ocean':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <rect x="6" y="10" width="36" height="28" rx="9" fill="#BDEBFF" stroke="#17123A" strokeWidth="3" />
          <motion.path
            d="M10 24c3.5-3 7.5 3 11 0s7.5-3 11 0 4.5 1.5 6 0"
            fill="none"
            stroke="#17123A"
            strokeWidth="3"
            strokeLinecap="round"
            animate={animate ? { x: [-2, 2, -2] } : undefined}
            transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
          />
          <path
            d="M10 31c3.5-3 7.5 3 11 0s7.5-3 11 0 4.5 1.5 6 0"
            fill="none"
            stroke="#5B2EE5"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'loop':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <motion.g
            animate={animate ? { rotate: [0, 360] } : undefined}
            transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
            style={{ originX: '24px', originY: '24px' }}
          >
            <path
              d="M36 22A12 12 0 1 0 33.5 31.5"
              fill="none"
              stroke="#5B2EE5"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <polygon points="36,15 41,24 31,24" fill="#FFD23F" stroke="#17123A" strokeWidth="2.2" />
          </motion.g>
        </svg>
      );

    case 'variable':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <rect x="7" y="12" width="34" height="24" rx="7" fill="#FFD23F" stroke="#17123A" strokeWidth="3" />
          <text x="24" y="29" textAnchor="middle" fill="#17123A" fontSize="15" fontWeight="900" fontFamily="monospace">
            x=
          </text>
        </svg>
      );

    case 'math':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <circle cx="24" cy="24" r="16" fill="#FFFFFF" stroke="#17123A" strokeWidth="3" />
          <path d="M24 24V8A16 16 0 0 1 40 24Z" fill="#22C58B" stroke="#17123A" strokeWidth="2.5" />
          <path d="M24 24H40A16 16 0 0 1 24 40Z" fill="#FFD23F" stroke="#17123A" strokeWidth="2.5" />
        </svg>
      );

    case 'chat':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <path
            d="M8 12a5 5 0 0 1 5-5h22a5 5 0 0 1 5 5v16a5 5 0 0 1-5 5H20l-8 7v-7h-1a3 3 0 0 1-3-3V12Z"
            fill="#BDEBFF"
            stroke="#17123A"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <circle cx="18" cy="20" r="2.3" fill="#17123A" />
          <circle cx="24" cy="20" r="2.3" fill="#17123A" />
          <circle cx="30" cy="20" r="2.3" fill="#17123A" />
        </svg>
      );

    case 'clock':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <circle cx="24" cy="24" r="16" fill="#FFD23F" stroke="#17123A" strokeWidth="3" />
          <path d="M24 14v10l7 4" fill="none" stroke="#17123A" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'history':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <rect x="11" y="9" width="26" height="30" rx="5" fill="#FFD23F" stroke="#17123A" strokeWidth="3" />
          <line x1="17" y1="17" x2="31" y2="17" stroke="#17123A" strokeWidth="2.8" strokeLinecap="round" />
          <line x1="17" y1="24" x2="31" y2="24" stroke="#17123A" strokeWidth="2.8" strokeLinecap="round" />
          <line x1="17" y1="31" x2="25" y2="31" stroke="#17123A" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );

    case 'warning':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <path d="M24 7L42 38H6L24 7Z" fill="#FF5C8A" stroke="#17123A" strokeWidth="3" strokeLinejoin="round" />
          <line x1="24" y1="19" x2="24" y2="27" stroke="#17123A" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="24" cy="33" r="2" fill="#17123A" />
        </svg>
      );

    case 'check':
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <circle cx="24" cy="24" r="16" fill="#22C58B" stroke="#17123A" strokeWidth="3" />
          <path d="M16 24.5l5.5 5.5L33 18" fill="none" stroke="#17123A" strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'lightbulb':
    default:
      return (
        <svg width={size} height={size} viewBox="0 0 48 48" className={cls} aria-hidden="true">
          <path
            d="M24 8a12 12 0 0 0-7.5 21.3c1.3 1.1 2 2.4 2.2 3.7h10.6c.2-1.3.9-2.6 2.2-3.7A12 12 0 0 0 24 8Z"
            fill="#FFD23F"
            stroke="#17123A"
            strokeWidth="3"
          />
          <rect x="19" y="34" width="10" height="5" rx="2" fill="#BDEBFF" stroke="#17123A" strokeWidth="2.5" />
        </svg>
      );
  }
}
