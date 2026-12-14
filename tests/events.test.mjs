import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyWorkspace, addAction, parseWorkspace, compileWorkspace} from '../src/workspace.ts';
import {captureGraph} from '../src/graph/document.ts';
import {mark} from '../src/model.ts';
import {newStart} from '../src/cards.ts';
import {markerNames} from '../src/ui/details/markerCatalog.ts';
import {addEventRow, eventUses, removeEventRow, renameEvent} from '../src/eventRegistry.ts';

test('events can be added without actions, saved as graph source, renamed and deleted', () => {
  let w = addEventRow(emptyWorkspace(), 'ComboOpen');
  assert.equal(w.actions.length, 0);
  w = parseWorkspace(JSON.stringify(captureGraph(w)));
  assert.deepEqual(markerNames(w), ['ComboOpen']);
  assert.equal(eventUses(w).get('comboopen'), undefined);
  w = renameEvent(w, 'ComboOpen', 'WindowOpen');
  assert.deepEqual(markerNames(w), ['WindowOpen']);
  assert.deepEqual(markerNames(removeEventRow(w, w.eventRegistry[0].id)), []);
  assert.throws(() => addEventRow(w, 'WindowOpen'));
  assert.throws(() => addEventRow(w, 'bad|name'));
  assert.throws(() =>
    parseWorkspace(JSON.stringify({...emptyWorkspace(), eventRegistry: [{id: 'e', name: 'A', functions: [], x: 1}]}))
  );
});
test('rename includes start cards going nowhere, detection windows and saved action variants', () => {
  let w = emptyWorkspace();
  const a = addAction(w);
  a.config.steps[0].clip = 'Animations/Test.hkx';
  w.actions.push(a);
  const event = {...mark(), basis: 'event', event: 'ComboOpen', fallback: false};
  a.clipWindows = {[a.config.steps[0].id]: {open: structuredClone(event), close: mark(0, 'end'), buffered: true}};
  a.variants.single = structuredClone(a);
  delete a.variants.single.variants;
  // A start card that goes nowhere yet.
  w.starts.push({...newStart(w, {x: 100, y: 100}, 'event'), event: 'ComboOpen'});
  assert.ok(
    eventUses(w)
      .get('comboopen')
      .some(u => u.label.includes('시작 트리거'))
  );
  w = addEventRow(w, 'ComboOpen');
  assert.throws(() => removeEventRow(w, w.eventRegistry[0].id), /용도/);
  w = renameEvent(w, 'ComboOpen', 'WindowOpen');
  assert.ok(!markerNames(w).includes('ComboOpen'));
  assert.equal(w.starts[0].event, 'WindowOpen');
  const step = a.config.steps[0].id;
  assert.equal(w.actions[0].clipWindows[step].open.event, 'WindowOpen');
  assert.equal(w.actions[0].variants.single.clipWindows[step].open.event, 'WindowOpen');
  // The renamed event is used by actual XML, rather than only by the catalog.
  w.starts[0].to = {action: a.uid};
  w.actions[0].variants = {};
  const xml = compileWorkspace(w);
  assert.match(xml, /<Start to="[^"]+" event="WindowOpen"/);
  assert.ok(!xml.includes('ComboOpen'));
  const restored = parseWorkspace(JSON.stringify(captureGraph(w)));
  assert.equal(restored.actions[0].clipWindows[step].open.event, 'WindowOpen');
});
