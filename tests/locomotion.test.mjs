import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {compileWorkspace, emptyWorkspace, parseWorkspace, validateWorkspace} from '../src/workspace.ts';
import {importWorkspaceXml} from '../src/importXml.ts';
import {
  LADDER_SETS,
  LOCOMOTION_NODE,
  START_SETS,
  hasStart,
  isLocomotionFile,
  ladderSets,
  missingFeet,
  oddLengths,
  offeredSets,
  playsAlone,
  removeLocomotion,
  setApplies,
  setExcept,
  setGait,
  setStart,
  setTreeUse,
  startBlend,
  startBlocked,
  startFiles,
  treeFiles,
} from '../src/locomotion.ts';
import {assets as packageAssets, request as packageRequest, selectAsset, xmlName, xmlSavePath} from '../src/package.ts';
import {assetLibrary, modXmlPath} from '../src/assets.ts';
import {connectXmlAssets} from '../src/importAssets.ts';
import {flatGraph} from '../src/graph/flat.ts';
import {checker, needsChecker} from './local.mjs';

// The locomotion (runtime 1.0.9 <Locomotion>): read, written and checked as the runtime does.
const WALK = `<?xml version="1.0" encoding="utf-8"?>
<AnimationSet version="6" id="WalkRun">
  <Locomotion>
    <Tree weapon="2HW" use="own"/>
    <Except set="Sneak"/>
    <Except set="BlockSneak"/>
  </Locomotion>
</AnimationSet>
`;
const BOTH = '<Walk speed="120"/><Run speed="320"/>';
const errors = w => validateWorkspace(w).filter(i => i.level === 'error');
const locomotionLines = text =>
  text
    .split('\n')
    .map(l => l.trim())
    .filter(l => /^<\/?(Locomotion|Tree|Except)\b/.test(l));
const check = (name, xml) => {
  mkdirSync('tests/generated/locomotion', {recursive: true});
  writeFileSync(`tests/generated/locomotion/${name}.xml`, xml);
  execFileSync(checker, [`tests/generated/locomotion/${name}.xml`]);
};

test('a locomotion-only file reads in, writes back unchanged and is what the runtime loads', needsChecker, () => {
  const w = importWorkspaceXml(WALK);
  assert.deepEqual(w.locomotion, {trees: {'2HW': 'own'}, except: ['Sneak', 'BlockSneak']});
  assert.deepEqual(errors(w), []);
  const xml = compileWorkspace(w);
  assert.deepEqual(locomotionLines(xml), locomotionLines(WALK));
  check('WalkRun', xml);
  // The project file keeps it too.
  assert.deepEqual(parseWorkspace(JSON.stringify(w)).locomotion, w.locomotion);
});

test('the installed walk/run file round-trips', {skip: !existsSync('../LocomotionRework/Locomotion.xml')}, () => {
  const text = readFileSync('../LocomotionRework/Locomotion.xml', 'utf8');
  const w = importWorkspaceXml(text);
  assert.deepEqual(errors(w), []);
  assert.deepEqual(importWorkspaceXml(compileWorkspace(w)).locomotion, w.locomotion);
});

test('an empty declaration is every set, and is written', needsChecker, () => {
  const w = importWorkspaceXml('<AnimationSet version="6" id="X"><Locomotion/></AnimationSet>');
  assert.deepEqual(w.locomotion, {});
  assert.deepEqual(errors(w), []);
  // Every vanilla set; an own tree's sets are not in the game without the tree.
  assert.deepEqual(ladderSets(w.locomotion), offeredSets(w.locomotion));
  assert.equal(offeredSets(w.locomotion).length, LADDER_SETS.length - 4);
  assert.ok(
    !setApplies(w.locomotion, '2HW') && !setApplies(w.locomotion, 'BlockH2H') && setApplies(w.locomotion, 'Bow')
  );
  const xml = compileWorkspace(w);
  assert.match(xml, /<Locomotion\s*\/>/);
  check('Empty', xml);
  // No declaration: nothing applies and nothing is written.
  assert.ok(!setApplies(undefined, 'Bow') && ladderSets(undefined).length === 0);
});

test('what the runtime refuses is refused on import, with its message', () => {
  const file = body => `<AnimationSet version="6" id="X"><Locomotion>${body}</Locomotion></AnimationSet>`;
  const refused = [
    [file('<Except set="2HX"/>'), /set은/],
    [file('<Except/>'), /set: 필수 값/],
    [file('<Except set="Bow" direction="left"/>'), /지원하지 않는 속성/],
    [file('<Except set="Bow"/><Except set="Bow"/>'), /같은 set을 두 번/],
    // The earlier formats are not read.
    [file('<Ladder set="1HM" direction="left" walkUntil="100" runFrom="300"/>'), /지원하지 않는/],
    [file('').replace('<Locomotion>', '<Locomotion smoothing="0.1">'), /지원하지 않는 속성/],
    [file('').replace('<Locomotion>', '<Locomotion runUpperBody="true">'), /지원하지 않는 속성/],
    [file('').replace('<Locomotion>', '<Locomotion axes="own">'), /지원하지 않는 속성/],
    // <Stance> went with the walk / run split (runtime 1.1.6).
    [file('<Stance side="right" walk="Animations\\bowdrawn_walk"/>'), /지원하지 않는/],
    // <Walk speed blend> (runtime 1.2.0): one, in range, nothing else.
    [file('<Walk blend="0.3"/>'), /speed: 필수 값/],
    [file('<Walk speed="0"/>'), /숫자 범위/],
    [file('<Walk speed="fast"/>'), /숫자 범위/],
    [file('<Walk speed="120" blend="3"/>'), /숫자 범위/],
    [file('<Walk speed="120" run="342"/>'), /지원하지 않는 속성/],
    [file('<Walk speed="120"/><Walk speed="110"/>'), /<Walk>는 하나만/],
    // <Run speed blend>: the same.
    [file('<Run blend="0.3"/>'), /speed: 필수 값/],
    [file('<Run speed="1001"/>'), /숫자 범위/],
    [file('<Run speed="320" walk="120"/>'), /지원하지 않는 속성/],
    [file('<Run speed="320"/><Run speed="320"/>'), /<Run>는 하나만/],
    // <Start set blend> (runtime 1.2.0): one a set, only a set the game has, with both gaits apart.
    [file(BOTH + '<Start blend="0.1"/>'), /set: 필수 값/],
    [file(BOTH + '<Start set="Sneak"/>'), /set은 1HM, 2HM, 2HW, H2H, Bow, CrossBow, Magic 중/],
    [file(BOTH + '<Start set="2HM" blend="3"/>'), /숫자 범위/],
    [file(BOTH + '<Start set="2HM" file="x"/>'), /지원하지 않는 속성/],
    [file(BOTH + '<Start set="2HM"/><Start set="2HM"/>'), /같은 set에 <Start>가 둘/],
    [file(BOTH + '<Start set="2HW"/>'), /전용 트리/],
    [file(BOTH + '<Tree weapon="2HW" use="2HM"/><Start set="2HW"/>'), /전용 트리/],
    [file(BOTH + '<Except set="Bow"/><Start set="Bow"/>'), /전용 트리/],
    [file('<Run speed="320"/><Start set="2HM"/>'), /<Walk>와 <Run>/],
    [file('<Start set="2HM"/>'), /<Walk>와 <Run>/],
    [file('<FootSync set="2HM"/>'), /지원하지 않는/], // left out of runtime 1.2.0
    [file('<Tree weapon="1HM" use="own"/>'), /weapon은/],
    [file('<Tree weapon="2HW" use="true"/>'), /use는/],
    [file('<Tree weapon="H2H" use="2HM"/>'), /weapon="2HW"에만/],
    [file('<Tree weapon="2HW"/>'), /use: 필수 값/],
    [file('<Tree weapon="2HW" use="own"/><Tree weapon="2HW" use="2HM"/>'), /같은 weapon/],
  ];
  for (const [xml, message] of refused) assert.throws(() => importWorkspaceXml(xml), message, xml);
  // A project file from the earlier format is not read either.
  const old = JSON.parse(JSON.stringify(importWorkspaceXml(WALK)));
  old.locomotion = {ladders: []};
  assert.throws(() => parseWorkspace(JSON.stringify(old)), /이동 선언 형식 오류/);
  old.locomotion = {stances: {right: {from: 25, full: 45, walk: 'Animations\\MyBow\\Walk'}}};
  assert.throws(() => parseWorkspace(JSON.stringify(old)), /이동 선언 형식 오류/);
});

for (const [gait, element, start] of [
  ['walk', 'Walk', 120],
  ['run', 'Run', 320],
])
  test(`<${element} speed blend>: read, written, edited and what the runtime loads`, needsChecker, () => {
    const w = importWorkspaceXml(
      WALK.replace('  </Locomotion>', `    <${element} speed="${start}"/>\n  </Locomotion>`)
    );
    assert.deepEqual(w.locomotion[gait], {speed: start, blend: 0.3}); // the runtime's blend when the file has none
    setGait(w, gait, {speed: 110.5});
    setGait(w, gait, {blend: 0});
    assert.deepEqual(errors(w), []);
    const xml = compileWorkspace(w);
    assert.ok(xml.indexOf(`<${element} speed="110.5" blend="0"/>`) > xml.indexOf('<Except set="BlockSneak"/>'), xml);
    assert.deepEqual(importWorkspaceXml(xml).locomotion, w.locomotion);
    assert.deepEqual(parseWorkspace(JSON.stringify(w)).locomotion, w.locomotion);
    assert.throws(() => parseWorkspace(JSON.stringify({...w, locomotion: {[gait]: {speed: 1}}})), /이동 선언 형식/);
    check(element, xml);
    const loaded = JSON.parse(
      execFileSync(checker, ['--json', `tests/generated/locomotion/${element}.xml`], {encoding: 'utf8'})
    );
    assert.deepEqual(loaded[gait], {speed: 110.5, blend: 0});
    setGait(w, gait, {speed: 0});
    assert.ok(errors(w).some(i => i.node === LOCOMOTION_NODE && /숫자 범위/.test(i.message)));
    setGait(w, gait, undefined);
    assert.equal(w.locomotion[gait], undefined);
    assert.ok(!compileWorkspace(w).includes(`<${element} `));
    setGait(w, gait, {});
    assert.deepEqual(w.locomotion[gait], {speed: start, blend: 0.3});
  });

test('<Walk> and <Run> together: each keeps its own values', needsChecker, () => {
  const both = '    <Run speed="320" blend="0.2"/>\n    <Walk speed="120" blend="0.3"/>\n  </Locomotion>';
  const w = importWorkspaceXml(WALK.replace('  </Locomotion>', both));
  assert.deepEqual(
    [w.locomotion.walk, w.locomotion.run],
    [
      {speed: 120, blend: 0.3},
      {speed: 320, blend: 0.2},
    ]
  );
  setGait(w, 'walk', {speed: 100});
  assert.equal(w.locomotion.run.speed, 320);
  const xml = compileWorkspace(w);
  assert.ok(xml.indexOf('<Walk speed="100"') < xml.indexOf('<Run speed="320" blend="0.2"/>'), xml);
  check('WalkAndRun', xml);
});

test('edits: a set left vanilla and covered again, the declaration removed', () => {
  const w = importWorkspaceXml(WALK);
  setExcept(w, 'Bow', true);
  setExcept(w, 'Bow', true);
  assert.deepEqual(w.locomotion.except, ['Bow', 'Sneak', 'BlockSneak']); // the runtime's set order, once each
  assert.ok(!setApplies(w.locomotion, 'Bow') && setApplies(w.locomotion, '2HW'));
  setExcept(w, 'Sneak', false);
  setExcept(w, 'BlockSneak', false);
  setExcept(w, 'Bow', false);
  assert.equal(w.locomotion.except, undefined);
  assert.ok(!compileWorkspace(w).includes('<Except'));
  removeLocomotion(w);
  assert.equal(w.locomotion, undefined);
});

test('the locomotion is one card on the canvas, there only when the project has it', () => {
  assert.ok(!flatGraph(emptyWorkspace()).nodes.some(n => n.kind === 'locomotion'));
  assert.ok(flatGraph(importWorkspaceXml(WALK)).nodes.some(n => n.kind === 'locomotion'));
});

// An own tree's files (<Tree use="own">): what the runtime looks for, their sources in the HKX library, the package.
const MOD = 'F:/Mods/Walk Run Split';
const source = clip => `${MOD}/meshes/actors/character/${clip}`.replaceAll('/', BACKSLASH);
const BACKSLASH = String.fromCharCode(92);

test('2HW files: the eighteen the runtime looks for, only with the own tree, each with its library source', () => {
  const w = importWorkspaceXml(WALK);
  const files = treeFiles(w, '2HW');
  assert.deepEqual(
    ['walk', 'run', 'strafe'].map(g => files.filter(f => f.group === g).length),
    [8, 8, 2]
  );
  assert.ok(files.every(f => /^Animations.2HW_(Walk|Run)\w+\.hkx$/.test(f.clip) && !f.localPath));
  assert.equal(files[0].name, '2HW_WalkForward.hkx');
  const picked = selectAsset(w, 'animations/2hw_runleft.HKX', source('Animations/2HW_RunLeft.hkx'));
  assert.equal(
    treeFiles(picked, '2HW').find(f => f.name === '2HW_RunLeft.hkx').localPath,
    source('Animations/2HW_RunLeft.hkx')
  );
  // The HKX library shows it as the ladder card's file.
  assert.deepEqual(assetLibrary(picked).find(e => e.name === '2hw_runleft.HKX').users, [LOCOMOTION_NODE]);
  assert.deepEqual(treeFiles(picked, 'H2H'), []); // unarmed has no tree of its own here
  setTreeUse(picked, '2HW', '2HM');
  assert.deepEqual(treeFiles(picked, '2HW'), []);
  assert.deepEqual(assetLibrary(picked)[0].users, []);
  assert.ok(isLocomotionFile('Animations/2HW_RunStrafeLeft.hkx') && isLocomotionFile('animations/h2h_walkleft.hkx'));
  assert.ok(!isLocomotionFile('Animations/2HM_RunLeft.hkx') && !isLocomotionFile('Animations/1HM_RunLeft.hkx'));
});

test('2HW files: the mod package copies the ones with a source and is not held back by the others', () => {
  let w = importWorkspaceXml(WALK);
  assert.deepEqual(packageAssets(w), []);
  w = selectAsset(w, 'Animations\\2HW_WalkForward.hkx', source('Animations/2HW_WalkForward.hkx'));
  assert.deepEqual(packageAssets(w), [
    {
      clip: 'Animations\\2HW_WalkForward.hkx',
      actorRoots: ['meshes/actors/character'],
      paths: [source('Animations/2HW_WalkForward.hkx')],
      mode: 'copy',
      dependency: '',
      expectedSha256: '',
    },
  ]);
  setTreeUse(w, '2HW', undefined);
  assert.deepEqual(packageAssets(w), []);
});

test('2HW files: an XML opened from its mod folder finds the files the mod holds', async () => {
  const w = importWorkspaceXml(WALK);
  const held = ['Animations/2HW_WalkLeft.hkx', 'Animations/2HW_RunLeft.hkx'].map(source);
  const resolve = async paths =>
    paths.map(path => {
      const at = held.find(h => h.toLowerCase() === path.toLowerCase());
      return {path, clip: at ? path.slice(path.toLowerCase().indexOf('animations')) : '', error: at ? '' : 'none'};
    });
  const xml = `${MOD}/SKSE/Plugins/AnimationInjector/WalkRun/WalkRun.xml`.replaceAll('/', BACKSLASH);
  const result = await connectXmlAssets(w, xml, resolve);
  assert.equal(result.connected, 2);
  assert.equal(result.missing, 0); // a 2HW file the mod does not hold is not a missing source
  assert.deepEqual(
    treeFiles(result.workspace, '2HW')
      .filter(f => f.localPath)
      .map(f => f.name),
    ['2HW_WalkLeft.hkx', '2HW_RunLeft.hkx']
  );
});

test('2HW files: both foot annotations must be in the file', () => {
  const notes = (...names) => names.map(text => ({text}));
  assert.deepEqual(missingFeet(notes('FootLeft', 'footright', 'weaponSwing')), []);
  assert.deepEqual(missingFeet(notes('FootLeft', 'FootRightish')), ['FootRight']);
  assert.deepEqual(missingFeet(notes('SoundPlay|FootLeft')), ['FootLeft', 'FootRight']);
  assert.deepEqual(missingFeet([]), ['FootLeft', 'FootRight']);
});

test('a file plays alone only with the whole annotation of its own gait, ignoring case', () => {
  const notes = (...names) => names.map(text => ({text}));
  assert.ok(playsAlone('walk', notes('FootLeft', 'ai_walksplit')));
  assert.ok(playsAlone('run', notes('FootLeft', 'AI_RunSplit')));
  assert.ok(!playsAlone('run', notes('FootLeft', 'AI_WalkSplit')));
  assert.ok(!playsAlone('walk', notes('FootLeft', 'AI_WalkSplit|1', 'AI_WalkSplitX')));
});

// <Start set blend>: the sets that begin to move with a start file.
const STARTS = WALK.replace(
  '  </Locomotion>',
  `${BOTH}<Start set="CrossBow"/><Start set="2HW" blend="0.25"/></Locomotion>`
);
const loadedAs = name =>
  JSON.parse(execFileSync(checker, ['--json', `tests/generated/locomotion/${name}.xml`], {encoding: 'utf8'}));

test('<Start set blend>: read, written, edited and what the runtime loads', needsChecker, () => {
  const w = importWorkspaceXml(STARTS);
  assert.deepEqual(w.locomotion.starts, {CrossBow: 0.1, '2HW': 0.25}); // the runtime's blend when the file has none
  assert.deepEqual(errors(w), []);
  const xml = compileWorkspace(w);
  const at = ['<Run ', '<Start set="2HW" blend="0.25"/>', '<Start set="CrossBow" blend="0.1"/>'].map(s =>
    xml.indexOf(s)
  );
  assert.ok(at[0] > 0 && at[0] < at[1] && at[1] < at[2], xml);
  assert.deepEqual(importWorkspaceXml(xml).locomotion, w.locomotion);
  assert.deepEqual(parseWorkspace(JSON.stringify(w)).locomotion, w.locomotion);
  for (const starts of [{Sneak: 0.1}, {'2HM': '0.1'}, 1])
    assert.throws(
      () => parseWorkspace(JSON.stringify({...w, locomotion: {...w.locomotion, starts}})),
      /이동 선언 형식/
    );
  check('Starts', xml);
  assert.deepEqual(loadedAs('Starts').starts, {'2HW': 0.25, CrossBow: 0.1});
  setStart(w, '2HW', undefined);
  setStart(w, 'CrossBow', 3);
  assert.ok(errors(w).some(i => i.node === LOCOMOTION_NODE && /숫자 범위/.test(i.message)));
  setStart(w, 'CrossBow', undefined);
  assert.equal(w.locomotion.starts, undefined);
  assert.ok(!compileWorkspace(w).includes('<Start '));
});

test('<Start>: whatever is turned off under it, what is written loads, and it comes back', needsChecker, () => {
  const w = importWorkspaceXml(STARTS);
  for (const s of START_SETS) if (s !== 'H2H') setStart(w, s, 0.2);
  const all = structuredClone(w.locomotion);
  const states = [
    ['NoWalk', l => setGait(l, 'walk', undefined), [], 'gaits', l => setGait(l, 'walk', {})],
    ['NoRun', l => setGait(l, 'run', undefined), [], 'gaits', l => setGait(l, 'run', {})],
    [
      'NoBow',
      l => setExcept(l, 'Bow', true),
      ['1HM', '2HM', '2HW', 'CrossBow', 'Magic'],
      undefined,
      l => setExcept(l, 'Bow', false),
    ],
    [
      'NoTree',
      l => setTreeUse(l, '2HW', undefined),
      ['1HM', '2HM', 'Bow', 'CrossBow', 'Magic'],
      undefined,
      l => setTreeUse(l, '2HW', 'own'),
    ],
  ];
  for (const [name, off, left, blocked, on] of states) {
    off(w);
    assert.equal(startBlocked(w.locomotion, '2HM'), blocked, name);
    assert.deepEqual(
      START_SETS.filter(s => startBlend(w.locomotion, s) !== undefined),
      left
    );
    assert.deepEqual(errors(w), [], name);
    check('Starts' + name, compileWorkspace(w));
    assert.deepEqual(Object.keys(loadedAs('Starts' + name).starts ?? {}).sort(), left.toSorted(), name);
    on(w);
    assert.deepEqual(w.locomotion, all, name);
  }
  // The runtime takes no <Start> where the editor gives none, and every one the editor offers.
  for (const s of LADDER_SETS) {
    const one = `<AnimationSet version="6" id="X"><Locomotion><Tree weapon="2HW" use="own"/><Tree weapon="H2H" use="own"/>${BOTH}<Start set="${s}"/></Locomotion></AnimationSet>`;
    if (START_SETS.includes(s)) check('StartSet', one);
    else assert.throws(() => check('StartSet', one), s);
  }
});

test('start files: the sixteen of a set, in the library, the package and an opened mod, only while played', async () => {
  const w = importWorkspaceXml(STARTS);
  const files = startFiles(w, 'CrossBow');
  assert.deepEqual(
    ['walk', 'run'].map(g => files.filter(f => f.group === g).length),
    [8, 8]
  );
  assert.ok(files.every(f => /^Animations.DLC01.CrossBow_(Walk|Run)Start\w+\.hkx$/.test(f.clip) && !f.localPath));
  assert.deepEqual(startFiles(w, '2HM'), []); // not turned on
  assert.equal(startFiles(importWorkspaceXml(STARTS), '2HW')[0].name, '2HW_WalkStartForward.hkx');
  assert.ok(isLocomotionFile('animations/mag_runstartleft.HKX'));
  const clip = 'Animations\\DLC01\\CrossBow_RunStartLeft.hkx';
  const picked = selectAsset(w, clip, source(clip));
  assert.deepEqual(assetLibrary(picked).find(e => e.clip === clip).users, [LOCOMOTION_NODE]);
  assert.deepEqual(
    packageAssets(picked).map(a => [a.clip, a.actorRoots[0]]),
    [[clip, 'meshes/actors/character']]
  );
  setGait(picked, 'walk', undefined);
  assert.deepEqual(packageAssets(picked), []);
  const held = source(clip);
  const resolve = async paths =>
    paths.map(path => {
      const same = path.toLowerCase() === held.toLowerCase();
      return {path, clip: same ? clip : '', error: same ? '' : 'none'};
    });
  const xml = `${MOD}/SKSE/Plugins/AnimationInjector/Locomotion/Locomotion.xml`.replaceAll('/', BACKSLASH);
  const result = await connectXmlAssets(importWorkspaceXml(STARTS), xml, resolve);
  assert.deepEqual([result.connected, result.missing], [1, 0]);
  assert.equal(startFiles(result.workspace, 'CrossBow').find(f => f.localPath).clip, clip);
});

test('start files: the annotation of a cycle file, and a length unlike the other files of the gait', () => {
  const notes = (...names) => names.map(text => ({text}));
  assert.ok(hasStart('walk', notes('ai_walkstart')) && !hasStart('run', notes('AI_WalkStart', 'AI_RunStartX')));
  const of = (group, ...lengths) => lengths.map((n, i) => [{group, i}, n]);
  const odd = files => [...oddLengths(new Map(files))].map(f => f.group + f.i);
  assert.deepEqual(odd([]), []);
  // Walks and runs each against their own.
  assert.deepEqual(odd([...of('walk', 0.7, 0.7, 0.8, 0.7001), ...of('run', 0.5, 0.5)]), ['walk2']);
  assert.deepEqual(odd(of('run', 0.4, 0.5, 0.5)), ['run0']);
});

test('unarmed with a tree of its own: its sets, its files, what the runtime loads', needsChecker, () => {
  const w = importWorkspaceXml(WALK);
  assert.ok(!offeredSets(w.locomotion).includes('H2H') && offeredSets(w.locomotion).includes('2HW'));
  setTreeUse(w, 'H2H', 'own');
  assert.deepEqual(w.locomotion.trees, {'2HW': 'own', H2H: 'own'});
  assert.ok(setApplies(w.locomotion, 'H2H') && setApplies(w.locomotion, 'BlockH2H'));
  const files = treeFiles(w, 'H2H');
  assert.equal(files.length, 18);
  assert.ok(files.every(f => /^Animations.H2H_(Walk|Run)\w+\.hkx$/.test(f.clip)));
  assert.deepEqual(errors(w), []);
  const xml = compileWorkspace(w);
  assert.ok(xml.includes('<Tree weapon="2HW" use="own"/>') && xml.includes('<Tree weapon="H2H" use="own"/>'));
  check('Unarmed', xml);
  assert.deepEqual(importWorkspaceXml(xml).locomotion, w.locomotion);
  assert.deepEqual(parseWorkspace(JSON.stringify(w)).locomotion, w.locomotion);
  // Back to the one-handed tree: the files and the sets go; an exception of theirs stays for when the tree returns.
  setExcept(w, 'BlockH2H', true);
  setTreeUse(w, 'H2H', undefined);
  assert.deepEqual(w.locomotion.trees, {'2HW': 'own'});
  assert.deepEqual(treeFiles(w, 'H2H'), []);
  assert.ok(!setApplies(w.locomotion, 'H2H') && w.locomotion.except.includes('BlockH2H'));
  assert.deepEqual(errors(w), []);
  setTreeUse(w, 'H2H', 'own');
  assert.ok(setApplies(w.locomotion, 'H2H') && !setApplies(w.locomotion, 'BlockH2H'));
  setTreeUse(w, 'H2H', undefined);
  assert.throws(() => setTreeUse(w, 'H2H', '2HM'), /weapon="2HW"에만/);
});

test("a locomotion project is the game's one locomotion file, apart from actions", () => {
  let w = importWorkspaceXml(WALK);
  w.packaging.folder = 'Walk Run Split';
  // Its XML is Locomotion/Locomotion.xml, whatever the mod is called.
  assert.equal(xmlName(w), 'Locomotion');
  assert.equal(xmlSavePath(xmlName(w)), 'Locomotion.xml');
  assert.equal(packageRequest(w).locomotion, true);
  w = selectAsset(w, 'Animations\\2HW_WalkForward.hkx', source('Animations/2HW_WalkForward.hkx'));
  assert.equal(
    modXmlPath(w),
    `${MOD}/SKSE/Plugins/AnimationInjector/Locomotion/Locomotion.xml`.replaceAll('/', BACKSLASH)
  );
  // A project without a locomotion keeps its own name.
  const plain = emptyWorkspace();
  plain.packaging.folder = 'My Mod';
  assert.equal(xmlName(plain), 'My Mod');
  // A locomotion beside an event registry (or actions) is refused: the locomotion file holds nothing else.
  assert.deepEqual(errors(w), []);
  w.eventRegistry = [{id: 'e1', name: 'MyEvent', functions: []}];
  assert.ok(errors(w).some(e => /Locomotion\.xml 한 파일에만/.test(e.message)));
});
