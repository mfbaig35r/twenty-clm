// Writes infra/samples/commented.docx: three comments (two internal) and a tracked change, for exercising the counterparty export.
import fs from 'node:fs';
import { buildCommentedDocx } from '../apps/twenty-clm/src/utils/__tests__/fixtures/commented-docx.fixture.ts';
const out = new URL('./samples/commented.docx', import.meta.url);
fs.writeFileSync(out, buildCommentedDocx());
console.log('wrote', out.pathname);
