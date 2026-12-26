import test from 'node:test';
import assert from 'node:assert/strict';
import {requiredRuntime, runtimeOfXml} from '../src/requiredRuntime.ts';
import {addAction, compileWorkspace, emptyWorkspace} from '../src/workspace.ts';
import {parseXml} from '../src/xml.ts';

const of = body => runtimeOfXml(parseXml(`<AnimationSet version="6" id="A">${body}</AnimationSet>`));
const action = (attrs = '', body = '') => `<Action id="A" clip="Animations\\a.hkx"${attrs}>${body}</Action>`;
const start = (attrs, check = '') => `<Start to="A" ${attrs}>${check}</Start>${action()}`;
const event = body => `<EventRegistry><Event name="E">${body}</Event></EventRegistry>`;

// Each version is the one whose parser first accepted the line (the released versions' own checkers, 2026-12-18).
const cases = [
  ['1.0.0', action(' view="first" air="both" loop="true"', '<Transition to="A" key="F" on="release"/>')],
  ['1.0.0', start('key="F" cooldown="2" press="tap"', '<Check kind="actorStatus" option="sneaking"/>')],
  ['1.0.0', start('key="F"', '<Check kind="distance" compare="le" value="150"/>')],
  ['1.0.0', event('<Do op="iframeOn" duration="1"/><Do op="sound" file="sound\\fx\\a.wav"/>')],
  ['1.0.3', action(' rig="wolf"')],
  ['1.0.4', start('key="F"', '<Check kind="recentEvent" events="attackStop" within="0.5"/>')],
  ['1.0.4', start('key="F"', '<Check kind="actorStatus" option="sneaking,attacking"/>')],
  ['1.0.8', action(' otherView="switch"')],
  ['1.0.8', '<Pair id="P" clip="Animations\\p.hkx" view="both"/>'],
  ['1.0.8', action('', '<Transition to="A" key="F" press="hold"/>')],
  ['1.0.8', action('', '<Transition key="F" end="true"/>')],
  ['1.0.9', action(' body="upper" facing="camera"')],
  ['1.0.9', action(' signal="Dodge"')],
  ['1.0.9', event('<Do op="gripHold" hand="right"/>')],
  ['1.0.9', start('key="F"', '<Check kind="foot" option="left"/>')],
  ['1.0.9', '<Locomotion/>'],
  ['1.0.9', start('event="AI_Turn_RightToLeft"')],
  ['1.1.0', action(' optional="true"')],
  ['1.1.0', start('combat="npc"')],
  ['1.1.0', action('', '<Transition to="A" on="npc"/>')],
  ['1.1.0', action('', '<Transition to="A" key="F" cooldown="3"/>')],
  ['1.1.0', action('', '<Transition to="A" key="F" from="0.5" bufferFrom="0.2"/>')],
  ['1.1.0', start('key="F"', '<Check kind="graphVariable" variable="V" type="int" compare="eq" value="2"/>')],
  ['1.1.0', start('key="F"', '<Check kind="distance" measure="reach" compare="le" value="20"/>')],
  ['1.1.0', event('<Do op="attackDataOn" name="attackStart"/>')],
  ['1.1.0', action('', '<Do at="0.1" op="animEvent" name="X"/>')],
  ['1.1.0', event('<Do op="shake" strength="1"/>')],
  ['1.1.0', '<VariableRegistry><Variable name="V" type="int" source="moveInput"/></VariableRegistry>'],
  ['1.1.0', Array.from({length: 257}, (_, i) => `<Action id="A${i}" clip="Animations\\a.hkx"/>`).join('')],
  ['1.1.1', action(' body="lower"')],
  ['1.1.7', action(' speed="V" speedStart="1.2"')],
  ['1.1.8', start('key="F"', '<Check kind="held" control="rightAttack"/>')],
  ['1.1.8', action('', '<Transition to="A" key="F" from="end-0.5"/>')],
  ['1.1.9', action(' signal="Staggered"')],
  ['1.2.0', action(' aimPitch="30"')],
  ['1.2.0', event('<Do op="graphSet" name="V" value="1"/>')],
  ['1.2.0', '<VariableRegistry><Variable name="V" type="int" source="foot"/></VariableRegistry>'],
  ['1.2.0', '<Locomotion><Walk speed="120" blend="0.3"/></Locomotion>'],
  ['1.2.0', '<Locomotion><Run speed="320" blend="0.3"/></Locomotion>'],
  ['1.2.0', '<Locomotion><Walk speed="120"/><Run speed="320"/><Start set="2HM"/></Locomotion>'],
  ['1.2.4', action('', '<Do at="0" op="guardOn"/>')],
  ['1.2.4', event('<Do op="guardOff"/>')],
];
test('each feature needs the runtime that added it', () => {
  for (const [version, body] of cases) assert.equal(of(body), version, body.slice(0, 160));
});
test('the newest feature of a project decides', () => {
  assert.equal(of(action(' rig="wolf"') + event('<Do op="graphSet" name="V" value="1"/>')), '1.2.0');
  // An action's own values are numbers beside the registry, not in it.
  const values = '<EventValues><Event name="E"><Do op="shake" strength="1"/></Event></EventValues>';
  assert.equal(of(event('<Do op="shake"/>') + action('', values)), '1.0.0');
});
test('a project is judged while it still has errors', () => {
  const w = emptyWorkspace();
  addAction(w);
  assert.throws(() => compileWorkspace(w));
  assert.equal(requiredRuntime(w), '1.0.0');
  w.locomotion = {};
  assert.equal(requiredRuntime(w), '1.0.9');
  w.locomotion = {walk: {speed: 120, blend: 0.3}};
  assert.equal(requiredRuntime(w), '1.2.0');
});
export {cases};
