import type { ContractSummary, Settings, VersionSummary } from './types';

type SignUpload = { uploadUrl: string; storageKey: string };
type SignDownload = { downloadUrl: string; fileName: string };
type Created = { id: string; name: string; versionNumber: number; sha256: string; sizeBytes: number };

/** Thin client over Twenty's REST API and the CLM app's HTTP routes. Same routes the in-app Versions panel uses. */
export class TwentyClient {
  private readonly settings: Settings;

  constructor(settings: Settings) {
    this.settings = settings;
  }

  private get base() { return this.settings.baseUrl.replace(/\/$/, ''); }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await fetch(`${this.base}${path}`, {
      ...init,
      headers: { authorization: `Bearer ${this.settings.apiKey}`, 'content-type': 'application/json', ...(init.headers ?? {}) },
    });
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      throw new Error(`${response.status} ${response.statusText}${body ? `: ${body.slice(0, 200)}` : ''}`);
    }
    return response.json() as Promise<T>;
  }

  async searchContracts(query: string): Promise<ContractSummary[]> {
    const filter = query.trim() ? `&filter=name[ilike]:%25${encodeURIComponent(query.trim())}%25` : '';
    const data = await this.request<{ data: { contracts: ContractSummary[] } }>(`/rest/contracts?limit=20&orderBy=updatedAt[DescNullsLast]${filter}`);
    return data.data.contracts;
  }

  async listVersions(contractId: string): Promise<VersionSummary[]> {
    const data = await this.request<{ data: { documentVersions: VersionSummary[] } }>(
      `/rest/documentVersions?limit=50&filter=contractId[eq]:${contractId}&orderBy=versionNumber[DescNullsLast]`,
    );
    // Twenty's REST orderBy is best-effort; the newest version must always be first in the pane.
    return [...data.data.documentVersions].sort((a, b) => (b.versionNumber ?? 0) - (a.versionNumber ?? 0));
  }

  async downloadVersion(documentVersionId: string): Promise<{ bytes: Uint8Array; fileName: string }> {
    const { downloadUrl, fileName } = await this.request<SignDownload>('/s/storage/sign-download', { method: 'POST', body: JSON.stringify({ documentVersionId }) });
    const file = await fetch(downloadUrl);
    if (!file.ok) throw new Error(`Storage refused the download (${file.status})`);
    return { bytes: new Uint8Array(await file.arrayBuffer()), fileName };
  }

  async uploadVersion(contractId: string, fileName: string, bytes: Uint8Array, note: string): Promise<Created> {
    const contentType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    const { uploadUrl, storageKey } = await this.request<SignUpload>('/s/storage/sign-upload', { method: 'POST', body: JSON.stringify({ contractId, fileName, contentType }) });
    const put = await fetch(uploadUrl, { method: 'PUT', body: bytes as BodyInit, headers: { 'content-type': contentType } });
    if (!put.ok) throw new Error(`Storage refused the upload (${put.status})`);
    return this.request<Created>('/s/versions/create', {
      method: 'POST',
      body: JSON.stringify({ contractId, storageKey, fileName, contentType, source: 'INTERNAL', authoringSurface: 'WORD_ADDIN', note }),
    });
  }
}
