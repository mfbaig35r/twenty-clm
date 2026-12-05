// Drive a few audited actions over the routes, export the log, and read the exported file back from the WORM bucket.
import fs from 'node:fs';
import { S3Client, GetObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
const BASE = 'http://localhost:2020'; const KEY = fs.readFileSync(new URL('../.twenty-local-api-key', import.meta.url), 'utf8').trim();
const H = { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' };
const rest = async (m, p, b) => { const r = await fetch(`${BASE}${p}`, { method: m, headers: H, body: b ? JSON.stringify(b) : undefined }); return [r.status, await r.json()]; };
const route = (p, b) => rest('POST', `/s/${p}`, b);
const [, vs] = await rest('GET', '/rest/documentVersions?limit=1&order_by=createdAt[DescNullsLast]');
const version = vs.data.documentVersions[0];
console.log('download', (await route('storage/sign-download', { documentVersionId: version.id }))[0]);
console.log('verify', JSON.stringify((await route('versions/verify', { documentVersionId: version.id }))[1]).slice(0, 80));
const [, cs] = await rest('GET', '/rest/contracts?limit=1&filter=name[eq]:"Software licence · Design tooling"');
const contract = cs.data.contracts[0];
console.log('status patch', (await rest('PATCH', `/rest/contracts/${contract.id}`, { status: 'IN_NEGOTIATION' }))[0], 'then back', (await rest('PATCH', `/rest/contracts/${contract.id}`, { status: 'DRAFT' }))[0]);
await new Promise((r) => setTimeout(r, 4000));
const [, before] = await rest('GET', '/rest/documentEvents?limit=60&order_by=sequence[DescNullsLast]');
console.log('events so far', before.data.documentEvents.length, before.data.documentEvents.slice(0, 8).map((e) => `${e.sequence} ${e.eventType} ${e.name}`));
const [st, exp] = await route('events/export', {});
console.log('export', st, JSON.stringify(exp));
if (exp.key) {
  const s3 = new S3Client({ endpoint: 'http://localhost:9000', region: 'us-east-1', forcePathStyle: true, credentials: { accessKeyId: 'minioadmin', secretAccessKey: 'minioadmin' } });
  const head = await s3.send(new HeadObjectCommand({ Bucket: 'clm-signed', Key: exp.key }));
  console.log('object', { size: head.ContentLength, lockMode: head.ObjectLockMode, retainUntil: head.ObjectLockRetainUntilDate, signature: head.Metadata?.['x-clm-signature']?.slice(0, 16) });
  const body = JSON.parse(await (await s3.send(new GetObjectCommand({ Bucket: 'clm-signed', Key: exp.key }))).Body.transformToString());
  console.log('file', { format: body.format, count: body.count, from: body.fromSequence, to: body.toSequence, chain: body.chain, types: [...new Set(body.events.map((e) => e.eventType))] });
}
const [st2, exp2] = await route('events/export', {});
console.log('second export (should be 0 new)', st2, JSON.stringify(exp2));
// Burst: six status flips at once must yield six distinct sequences.
const flips = ['IN_NEGOTIATION', 'DRAFT', 'IN_NEGOTIATION', 'DRAFT', 'IN_NEGOTIATION', 'DRAFT'];
await Promise.all(flips.map((status, i) => new Promise((r) => setTimeout(r, i * 30)).then(() => rest('PATCH', `/rest/contracts/${contract.id}`, { status }))));
await new Promise((r) => setTimeout(r, 8000));
const [, all] = await rest('GET', '/rest/documentEvents?limit=200&order_by=sequence[AscNullsLast]');
const seqs = all.data.documentEvents.map((e) => e.sequence);
console.log('burst: events', seqs.length, 'distinct sequences', new Set(seqs).size, 'max', Math.max(...seqs));
const [st3, exp3] = await route('events/export', {});
console.log('export after burst', st3, JSON.stringify(exp3));
