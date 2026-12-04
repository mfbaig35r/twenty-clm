import { useEffect, useMemo, useState } from 'react';

import { canCompare, compareWithDocx } from './office/compare-docx';
import { readDocumentBytes } from './office/document-bytes';
import { insertDocx } from './office/insert-docx';
import { TwentyClient } from './twenty-client';
import type { ContractSummary, Settings, VersionSummary } from './types';
import { formatBytes } from './utils/format-bytes';
import { loadSettings, saveSettings } from './utils/settings-store';

type Banner = { kind: 'info' | 'error' | 'success'; text: string } | null;

const inWord = () => typeof Office !== 'undefined' && Office.context?.host === Office.HostType.Word;

export const App = () => {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [showSettings, setShowSettings] = useState(!loadSettings().apiKey);
  const [query, setQuery] = useState('');
  const [contracts, setContracts] = useState<ContractSummary[]>([]);
  const [contract, setContract] = useState<ContractSummary | null>(null);
  const [versions, setVersions] = useState<VersionSummary[]>([]);
  const [loaded, setLoaded] = useState<VersionSummary | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [banner, setBanner] = useState<Banner>(null);
  const [note, setNote] = useState('');

  const client = useMemo(() => new TwentyClient(settings), [settings]);

  const fail = (prefix: string, error: unknown) => setBanner({ kind: 'error', text: `${prefix}: ${(error as Error).message}` });

  const search = async () => {
    setBusy('search');
    try { setContracts(await client.searchContracts(query)); setBanner(null); } catch (e) { fail('Search failed', e); } finally { setBusy(null); }
  };

  const openContract = async (picked: ContractSummary) => {
    setContract(picked); setLoaded(null); setBusy('versions');
    try { setVersions(await client.listVersions(picked.id)); setBanner(null); } catch (e) { fail('Could not load versions', e); } finally { setBusy(null); }
  };

  const refreshVersions = async () => { if (contract) await openContract(contract); };

  const open = async (version: VersionSummary) => {
    setBusy(`open:${version.id}`);
    try {
      const { bytes } = await client.downloadVersion(version.id);
      if (!inWord()) throw new Error('Not running inside Word');
      await insertDocx(bytes);
      setLoaded(version);
      setBanner({ kind: 'success', text: `${version.name} loaded into this document with Track Changes on. Edit, then save it back as the next version.` });
    } catch (e) { fail('Open failed', e); } finally { setBusy(null); }
  };

  const compare = async (version: VersionSummary) => {
    setBusy(`compare:${version.id}`);
    try {
      const { bytes } = await client.downloadVersion(version.id);
      await compareWithDocx(bytes, 'Twenty CLM');
      setBanner({ kind: 'success', text: `Compared the open document against ${version.name}. Word opened the comparison.` });
    } catch (e) { fail('Compare failed', e); } finally { setBusy(null); }
  };

  const saveAsNewVersion = async () => {
    if (!contract) return;
    setBusy('save');
    try {
      if (!inWord()) throw new Error('Not running inside Word');
      const bytes = await readDocumentBytes();
      const fileName = loaded?.fileName || `${contract.name}.docx`;
      const created = await client.uploadVersion(contract.id, fileName, bytes, note);
      setNote('');
      setBanner({ kind: 'success', text: `Saved as ${created.name} (${formatBytes(created.sizeBytes)}, sha256 ${created.sha256.slice(0, 12)}…)` });
      await refreshVersions();
    } catch (e) { fail('Save failed', e); } finally { setBusy(null); }
  };

  useEffect(() => { if (settings.apiKey) void search(); /* eslint-disable-next-line */ }, [settings.apiKey]);

  if (showSettings) {
    return (
      <div className="pane">
        <h2>Connect to Twenty</h2>
        <label>Twenty URL<input value={settings.baseUrl} onChange={(e) => setSettings({ ...settings, baseUrl: e.target.value })} placeholder="https://your-workspace.twenty.com" /></label>
        <label>API key<input type="password" value={settings.apiKey} onChange={(e) => setSettings({ ...settings, apiKey: e.target.value })} placeholder="Settings → Developers → API keys" /></label>
        <p className="muted">The key is stored only in this add-in and sent only to the URL above.</p>
        <div className="row">
          <button className="primary" onClick={() => { saveSettings(settings); setShowSettings(false); }} disabled={!settings.baseUrl || !settings.apiKey}>Save</button>
          {settings.apiKey && <button onClick={() => setShowSettings(false)}>Cancel</button>}
        </div>
      </div>
    );
  }

  return (
    <div className="pane">
      <div className="row">
        <h2 className="grow">Twenty CLM</h2>
        <button onClick={() => setShowSettings(true)} title="Connection settings">⚙</button>
      </div>
      {!inWord() && <div className="banner info">Preview mode: not running inside Word. Search and listing work; open, compare and save need Word.</div>}
      {banner && <div className={`banner ${banner.kind}`}>{banner.text}</div>}

      {!contract && (
        <>
          <div className="row">
            <input className="grow" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void search()} placeholder="Search contracts by title" aria-label="Search contracts" />
            <button onClick={() => void search()} disabled={busy === 'search'}>Search</button>
          </div>
          <div className="list">
            {contracts.map((c) => (
              <button key={c.id} className="card" style={{ textAlign: 'left' }} onClick={() => void openContract(c)}>
                <strong>{c.name}</strong>
                <span className="muted">{c.status.replace(/_/g, ' ').toLowerCase()} · {c.contractType}</span>
              </button>
            ))}
            {contracts.length === 0 && busy !== 'search' && <span className="muted">No contracts match.</span>}
          </div>
        </>
      )}

      {contract && (
        <>
          <div className="row">
            <button onClick={() => { setContract(null); setLoaded(null); }}>← Contracts</button>
            <strong className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{contract.name}</strong>
            <button onClick={() => void refreshVersions()} disabled={busy !== null}>↻</button>
          </div>

          <div className="card">
            <strong>Save this document as the next version</strong>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional): what changed" aria-label="Version note" />
            <div className="row">
              <button className="primary" onClick={() => void saveAsNewVersion()} disabled={busy !== null || !inWord()}>{busy === 'save' ? 'Saving…' : 'Save as new version'}</button>
              {loaded && <span className="muted">based on {loaded.name}</span>}
            </div>
          </div>

          <div className="list">
            {versions.map((v) => (
              <div key={v.id} className="card">
                <div className="row">
                  <span className="tag">v{v.versionNumber ?? '?'}</span>
                  <strong className="grow" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.fileName || v.name}</strong>
                </div>
                <span className="muted">{formatBytes(v.sizeBytes)} · {new Date(v.createdAt).toLocaleString()} · {v.source?.toLowerCase()} · {(v.authoringSurface ?? '').replace(/_/g, ' ').toLowerCase()}</span>
                <div className="row">
                  <button onClick={() => void open(v)} disabled={busy !== null || !inWord()}>{busy === `open:${v.id}` ? 'Opening…' : 'Open in Word'}</button>
                  <button onClick={() => void compare(v)} disabled={busy !== null || !canCompare()} title={canCompare() ? 'Compare the open document against this version' : 'Compare needs desktop Word'}>{busy === `compare:${v.id}` ? 'Comparing…' : 'Compare'}</button>
                </div>
              </div>
            ))}
            {versions.length === 0 && busy !== 'versions' && <span className="muted">No versions yet. Save this document to create v1.</span>}
          </div>
        </>
      )}
    </div>
  );
};
