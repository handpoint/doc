import React, {useState, useEffect} from 'react';

const STORAGE_KEY = 'docusaurus.tab.integration-path';

const PATH_LABELS = {
  'cloud-api':      'Cloud API',
  'android-pax':    'Android (PAX)',
  'android-hilite': 'Android (HiLite)',
  'ios-hilite':     'iOS (HiLite)',
  'cordova':        'Cordova',
  'javascript-sdk': 'JavaScript SDK',
  'windows-sdk':    'Windows (.NET)',
  'backoffice':     'Backoffice',
};

/**
 * Collapsible flavor section.
 *
 * Props:
 *   description   — one-liner shown in the summary, e.g. "On-device · card-present"
 *   paths         — array of supported path keys, e.g. ["cloud-api","android-pax"]
 *   disabledPaths — array of known-unsupported path keys; shown as greyed-out chips
 *   children      — MDX content
 */
export default function FlavorSection({description, paths, disabledPaths, children}) {
  const [selectedPath, setSelectedPath] = useState(() => {
    if (typeof window !== 'undefined') return localStorage.getItem(STORAGE_KEY) || '';
    return '';
  });

  useEffect(() => {
    const handler = (e) => setSelectedPath(e.detail?.path ?? '');
    window.addEventListener('handpoint:pathChanged', handler);
    return () => window.removeEventListener('handpoint:pathChanged', handler);
  }, []);

  // Back-office operations are accessible from any integration path — but an explicit
  // disabledPaths entry overrides that so HiLite-path users still see "not supported".
  const isBackofficeSection = paths && paths.includes('backoffice');
  const isDisabled = disabledPaths && disabledPaths.includes(selectedPath);
  // Only apply the "not supported" notice for recognized integration paths.
  // Unknown values (e.g. "pax-app" from the release-notes tab) are silently ignored.
  const isUnsupported = selectedPath && PATH_LABELS[selectedPath] &&
    (isDisabled || (!isBackofficeSection && paths && !paths.includes(selectedPath)));
  if (isUnsupported) {
    return (
      <div className="flavor-section flavor-section--not-supported">
        {description && <span className="flavor-section__description">{description}</span>}
        <span className="flavor-section__not-supported-text">
          Not supported for {PATH_LABELS[selectedPath] || selectedPath}
        </span>
      </div>
    );
  }

  const pathChips = paths
    ? paths.map(p => (
        <span key={p} className="flavor-section__chip">
          {PATH_LABELS[p] || p}
        </span>
      ))
    : null;

  const disabledChips = disabledPaths
    ? disabledPaths.map(p => (
        <span key={p} className="flavor-section__chip flavor-section__chip--disabled">
          {PATH_LABELS[p] || p}
        </span>
      ))
    : null;

  return (
    <details className="flavor-section">
      <summary className="flavor-section__summary">
        {description && <span className="flavor-section__description">{description}</span>}
        {(pathChips || disabledChips) && (
          <span className="flavor-section__chips">
            {pathChips}
            {disabledChips}
          </span>
        )}
      </summary>
      <div className="flavor-section__body">{children}</div>
    </details>
  );
}
