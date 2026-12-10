import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {compileWorkspace, validateWorkspace} from '../src/workspace.ts';
import {importWorkspaceXml} from '../src/importXml.ts';
import {cardIssues} from '../src/cardChecks.ts';
import {connectFlat, flatGraph, hkxId, transitionId} from '../src/graph/flat.ts';
import {pinRows} from '../src/graph/pinTargets.ts';
import {checker, needsChecker} from './local.mjs';

// A transition into its own HKX (runtime 1.1.8, 12-10): the runtime plays the clip again in a second state, so Open
// Animation Replacer picks the file again (a back power attack chained into a power attack pressed without a direction
// no longer keeps the back one). The editor writes it straight from the HKX to itself, not only through a condition card.
const XML = `<?xml version="1.0" encoding="utf-8"?>
<AnimationSet version="6" id="MyMoveset">
  <Start to="Power1" event="attackPowerStartInPlace"/>
  <Action id="Power1" clip="Animations\\MCO_powerattack1.hkx" attack="attackPowerStartInPlace">
    <Transition to="Power1" event="attackPowerStartInPlace" from="0.3"/>
  </Action>
</AnimationSet>`;
const errors = w => [...validateWorkspace(w), ...cardIssues(w)].filter(i => i.level === 'error');

test('a transition into its own HKX reads in, writes back unchanged and loads in the runtime', needsChecker, () => {
  const w = importWorkspaceXml(XML);
  assert.deepEqual(errors(w), []);
  const a = w.actions[0];
  assert.deepEqual(
    w.links.map(l => [l.from, l.to, l.mode, l.event]),
    [[a.uid, a.uid, 'event', 'attackPowerStartInPlace']]
  );
  const xml = compileWorkspace(w);
  assert.match(xml, /<Transition to="Power1" event="attackPowerStartInPlace" from="0.3"\/>/);
  assert.equal(compileWorkspace(importWorkspaceXml(xml)), xml);
  // The canvas draws it: HKX → its transition card → the same HKX.
  const g = flatGraph(w),
    card = transitionId(w.links[0].id),
    hkx = hkxId(w, a.uid);
  assert.ok(g.edges.some(e => e.source === hkx && e.target === card));
  assert.ok(g.edges.some(e => e.source === card && e.target === hkx));
  mkdirSync('tests/generated/self-link', {recursive: true});
  writeFileSync('tests/generated/self-link/MyMoveset.xml', xml);
  execFileSync(checker, ['tests/generated/self-link/MyMoveset.xml']);
});

test('an HKX dragged onto itself makes a transition into itself; its card offers the HKX itself', () => {
  const w = importWorkspaceXml(XML.replace(/\s*<Transition[^>]*\/>/, ''));
  assert.equal(w.links.length, 0);
  const a = w.actions[0],
    hkx = hkxId(w, a.uid);
  const n = connectFlat(w, hkx, hkx);
  assert.equal(n.links.length, 1);
  assert.deepEqual([n.links[0].from, n.links[0].to, n.links[0].mode], [a.uid, a.uid, 'input']);
  // A key transition: the key is chosen on its card; with one it compiles and stays the HKX's own.
  n.actions[0].config.inputs.find(i => i.id === n.links[0].input).key = 'G';
  assert.deepEqual(errors(n), []);
  assert.match(compileWorkspace(n), /<Transition to="Power1" key="G"/);
  // The transition card's destination list holds the HKX it leaves, chosen and not refused.
  const row = pinRows(n, flatGraph(n), transitionId(n.links[0].id)).find(r => r.pin === 'trigger'),
    own = row.targets.find(t => t.id === hkx);
  assert.ok(own && !own.disabled, JSON.stringify(own));
});

test('a transition card made by a drag goes clear of the cards drawn beside its HKX', () => {
  const w = importWorkspaceXml(XML.replace(/\s*<Transition[^>]*\/>/, ''));
  const hkx = hkxId(w, w.actions[0].uid),
    s = flatGraph(w).nodes.find(n => n.id === hkx).position;
  // The HKX card and two transition cards already in the column right of it (ADXP's Power1, 12-10).
  const occupied = [
    {x: s.x, y: s.y, w: 380, h: 495},
    {x: s.x + 444, y: s.y, w: 260, h: 164},
    {x: s.x + 444, y: s.y + 204, w: 260, h: 164},
  ];
  const n = connectFlat(w, hkx, hkx, undefined, occupied);
  const p = flatGraph(n).nodes.find(x => x.id === transitionId(n.links[0].id)).position,
    card = {...p, w: 260, h: 164};
  for (const o of occupied)
    assert.ok(
      card.x + card.w <= o.x || o.x + o.w <= card.x || card.y + card.h <= o.y || o.y + o.h <= card.y,
      JSON.stringify({card, o})
    );
  // Without the canvas's cards (a command from elsewhere): beside the HKX as before.
  const q = flatGraph(connectFlat(w, hkx, hkx)).nodes.find(x => x.id.startsWith('transition:')).position;
  assert.deepEqual(q, {x: s.x + 420, y: s.y + 90});
});

test('a condition card still may not connect to itself', () => {
  const w = importWorkspaceXml(`<?xml version="1.0" encoding="utf-8"?>
<AnimationSet version="6" id="MyMoveset">
  <Condition id="Pick"><Row to="Power1"><Check kind="graphVariable" variable="X" type="int" compare="eq" value="1"/></Row><False/></Condition>
  <Start to="Power1" event="attackPowerStartInPlace"/>
  <Action id="Power1" clip="Animations\\MCO_powerattack1.hkx"/>
</AnimationSet>`);
  const card = flatGraph(w).nodes.find(n => n.kind === 'conditionCard').id;
  assert.throws(() => connectFlat(w, card, card));
});
