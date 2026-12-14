import type {Workspace} from '../workspace.ts';
import {sourceWindow} from './clipWindows.ts';

/** Whether a key transition takes its source HKX's shared detection window (unless it keeps its own). */
export function sharesSourceWindow(w: Workspace, l: Workspace['links'][number]) {
  const a = w.actions.find(a => a.uid === l.from);
  return !!a?.nodeAuthored && !a.pair && a.config.steps.length === 1 && l.mode === 'input';
}
export function sourceLinks(w: Workspace): Workspace {
  return {
    ...w,
    links: w.links.map(l => {
      const a = w.actions.find(a => a.uid === l.from);
      return a && sharesSourceWindow(w, l) && !l.ownWindow
        ? {...l, window: true, ...structuredClone(sourceWindow(a, a.config.entry).value)}
        : l;
    }),
  };
}
