// Transitions for the tests, made in one call with both ends (the editor makes them pin by pin, graph/flat.ts
// addTransition and the details' edits).
import type {Workspace, Link} from '../../src/workspace.ts';
import {uid} from '../../src/workspace.ts';
import {newLinkWindow, type Input} from '../../src/model.ts';
import {sourceWindow, setSourceWindow} from '../../src/graph/clipWindows.ts';

export function addLink(w: Workspace, from: string, to: string): Link {
  const a = w.actions.find(a => a.uid === from)!,
    b = w.actions.find(a => a.uid === to)!;
  return {
    id: uid(
      'link',
      w.links.map(l => l.id)
    ),
    from,
    to,
    partnerTo: '',
    mode: 'event',
    input: '',
    event: '',
    window: false,
    ...newLinkWindow(),
    position: {x: (a.position.x + b.position.x) / 2 + 220, y: (a.position.y + b.position.y) / 2 + 90},
  };
}
/** A transition started by a key (a binding added to its source) or by an event. */
export function playbackLink(w: Workspace, from: string, to: string, trigger: Input | {event: string}) {
  const n = structuredClone(w),
    a = n.actions.find(a => a.uid === from)!,
    link = addLink(n, from, to);
  n.links.push(link);
  if ('event' in trigger) {
    link.event = trigger.event;
    return {workspace: n};
  }
  const id = uid(
    'input',
    a.config.inputs.map(i => i.id)
  );
  a.config.inputs.push({...structuredClone(trigger), id});
  const value = sourceWindow(a, a.config.entry).value;
  // An ordinary HKX shares one detection window across its key transitions (graph/playback.ts sourceLinks).
  if (!a.pair) Object.assign(a, setSourceWindow(a, a.config.entry, value));
  Object.assign(link, {mode: 'input', input: id, window: true, ...structuredClone(value)});
  return {workspace: n};
}
