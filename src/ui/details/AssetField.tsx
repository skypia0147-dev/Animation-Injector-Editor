import {useEffect, useRef, useState} from 'react';
import type {LibraryEntry} from '../../assets.ts';
import {t} from '../../i18n/index.ts';
import * as io from '../../io.ts';
import {errorText} from '../../errorText.ts';
import {tr} from '../../i18n/korean.ts';
import {assetKey} from '../../package.ts';

const TYPE = '\u0000type';
export function AssetField({
  clip,
  path,
  library = [],
  selected,
  change,
  status,
  scopeKey,
  fixedPath = false,
  root,
}: {
  clip: string;
  path: string;
  library?: LibraryEntry[];
  selected?: LibraryEntry;
  change: (clip: string, path: string) => void;
  status: (s: string) => void;
  scopeKey?: string;
  /** The relative path follows another field (a first-person copy of a `both` action): not typed here. */
  fixedPath?: boolean;
  /** A creature's clip: the actor folder its path is relative to (creatureRig.ts). */
  root?: string;
}) {
  const [busy, setBusy] = useState(false),
    [typing, setTyping] = useState(false),
    current = useRef({clip, path, change, scopeKey});
  current.current = {clip, path, change, scopeKey};
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const choose = async () => {
    const before = current.current;
    setBusy(true);
    try {
      const asset = await io.pickHkx();
      const now = current.current;
      if (
        !mounted.current ||
        now.clip !== before.clip ||
        now.path !== before.path ||
        (scopeKey ? now.scopeKey !== before.scopeKey : now.change !== before.change)
      )
        return;
      if (asset) {
        setTyping(false);
        now.change(asset.clip, asset.path);
      }
    } catch (e) {
      status(errorText(e));
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  // A typed path is the game's (relative to the character folder); one a browser HKX has takes that file's source, so
  // its events and length are read as if it was picked (11-30, docs/mockup-hkx-path A).
  const typed = (value: string) => {
    const hit = library.find(a => assetKey(a.clip) === assetKey(value));
    change(value, hit?.localPath ?? '');
  };
  const pathInput = (className: string, focus = false) => (
    <input
      aria-label={t('detail.path')}
      className={className}
      value={clip}
      title={clip}
      placeholder={'Animations\\MyMod\\Clip.hkx'}
      readOnly={fixedPath}
      autoFocus={focus}
      onChange={e => typed(e.target.value)}
    />
  );
  return (
    <div className={'asset-field' + (typing ? ' typing' : '')}>
      <div className="asset-main">
        {typing ? (
          <>
            {pathInput('asset-typed', true)}
            <button type="button" onClick={() => setTyping(false)}>
              {tr('목록')}
            </button>
          </>
        ) : (
          <select
            aria-label={t('row.file')}
            value={clip}
            onChange={e => {
              if (e.target.value === TYPE) return setTyping(true);
              const a = library.find(a => a.clip === e.target.value);
              if (a) change(a.clip, a.localPath);
            }}
          >
            {!library.some(a => a.clip === clip) && (
              <option value={clip}>{clip.split(/[\\/]/).at(-1) || t('detail.none')}</option>
            )}
            {library.map(a => (
              <option key={a.clip} value={a.clip}>
                {a.name}
              </option>
            ))}
            {!fixedPath && <option disabled>──────────</option>}
            {!fixedPath && <option value={TYPE}>{tr('경로 직접 입력…')}</option>}
          </select>
        )}
        <button
          disabled={!selected}
          title={t('detail.useSelected')}
          aria-label={t('detail.useSelected')}
          onClick={() => {
            if (!selected) return;
            setTyping(false);
            change(selected.clip, selected.localPath);
          }}
        >
          ←
        </button>
        <button disabled={busy} title={t('hkx.add')} aria-label={t('hkx.add')} onClick={() => void choose()}>
          🗁
        </button>
      </div>
      {!typing && pathInput('asset-relative')}
      {root && <small className="asset-root">{tr('경로 기준: {root}\\', {root: root.replaceAll('/', '\\')})}</small>}
      {!path &&
        (typing ? (
          clip && (
            <small className="asset-typed-note">
              {tr('원본 없음 · OAR 등이 넣는 클립이면 ＋ 설정의 「선택 클립」')}
            </small>
          )
        ) : (
          <small>{t('hkx.sourceMissing')}</small>
        ))}
    </div>
  );
}
