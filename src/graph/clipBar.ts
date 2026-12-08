import type {Mark} from '../model.ts';
import {fmt} from './hkxMoments.ts';
import {tr} from '../i18n/korean.ts';

// The one-line clip bar (docs/mockup-clip-bar): a moment or a window on the clip, its value written at the end of the
// line. A time is seconds from the clip's start, or counted from the end: {end: 0} is 「끝」, {end: 0.2} is 「끝 − 0.2초」
// (typed so, or kept from the XML until it is dragged while the clip's length is known). There is no 「끝나기 전」 basis
// to choose any more.

export type BarTime = number | {end: number};
export const atEnd: BarTime = {end: 0};
/** How close (seconds) a time must be to the clip's length to be 「끝」. */
const endSlack = 0.005;

export const isEnd = (t: BarTime) => typeof t !== 'number' && t.end <= endSlack;
/** Seconds from the start; an end-relative time needs the clip's length. */
export function barSeconds(t: BarTime, length?: number): number | undefined {
  if (typeof t === 'number') return t;
  return length === undefined ? undefined : Math.max(0, length - t.end);
}
export function barText(t: BarTime): string {
  if (typeof t === 'number') return fmt(t) + tr('초');
  return isEnd(t) ? tr('끝') : tr('끝') + ' − ' + fmt(t.end) + tr('초');
}
/** A dragged or typed time: at the clip's length it is 「끝」. Dragging lands on the hundredth; a typed time keeps the
 *  thousandth it was written with (`per` = 1000). */
export function settle(t: number, length?: number, per = 100): BarTime {
  return length !== undefined && t >= length - endSlack ? atEnd : Math.round(Math.max(0, t) * per) / per;
}
/** Draws to the start, the end and the HKX's annotation times within `near` seconds; else to the hundredth. */
export function snapTime(t: number, length: number, points: number[], near: number): number {
  let best: number | undefined;
  for (const p of [0, length, ...points])
    if (Math.abs(t - p) <= near && (best === undefined || Math.abs(t - p) < Math.abs(t - best))) best = p;
  return best ?? Math.round(Math.min(length, Math.max(0, t)) * 100) / 100;
}
/** What a typed value means: seconds, 「끝」/end, or a time before the end as the bar writes it (「끝 − 0.1초」, end-0.1).
 *  The last needs no clip length: a clip whose HKX is not at hand (an OAR/DAR clip of another mod) can still stop
 *  0.1 s before its end (12-06, rebuilding the MCO add-on by hand: its transition clips' Exit at="end-0.1"). */
export function readTyped(text: string): BarTime | undefined {
  const s = text
    .trim()
    .replace(/초$|s$/i, '')
    .trim();
  const ends = [tr('끝'), 'end'];
  if (ends.some(e => s.toLowerCase() === e.toLowerCase())) return atEnd;
  for (const e of ends) {
    if (!s.toLowerCase().startsWith(e.toLowerCase())) continue;
    const m = /^\s*[-−–]\s*(\d+(?:\.\d+)?)$/.exec(s.slice(e.length));
    if (!m) continue;
    const before = Math.round(Number(m[1]) * 1000) / 1000;
    return before <= endSlack ? atEnd : {end: before};
  }
  if (s === '') return undefined;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 1000) / 1000 : undefined;
}

// ── Marks ───────────────────────────────────────────────────────────────────────────────────────
/** A clip mark (seconds from the start, or before the end) as a bar time. */
export const markToBar = (m: Mark): BarTime => (m.basis === 'end' ? {end: m.seconds} : m.seconds);
/** A bar time back into the mark: a clip time, never an event; 「끝」 is the end itself. */
export function barToMark(m: Mark, t: BarTime): Mark {
  const base: Mark = {...m, event: '', fallback: false, fallbackBasis: 'seconds'};
  if (typeof t === 'number') return {...base, basis: 'seconds', seconds: t};
  return {...base, basis: 'end', seconds: isEnd(t) ? 0 : t.end};
}
/** The end trigger keeps 0.05 s before the clip's end when it sits at 「끝」 (the runtime's default). */
export const exitSlack = 0.05;
export const exitToBar = (m: Mark): BarTime => (m.seconds <= exitSlack + endSlack ? atEnd : {end: m.seconds});
/** An end trigger is always counted from the end: a time from the start needs the clip's length. */
export function barToExit(m: Mark, t: BarTime, length?: number): Mark | undefined {
  const base: Mark = {...m, basis: 'end', event: '', fallback: false, fallbackBasis: 'end'};
  if (typeof t !== 'number') return {...base, seconds: isEnd(t) ? exitSlack : Math.max(exitSlack, t.end)};
  if (length === undefined) return undefined;
  return {...base, seconds: Math.max(exitSlack, Math.round((length - t) * 1000) / 1000)};
}
/** A close that the model keeps counted from the end (an HKX's key detection window): a time from the start needs the
 *  clip's length. */
export function barToEndMark(m: Mark, t: BarTime, length?: number): Mark | undefined {
  const base: Mark = {...m, basis: 'end', event: '', fallback: false, fallbackBasis: 'end'};
  if (typeof t !== 'number') return {...base, seconds: isEnd(t) ? 0 : t.end};
  if (length === undefined) return undefined;
  return {...base, seconds: Math.max(0, Math.round((length - t) * 1000) / 1000)};
}
/** A clip-time function's or a point's seconds: 「끝」 is the clip's length (or stays where it was if unknown). */
export const barToSeconds = (t: BarTime, length: number | undefined, keep: number) =>
  typeof t === 'number' ? t : (barSeconds(t, length) ?? keep);
/** A detection window's opening: 「끝 − 0.12초」 stays counted from the end (runtime 1.1.8 from="end-…", MCO's charge
 *  loop: each lap's end on a looping clip, no clip length needed). 「끝」 itself opens nothing: it becomes the clip's
 *  length, or the opening stays if that is unknown. */
export const barToOpen = (m: Mark, t: BarTime, length?: number): Mark =>
  typeof t !== 'number' && !isEnd(t)
    ? barToMark(m, t)
    : barToMark(m, barToSeconds(t, length, m.basis === 'seconds' ? m.seconds : 0));
