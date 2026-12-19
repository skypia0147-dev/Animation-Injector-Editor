import {useContext, useEffect, useState} from 'react';
import type {ReactNode} from 'react';
import type {Workspace} from '../workspace.ts';
import {
  GAITS,
  GAIT_BLEND,
  GAIT_NAMES,
  GAIT_SPEED,
  LOCOMOTION_FEATURES,
  START_BLEND,
  TREE_KINDS,
  isBlockSet,
  hasStart,
  isStartSet,
  ladderSets,
  missingFeet,
  oddLengths,
  offeredSets,
  playsAlone,
  removeLocomotion,
  setApplies,
  setExcept,
  setLabel,
  setGait,
  setStart,
  setTreeUse,
  startBlend,
  startBlocked,
  startFiles,
  treeFiles,
  treeUse,
  treeWeaponOf,
  type Gait,
  type GaitSplit,
  type LadderSet,
  type Locomotion,
  type StartFile,
  type StartSet,
  type TreeFile,
  type TreeUse,
  type TreeWeapon,
} from '../locomotion.ts';
import {ChecklistContext} from './ChecklistCard.tsx';
import {DetailRow} from '../ui/details/DetailRow.tsx';
import {NumberInput} from '../ui/details/NumberInput.tsx';
import {tr} from '../i18n/korean.ts';
import {errorText} from '../errorText.ts';
import {assetKey, selectAsset} from '../package.ts';
import {clipDurations, clipKey, useClipAnnotations} from './annotations.ts';
import * as io from '../io.ts';
import './registry.css';
import {keepCardKeys} from './cardKeys.ts';

// The graph renders only on-screen nodes: a ladder card brought into view mounts after the request, so a request
// stays for two seconds (as the registry's).
let pending = {set: '', time: 0};
/** Brings the ladder card into view and selects it; with a set, also opens that set's rows. */
export const showLocomotion = (set = '') => {
  pending = {set, time: Date.now()};
  window.dispatchEvent(new CustomEvent('ai-locomotion-flash', {detail: set}));
};

type Filter = 'all' | 'move' | 'block';

/** The locomotion card (docs/mockup-locomotion-follow: the event registry card's form): how the two weapon kinds with
 *  a borrowed tree move, and one line per weapon state with its check (off = <Except set>). A weapon's own set opens
 *  to its dedicated files, and a set with its weapon out to its start files (docs/mockup-start). */
export function LocomotionBody() {
  const {w, edit} = useContext(ChecklistContext)!;
  const l = w.locomotion;
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState<Filter>('all'),
    [open, setOpen] = useState<Set<string>>(new Set()),
    [error, setError] = useState('');
  // Only the locomotion object changes; the rest of the workspace is shared.
  const change = (fn: (w: {locomotion?: Locomotion}) => void) => {
    try {
      edit((w: Workspace) => {
        const next = {...w, locomotion: w.locomotion && structuredClone(w.locomotion)};
        fn(next);
        if (!next.locomotion) delete next.locomotion;
        return next;
      });
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  };
  useEffect(() => {
    const reveal = (set: string) => {
      if (!set) return;
      setFilter('all');
      setQuery('');
      setOpen(s => new Set(s).add(set));
    };
    const listener = (e: Event) => reveal((e as CustomEvent<string>).detail);
    if (Date.now() - pending.time < 2000) reveal(pending.set);
    window.addEventListener('ai-locomotion-flash', listener);
    return () => window.removeEventListener('ai-locomotion-flash', listener);
  }, []);
  const offered = offeredSets(l);
  const applied = ladderSets(l);
  const shown = offered.filter(
    s =>
      (filter === 'all' || (filter === 'block') === isBlockSet(s)) &&
      (!query || `${s} ${setLabel(s)}`.toLowerCase().includes(query.toLowerCase()))
  );
  const files = (['2HW', 'H2H'] as const).flatMap(weapon => treeFiles(w, weapon)).filter(f => f.localPath).length;
  const toggle = (s: string) =>
    setOpen(o => {
      const next = new Set(o);
      if (next.has(s)) next.delete(s);
      else next.add(s);
      return next;
    });
  return (
    <>
      <div className="card-start nodrag via">
        <span>
          {tr('전역')} · {tr('연결 없음')} · {tr('적용')} <b className="fn">{applied.length}</b> / {offered.length} ·{' '}
          {tr('전용 파일')} <b>{files}</b>
        </span>
      </div>
      <div
        className="checklist-body registry-body nodrag nopan"
        onDoubleClick={e => e.stopPropagation()}
        onKeyDown={keepCardKeys}
        onContextMenu={e => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <div className="registry-tools">
          <input
            aria-label={tr('세트 검색')}
            placeholder={tr('세트 검색')}
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
          <select aria-label={tr('세트 거르기')} value={filter} onChange={e => setFilter(e.target.value as Filter)}>
            <option value="all">{tr('전체')}</option>
            <option value="move">{tr('이동')}</option>
            <option value="block">{tr('막기')}</option>
          </select>
        </div>
        <section className="checklist-section">
          <div className="checklist-section-title">
            <span
              className="help-tip-target"
              title={tr(
                '게임은 이동 선언을 SKSE/Plugins/AnimationInjector/Locomotion/Locomotion.xml 한 파일에서만 읽습니다. 여러 모드가 이 파일을 넣으면 모드 관리자에서 우선순위가 높은 모드의 파일 하나가 통째로 쓰입니다. 걷기와 달리기를 섞는 방식은 아래 「걷기」와 「달리기」에서 정합니다.'
              )}
            >
              <span className="help-tip-label">{tr('설정')}</span>
            </span>
          </div>
          <div className="registry-rows">
            <DetailRow
              label={tr('2HW 이동')}
              hint={tr(
                '양손 도끼·망치의 이동입니다. 2HM과 같게: 대검 이동을 그대로 씁니다. 2HW 전용 트리: 2HW_*.hkx 파일로 만든 2HM 구조의 트리를 씁니다(막기 이동 포함).'
              )}
            >
              <select
                aria-label={tr('2HW 이동')}
                value={treeUse(l, '2HW') ?? ''}
                onChange={e => change(w => setTreeUse(w, '2HW', (e.target.value || undefined) as TreeUse | undefined))}
              >
                <option value="">{tr('바닐라')}</option>
                <option value="2HM">{tr('2HM과 같게')}</option>
                <option value="own">{tr('2HW 전용 트리')}</option>
              </select>
            </DetailRow>
            <DetailRow
              label={tr('맨손 이동')}
              hint={tr(
                '맨손의 이동입니다. 1HM과 같게: 바닐라처럼 한손 무기와 같은 이동을 씁니다. 맨손 전용 트리: 그 이동을 복사해 맨손만 따로 쓰게 하고, H2H_*.hkx 파일이 있으면 그 파일을 재생합니다(막기 이동 포함). 전용 트리에서는 움직이는 동안 팔도 이동 애니메이션을 따릅니다(바닐라는 팔이 고정 자세입니다). 파일이 없는 방향은 한손 무기 애니메이션이 팔까지 재생됩니다.'
              )}
            >
              <select
                aria-label={tr('맨손 이동')}
                value={treeUse(l, 'H2H') ?? ''}
                onChange={e => change(w => setTreeUse(w, 'H2H', (e.target.value || undefined) as TreeUse | undefined))}
              >
                <option value="">{tr('1HM과 같게')}</option>
                <option value="own">{tr('맨손 전용 트리')}</option>
              </select>
            </DetailRow>
            {GAIT_NAMES.map(gait => (
              <GaitRows key={gait} gait={gait} split={l?.[gait]} change={change} />
            ))}
          </div>
          <div className="checklist-section-title locomotion-features-title">
            <span
              className="help-tip-target"
              title={tr('이동 선언이 체크한 무기 상태에 자동으로 붙이는 동작입니다. 정할 값은 없습니다.')}
            >
              <span className="help-tip-label">{tr('체크한 무기 상태에 붙는 것')}</span>
            </span>
          </div>
          <div className="registry-rows locomotion-features">
            {LOCOMOTION_FEATURES().map(f => (
              <DetailRow key={f.name} label={f.name} hint={f.hint}>
                <span className="locomotion-file-none">{f.value}</span>
              </DetailRow>
            ))}
          </div>
        </section>
        <section className="checklist-section">
          <div className="checklist-section-title">
            <span
              className="help-tip-target"
              title={tr(
                '체크한 무기 상태에 적용합니다. 체크를 끄면 그 상태는 바닐라 그대로 움직입니다. 2HW·H2H와 그 막기 세트는 그 무기가 전용 트리일 때만 있습니다.'
              )}
            >
              <span className="help-tip-label">{tr('적용할 무기 상태')}</span>
            </span>{' '}
            <span className="section-count">
              {applied.length} / {offered.length}
            </span>
          </div>
          <div className="registry-rows">
            {shown.map(s => (
              <SetRow key={s} set={s} l={l} open={open.has(s)} toggle={() => toggle(s)} change={change} />
            ))}
          </div>
          <div className="checklist-add-actions">
            <div className="checklist-add-menu">
              <button className="danger" onClick={() => change(removeLocomotion)}>
                {tr('이동 선언 지우기')}
              </button>
            </div>
          </div>
        </section>
        {error && (
          <p role="alert" className="checklist-error">
            {error}
          </p>
        )}
      </div>
    </>
  );
}

const gaitText = (gait: Gait) =>
  ({
    walk: {
      name: tr('걷기'),
      mixed: tr('바닐라 (달리기와 섞음)'),
      alone: tr('걷기만 따로 재생'),
      hint: tr(
        '게임은 걸을 때도 달리기를 조금 섞어 재생합니다. 걷기만 따로 재생: AI_WalkSplit 주석이 있는 걷기 파일은 달리기를 섞지 않고 그 파일만 재생합니다. 이 주석이 없는 걷기 파일은 바닐라처럼 섞입니다. Animation Injector 1.2.0 이상이 필요합니다.'
      ),
      speed: tr('걷기 속도'),
      speedHint: tr(
        '모든 캐릭터가 모든 방향으로 걷는 속도(초당 유닛)입니다. 아래 무기 상태 체크와 상관없이 적용됩니다. 바닐라는 약 80입니다. 걷기 파일의 디딘 발이 이 속도로 뒤로 가야 발이 미끄러지지 않습니다. 막기 중에는 달리기 상태에서도 이 속도로 움직입니다. 잠행·수영·승마·활 조준·공격 중에는 바뀌지 않습니다.'
      ),
      blendHint: tr(
        '달리기에서 걷기로 바뀔 때 두 애니메이션을 섞는 시간(초)입니다. 이동 속도와 상관없이 이 시간에 걸쳐 바뀝니다.'
      ),
    },
    run: {
      name: tr('달리기'),
      mixed: tr('바닐라 (걷기와 섞음)'),
      alone: tr('달리기만 따로 재생'),
      hint: tr(
        '게임은 달릴 때도 걷기를 조금 섞어 재생합니다. 달리기만 따로 재생: AI_RunSplit 주석이 있는 달리기 파일은 걷기를 섞지 않고 그 파일만 재생합니다. 이 주석이 없는 달리기 파일은 바닐라처럼 섞입니다. Animation Injector 1.2.0 이상이 필요합니다.'
      ),
      speed: tr('달리기 속도'),
      speedHint: tr(
        '모든 캐릭터가 모든 방향으로 달리는 속도(초당 유닛)입니다. 아래 무기 상태 체크와 상관없이 적용됩니다. 바닐라는 약 370이고 뒤로는 약 200입니다. 장비 무게만큼 느려지는 것은 바닐라와 같습니다. 달리기 파일의 디딘 발이 이 속도로 뒤로 가야 발이 미끄러지지 않습니다. 질주·막기·잠행·수영·승마·활 조준·공격 중에는 바뀌지 않습니다.'
      ),
      blendHint: tr(
        '걷기에서 달리기로 바뀔 때 두 애니메이션을 섞는 시간(초)입니다. 이동 속도와 상관없이 이 시간에 걸쳐 바뀝니다.'
      ),
    },
  })[gait];

/** A gait's rows (docs/mockup-run): mixed with the other as in vanilla or played alone, and then its speed and the
 *  seconds into it. */
function GaitRows({
  gait,
  split,
  change,
}: {
  gait: Gait;
  split: GaitSplit | undefined;
  change: (fn: (w: {locomotion?: Locomotion}) => void) => void;
}) {
  const text = gaitText(gait);
  return (
    <>
      <DetailRow label={text.name} hint={text.hint}>
        <select
          aria-label={text.name}
          value={split ? 'alone' : ''}
          onChange={e => change(w => setGait(w, gait, e.target.value ? {} : undefined))}
        >
          <option value="">{text.mixed}</option>
          <option value="alone">{text.alone}</option>
        </select>
      </DetailRow>
      {split && (
        <>
          <DetailRow label={text.speed} hint={text.speedHint}>
            <NumberInput
              value={split.speed}
              min={GAIT_SPEED.min}
              max={GAIT_SPEED.max}
              step={5}
              change={speed => change(w => setGait(w, gait, {speed}))}
            />
          </DetailRow>
          <DetailRow label={tr('전환 시간@걷기')} hint={text.blendHint}>
            <NumberInput
              value={split.blend}
              min={GAIT_BLEND.min}
              max={GAIT_BLEND.max}
              step={0.05}
              change={blend => change(w => setGait(w, gait, {blend}))}
            />
          </DetailRow>
        </>
      )}
    </>
  );
}

const GROUPS = ['walk', 'run', 'strafe'] as const;
const groupLabel = (g: TreeFile['group']) =>
  ({walk: tr('걷기'), run: tr('달리기'), strafe: tr('옆 달리기(strafe)')})[g];
const aloneLabel = (gait: Gait | undefined) =>
  gait ? [{walk: tr('걷기 따로 ✓'), run: tr('달리기 따로 ✓')}[gait]] : [];
/** The mod folder a source lies in (the folder above meshes/actors), else the file's own folder. */
const sourceFolder = (path: string) => {
  const parts = path.split(/[/\\]/);
  const at = parts.findIndex((p, i) => p.toLowerCase() === 'meshes' && parts[i + 1]?.toLowerCase() === 'actors');
  return (at > 0 ? parts[at - 1] : parts.at(-2)) ?? '';
};
const BACKSLASH = String.fromCharCode(92);

type ListedFile = {clip: string; name: string; group: string; localPath: string};
/** What a file's line says after its name. `warn`: there, but to look at; `none`: not there. */
type FileState = {text: string; kind?: 'warn' | 'none'};

/** Files the game finds by name, in groups that open to a line per file, and the two ways to register their sources.
 *  The sources are HKX library entries, so the mod package copies them and an XML opened from its mod folder finds
 *  them. */
function FileList<F extends ListedFile>({
  files,
  groups,
  state,
  toCheck,
  notFound,
  registered,
  notOurs,
}: {
  files: F[];
  groups: {id: F['group']; label: string}[];
  state: (f: F) => FileState;
  toCheck: (n: number) => string;
  notFound: string;
  registered: (n: number) => string;
  notOurs: (clip: string) => string;
}) {
  const {edit} = useContext(ChecklistContext)!;
  const [open, setOpen] = useState<Set<string>>(new Set()),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState<{text: string; error: boolean} | null>(null);
  const register = (found: {clip: string; path: string}[]) =>
    edit((w: Workspace) => found.reduce((next, f) => selectAsset(next, f.clip, f.path), w));
  const run = async (work: () => Promise<{text: string; error: boolean} | null>) => {
    setBusy(true);
    try {
      setMessage(await work());
    } catch (e) {
      setMessage({text: errorText(e), error: true});
    } finally {
      setBusy(false);
    }
  };
  const fromFolder = () =>
    run(async () => {
      const folder = await io.pickAssetRoot();
      if (!folder) return null;
      const base = folder.replace(/[/\\]+$/, '');
      // The folder the files lie in, an animations folder, or a mod folder that holds meshes/actors/character.
      const candidates = files.flatMap(f =>
        [
          [base, f.name],
          [base, ...f.clip.split(BACKSLASH).slice(1)],
          [base, 'meshes', 'actors', 'character', f.clip],
        ].map(parts => ({clip: f.clip, path: parts.join(BACKSLASH)}))
      );
      const resolved = await io.resolveHkx([...new Set(candidates.map(c => c.path))]);
      const found = new Map(
        candidates
          .filter(c =>
            resolved.some(
              r => !r.error && assetKey(r.path) === assetKey(c.path) && assetKey(r.clip) === assetKey(c.clip)
            )
          )
          .map(c => [c.clip, c])
      );
      if (!found.size) return {text: notFound, error: true};
      register([...found.values()]);
      return {text: registered(found.size), error: false};
    });
  const fromFile = () =>
    run(async () => {
      const picked = await io.pickHkx();
      if (!picked) return null;
      if (!files.some(f => assetKey(f.clip) === assetKey(picked.clip)))
        return {text: notOurs(picked.clip), error: true};
      register([picked]);
      return null;
    });
  const toggle = (g: string) =>
    setOpen(o => {
      const next = new Set(o);
      if (next.has(g)) next.delete(g);
      else next.add(g);
      return next;
    });
  return (
    <>
      <div className="registry-rows">
        {groups.map(g => {
          const group = files.filter(f => f.group === g.id).map(file => ({file, state: state(file)}));
          const there = group.filter(f => f.file.localPath).length;
          const unsure = group.filter(f => f.state.kind === 'warn').length;
          const isOpen = open.has(g.id);
          return (
            <div className={'checklist-row registry-row' + (isOpen ? ' open' : '')} key={g.id} data-tree-group={g.id}>
              <div className="checklist-row-heading">
                <button className="checklist-row-toggle" aria-expanded={isOpen} onClick={() => toggle(g.id)}>
                  <span>{g.label}</span>
                  <small className="time registry-what">
                    <span className={unsure ? 'fn' : there ? '' : 'locomotion-file-none'}>
                      {tr('{n}개 중 {m}개', {n: group.length, m: there})}
                      {unsure > 0 && toCheck(unsure)}
                    </span>
                  </small>
                </button>
              </div>
              {isOpen && (
                <div className="checklist-fields registry-fields locomotion-files">
                  {group.map(({file, state}) => (
                    <div className="detail-row" key={file.clip} title={file.localPath || file.clip}>
                      <div className="detail-label-help">
                        <span className="detail-name">{file.name}</span>
                      </div>
                      <div className="detail-value">
                        <span className={state.kind ? 'locomotion-file-' + state.kind : ''} title={state.text}>
                          {state.text}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="checklist-add-actions">
        <div className="checklist-add-menu">
          <button type="button" disabled={busy} onClick={() => void fromFolder()}>
            {tr('+ 폴더에서 찾기')}
          </button>
          <button type="button" disabled={busy} onClick={() => void fromFile()}>
            {tr('+ 파일 고르기')}
          </button>
        </div>
      </div>
      {message && (
        <p role={message.error ? 'alert' : 'status'} className={message.error ? 'checklist-error' : 'registry-empty'}>
          {message.text}
        </p>
      )}
    </>
  );
}

function FilesTitle({title, hint, children}: {title: string; hint: string; children?: ReactNode}) {
  return (
    <div className="checklist-section-title">
      <span className="help-tip-target" title={hint}>
        <span className="help-tip-label">{title}</span>
      </span>{' '}
      {children}
    </div>
  );
}
const FileCount = ({files}: {files: ListedFile[]}) => (
  <span className="section-count">
    {files.filter(f => f.localPath).length} / {files.length}
  </span>
);

/** The files of a weapon's own tree (<Tree use="own">, locomotion.ts treeFiles), inside that weapon's set: which the
 *  runtime will find, the source of each, and whether it carries both foot annotations, with its gait apart from the
 *  other the one that lets it play alone, and with start files the one that puts one before it. */
function TreeFiles({weapon}: {weapon: TreeWeapon}) {
  const {w} = useContext(ChecklistContext)!;
  const files = treeFiles(w, weapon);
  const notes = useClipAnnotations(w);
  if (!files.length) return null;
  const from = TREE_KINDS[weapon].from;
  const starts = startBlend(w.locomotion, weapon) !== undefined;
  const state = (f: TreeFile): FileState => {
    if (!f.localPath) return {text: tr('없음 · {from} 파일 재생', {from}), kind: 'none'};
    const list = notes.get(clipKey(f.clip));
    if (!list) return {text: sourceFolder(f.localPath)}; // its annotations are not read
    // The gait a file plays alone in, and the one a start file goes before it in; a strafe run has neither.
    const gait = f.group === 'strafe' ? undefined : f.group;
    const alone = gait && w.locomotion?.[gait] ? gait : undefined;
    const started = gait && starts ? gait : undefined;
    const lacks = [
      ...missingFeet(list),
      ...(alone && !playsAlone(alone, list) ? [GAITS[alone].annotation] : []),
      ...(started && !hasStart(started, list) ? [GAITS[started].start] : []),
    ];
    if (lacks.length) return {text: tr('{names} 주석 없음', {names: lacks.join('·')}), kind: 'warn'};
    return {text: [tr('발 주석 ✓'), ...aloneLabel(alone), ...(started ? [tr('출발 ✓')] : [])].join(' · ')};
  };
  return (
    <div className="locomotion-tree-files" data-tree-files={weapon}>
      <FilesTitle
        title={tr('전용 파일')}
        hint={tr(
          '이 무기의 전용 트리가 재생하는 파일입니다. 게임은 meshes/actors/character/animations의 이 이름들을 찾고, 없는 파일은 같은 자리의 {from} 파일을 재생합니다. 발 박자와 발소리는 파일 안의 FootLeft·FootRight 주석을 씁니다. 파일은 그 자리의 {from} 파일과 같은 빠르기로 재생하고 다른 방향과 바닐라처럼 섞이므로, 발이 미끄러지지 않으려면 디딘 발이 뒤로 가는 속도와 한 주기 길이(왼발·오른발 한 번씩)를 {from} 파일과 맞추세요. 「걷기만 따로 재생」이면 걷기 파일은 디딘 발이 「걷기 속도」로 뒤로 가게 만들고 AI_WalkSplit 주석을 넣으세요. 「달리기만 따로 재생」이면 달리기 파일은 「달리기 속도」에 맞추고 AI_RunSplit 주석을 넣으세요. 등록한 파일은 모드 폴더로 내보낼 때 함께 복사됩니다.',
          {from}
        )}
      >
        <FileCount files={files} />
      </FilesTitle>
      <FileList
        files={files}
        groups={GROUPS.map(id => ({id, label: groupLabel(id)}))}
        state={state}
        toCheck={n => tr(' · 주석 확인 {n}', {n})}
        notFound={tr(
          '그 폴더에서 {weapon} 파일을 찾지 못했습니다. 모드 폴더나 meshes/actors/character/animations 폴더를 고르세요.',
          {weapon}
        )}
        registered={n => tr('{weapon} 파일 {n}개를 등록했습니다.', {weapon, n})}
        notOurs={clip => tr('{weapon} 전용 트리가 쓰는 파일이 아닙니다: {clip}', {weapon, clip})}
      />
    </div>
  );
}

/** A set's start files (<Start set blend>, locomotion.ts startFiles; docs/mockup-start): whether the game plays them,
 *  the seconds into them, and which have a source. While the runtime would refuse them the choice is shut and says
 *  why; what was chosen comes back with it. */
function StartFiles({set, change}: {set: StartSet; change: (fn: (w: {locomotion?: Locomotion}) => void) => void}) {
  const {w} = useContext(ChecklistContext)!;
  const blocked = startBlocked(w.locomotion, set);
  const blend = startBlend(w.locomotion, set);
  const files = startFiles(w, set);
  const notes = useClipAnnotations(w);
  const all = clipDurations(w);
  const lengths = new Map(
    files.flatMap(f => {
      const length = f.localPath ? all.get(clipKey(f.clip)) : undefined;
      return length ? [[f, length] as const] : [];
    })
  );
  const odd = oddLengths(lengths);
  const own = treeWeaponOf(set);
  const from = own && TREE_KINDS[own].from;
  const state = (f: StartFile): FileState => {
    if (!f.localPath) return {text: from ? tr('없음 · {from} 파일 재생', {from}) : tr('없음'), kind: 'none'};
    const list = notes.get(clipKey(f.clip));
    if (!list) return {text: sourceFolder(f.localPath)};
    const lacks = missingFeet(list);
    if (lacks.length) return {text: tr('{names} 주석 없음', {names: lacks.join('·')}), kind: 'warn'};
    const length = tr('{n}초', {n: (lengths.get(f) ?? 0).toFixed(2)});
    if (odd.has(f)) return {text: tr('길이 다름 · {length}', {length}), kind: 'warn'};
    return {text: [tr('발 주석 ✓'), length].join(' · ')};
  };
  return (
    <div className="locomotion-tree-files" data-start-files={set}>
      <FilesTitle
        title={tr('출발 파일')}
        hint={tr(
          '서 있다가 움직이기 시작할 때 순환 파일(걷기·달리기) 앞에 한 번 재생하는 파일입니다. 걷기 8방향과 달리기 8방향, 16개입니다. 첫 프레임은 서기 자세, 마지막 프레임은 순환 파일의 첫 프레임과 같게 만드세요. 걷기 8개는 서로 길이와 먼저 나가는 발을 같게 하고, 달리기 8개도 그렇게 하세요. 출발 도중 방향을 바꾸면 새 방향 파일이 같은 지점에서 이어집니다. 캐릭터는 게임이 정한 속도로 나아가므로 발을 그 거리에 맞추세요. 발소리는 파일 안의 FootLeft·FootRight 주석을 씁니다. 등록한 파일은 모드 폴더로 내보낼 때 함께 복사됩니다. Animation Injector 1.2.0 이상이 필요합니다.'
        )}
      >
        {blend !== undefined && <FileCount files={files} />}
      </FilesTitle>
      <div className="registry-rows">
        <DetailRow
          label={tr('움직이기 시작할 때')}
          hint={tr(
            '바닐라: 서기 자세에서 걷기·달리기로 바로 섞입니다. 출발 파일 재생: 순환 파일에 출발 주석이 있으면 그 앞에 출발 파일을 재생합니다. 플레이어와 NPC 모두입니다. 공격이나 점프가 끝나 이동으로 돌아올 때는 재생하지 않습니다.'
          )}
        >
          <select
            aria-label={tr('움직이기 시작할 때')}
            disabled={!!blocked}
            value={blend === undefined ? '' : 'start'}
            onChange={e => change(w => setStart(w, set, e.target.value ? START_BLEND.initial : undefined))}
          >
            <option value="">{tr('바닐라 (출발 파일 없음)')}</option>
            <option value="start">{tr('출발 파일 재생')}</option>
          </select>
        </DetailRow>
        {blend !== undefined && (
          <>
            <DetailRow
              label={tr('섞는 시간')}
              hint={tr(
                '서기 자세에서 출발 파일로 섞이는 시간(초)입니다. 출발 파일에서 순환 파일로는 섞지 않고 이어집니다.'
              )}
            >
              <NumberInput
                value={blend}
                min={START_BLEND.min}
                max={START_BLEND.max}
                step={0.05}
                change={blend => change(w => setStart(w, set, blend))}
              />
            </DetailRow>
            <DetailRow
              label={tr('순환 파일 주석')}
              hint={tr(
                '출발 파일과 짝이 되는 순환 파일의 0초에 걷기는 AI_WalkStart, 달리기는 AI_RunStart 주석을 넣으세요. 이 주석이 없는 순환 파일은 출발 파일 없이 재생합니다. 그래서 출발 파일을 만들지 않은 무브셋은 전과 같이 움직입니다.'
              )}
            >
              <span className="locomotion-start-notes">{tr('0초에 AI_WalkStart · AI_RunStart')}</span>
            </DetailRow>
          </>
        )}
      </div>
      {blend !== undefined && (
        <FileList
          files={files}
          groups={[
            {id: 'walk', label: tr('걷기 출발')},
            {id: 'run', label: tr('달리기 출발')},
          ]}
          state={state}
          toCheck={n => tr(' · 확인 {n}', {n})}
          notFound={tr(
            '그 폴더에서 {set} 출발 파일을 찾지 못했습니다. 모드 폴더나 meshes/actors/character/animations 폴더를 고르세요.',
            {set}
          )}
          registered={n => tr('{set} 출발 파일 {n}개를 등록했습니다.', {set, n})}
          notOurs={clip => tr('{set} 출발 파일이 아닙니다: {clip}', {set, clip})}
        />
      )}
      {blocked ? (
        <p className="registry-empty">
          {blocked === 'gaits'
            ? tr('위 설정에서 「걷기」와 「달리기」를 둘 다 따로 재생으로 바꾸면 쓸 수 있습니다.')
            : tr('이 무기 상태를 체크하면 쓸 수 있습니다.')}
        </p>
      ) : (
        files.some(f => !f.localPath) && (
          <p className="registry-empty">
            {from
              ? tr(
                  '없는 파일은 {from} 출발 파일을 재생합니다. 게임에 그것도 없으면 이 무기 상태는 출발 파일 없이 움직입니다.',
                  {from}
                )
              : tr(
                  '게임에 16개가 모두 있어야 적용됩니다. 빠진 파일이 다른 모드에도 없으면 이 무기 상태는 출발 파일 없이 움직입니다.'
                )}
          </p>
        )
      )}
    </div>
  );
}

function SetRow({
  set,
  l,
  open,
  toggle,
  change,
}: {
  set: LadderSet;
  l: Locomotion | undefined;
  open: boolean;
  toggle: () => void;
  change: (fn: (w: {locomotion?: Locomotion}) => void) => void;
}) {
  const {w} = useContext(ChecklistContext)!;
  const applies = setApplies(l, set);
  // A weapon's own set opens to its files, a set with its weapon out to its start files; a block set plays its
  // weapon's files and, as the others, has nothing to open.
  const weapon = treeWeaponOf(set);
  const own = weapon && TREE_KINDS[weapon].set === set ? weapon : undefined;
  const files = own ? treeFiles(w, own) : [];
  const opens = isStartSet(set);
  const starts = opens ? startFiles(w, set) : [];
  const count = (files: ListedFile[]) => ({m: files.filter(f => f.localPath).length, n: files.length});
  const what = !applies
    ? tr('제외 · 바닐라 그대로')
    : setLabel(set) +
      (own ? ' · ' + tr('전용 파일 {m}/{n}', count(files)) : '') +
      (starts.length ? ' · ' + tr('출발 파일 {m}/{n}', count(starts)) : '') +
      (weapon && !own ? ' · ' + tr('{weapon} 파일', {weapon}) : '');
  return (
    <div
      className={'checklist-row registry-row' + (open && opens ? ' open' : '') + (applies ? '' : ' is-except')}
      data-ladder-set={set}
    >
      <div className="checklist-row-heading">
        <label className="locomotion-apply">
          <input
            type="checkbox"
            aria-label={tr('{set} 적용', {set})}
            checked={applies}
            onChange={e => change(w => setExcept(w, set, !e.target.checked))}
          />
        </label>
        {opens ? (
          <button className="checklist-row-toggle" aria-expanded={open} onClick={toggle}>
            <span>{set}</span>
            <small className="time registry-what">
              <span className={applies ? 'fn' : 'locomotion-file-none'}>{what}</span>
            </small>
          </button>
        ) : (
          <button className="checklist-row-toggle locomotion-plain" tabIndex={-1}>
            <span>{set}</span>
            <small className="time registry-what">
              <span className={applies ? 'fn' : 'locomotion-file-none'}>{what}</span>
            </small>
          </button>
        )}
      </div>
      {open && own && <TreeFiles weapon={own} />}
      {open && opens && <StartFiles set={set} change={change} />}
    </div>
  );
}
