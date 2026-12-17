#!/usr/bin/env node
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { parseArgs } from 'node:util';

import { acceptSuggested, type Decision, reviewGroups } from './group.ts';
import { plan, planText } from './plan.ts';
import { readCountsText, readPreview, readRun } from './read.ts';
import { runMigration } from './run.ts';
import { survey } from './survey.ts';
import { httpWorkspace } from './twenty.ts';
import { walk } from './walk.ts';

const USAGE = `clm-migrate: import a shared drive into Twenty CLM, accounting for every file.

  clm-migrate plan <folder> [--pace <seconds>]
      Read-only. Walks the folder, fingerprints every file, checks PDFs for a text layer, and says what a run
      would import, skip and treat as a duplicate. Sends nothing.

  clm-migrate run <folder> --name <run name> [--resume <runId>] [--limit <n>] [--pace <seconds>] [--yes]
      Imports into TWENTY_URL with TWENTY_API_KEY (an administrator's key). Every file found becomes a Migration
      Item: created, duplicate, skipped (with its reason) or failed (with its error). Ctrl-C stops between files;
      --resume <runId> picks up where a run stopped and tries its failures again.

  clm-migrate read <runId> [--per-call <n>] [--retry-failed] [--reread] [--pace <seconds>] [--yes]
      Reads the files a run created, a few per call: clauses and facts, and with a model configured in the
      workspace, labels, parties, digest, field proposals and obligations. Says first how many files wait and
      whether a model will be used (that spends tokens on the workspace's key), and asks. --retry-failed reads
      failures again; --reread reads again files read before a model was configured.

  clm-migrate group <runId> [--accept-suggested]
      Offers what a person should decide about a run's files: copies of one document to merge into one contract
      (the copy that reads as executed suggested, its drafts kept as earlier versions), and amendments or
      statements of work to link under the agreement they name. Asks about each. --accept-suggested applies only
      merges with an executed copy and links found by title and date, without asking.

  clm-migrate report <runId>
      Prints a run's reconciliation report.
`;

const fail = (message: string): never => {
  process.stderr.write(`${message}\n`);
  process.exit(1);
};

const workspaceFromEnv = () => {
  const url = process.env.TWENTY_URL;
  const key = process.env.TWENTY_API_KEY;
  if (!url || !key)
    fail(
      "Set TWENTY_URL and TWENTY_API_KEY (an administrator's key) for the workspace to import into.",
    );
  return {
    url: (url as string).replace(/\/$/, ''),
    workspace: httpWorkspace((url as string).replace(/\/$/, ''), key as string),
  };
};

const surveyed = async (folder: string) => {
  const root = resolve(folder);
  const files = await walk(root).catch(() => fail(`Cannot read ${root}`));
  process.stderr.write(`Reading ${files.length} file(s) under ${root}\n`);
  return { root, files: await survey(files) };
};

const main = async () => {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      name: { type: 'string' },
      resume: { type: 'string' },
      limit: { type: 'string' },
      pace: { type: 'string', default: '3' },
      yes: { type: 'boolean', default: false },
      'per-call': { type: 'string', default: '2' },
      'retry-failed': { type: 'boolean', default: false },
      reread: { type: 'boolean', default: false },
      'accept-suggested': { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
  });
  const [command, target] = positionals;
  if (values.help || !command || !target) {
    process.stdout.write(USAGE);
    return;
  }
  const paceMs = Math.max(0, Number(values.pace) * 1000);

  if (command === 'plan') {
    const { root, files } = await surveyed(target);
    process.stdout.write(`${planText(plan(files, paceMs), root)}\n`);
    return;
  }

  if (command === 'read') {
    const { url, workspace } = workspaceFromEnv();
    const options = {
      retryFailed: values['retry-failed'],
      reread: values.reread,
    };
    const preview = await readPreview(workspace, target, options);
    process.stdout.write(
      `Run ${target} in ${url}\n${readCountsText(preview.counts)}\nTo read now: ${preview.remaining}\n` +
        (preview.model === 'on'
          ? "A model is configured: each file's clauses go to the provider, on the workspace's key.\n"
          : 'No model is configured: clauses and facts from the rules only. Read again with --reread once one is.\n'),
    );
    if (preview.model === 'on' && preview.ourEntitiesSet === false)
      process.stdout.write(
        'Warning: the workspace has not named its own legal entities (Setup > Our legal entities), so no\ncounterparty will be proposed: every party could be us. Name them first, or read again with --reread after.\n',
      );
    if (preview.remaining === 0) return;
    if (!values.yes) {
      if (!process.stdin.isTTY)
        fail('Not a terminal: pass --yes to read without the question.');
      const rl = createInterface({
        input: process.stdin,
        output: process.stdout,
      });
      const answer = await rl.question(
        `Read ${preview.remaining} file(s)? [y/N] `,
      );
      rl.close();
      if (!/^y(es)?$/i.test(answer.trim())) fail('Nothing read.');
    }
    let stop = false;
    process.on('SIGINT', () => {
      if (stop) process.exit(130);
      stop = true;
      process.stderr.write(
        '\nStopping after this call. Ctrl-C again to quit at once.\n',
      );
    });
    const result = await readRun(workspace, target, {
      ...options,
      perCall: Number(values['per-call']),
      paceMs,
      log: (line) => process.stdout.write(`${line}\n`),
      shouldStop: () => stop,
    });
    process.stdout.write(`\n${readCountsText(result.counts)}\n`);
    return;
  }

  if (command === 'group') {
    const { url, workspace } = workspaceFromEnv();
    process.stdout.write(`Run ${target} in ${url}\n`);
    const ask = async (question: string): Promise<string> => {
      const rl = createInterface({
        input: process.stdin,
        output: process.stdout,
      });
      const answer = await rl.question(question);
      rl.close();
      return answer.trim().toLowerCase();
    };
    const pick = (answer: string, ids: string[]): Decision => {
      const n = Number(answer);
      return Number.isInteger(n) && n >= 1 && n <= ids.length
        ? { apply: true, keepContractId: ids[n - 1] }
        : { apply: /^y(es)?$/.test(answer) };
    };
    const interactive = !values['accept-suggested'];
    if (interactive && !process.stdin.isTTY)
      fail(
        'Not a terminal: pass --accept-suggested to apply only the clear proposals.',
      );
    const result = await reviewGroups(workspace, target, {
      ...(interactive
        ? {
            decideMerge: async (m) => {
              process.stdout.write(
                `\nThese ${m.contracts.length} files are ${Math.round(m.similarity * 100)}% the same text:\n`,
              );
              m.contracts.forEach((c, i) =>
                process.stdout.write(
                  `  ${i + 1}. ${c.file}${c.signals.length ? `  (${c.signals.join(', ')})` : ''}\n`,
                ),
              );
              const suggested = m.contracts.findIndex(
                (c) => c.contractId === m.keepContractId,
              );
              return pick(
                await ask(
                  suggested >= 0
                    ? `Merge into one contract, keeping ${suggested + 1} as the signed copy? [y/n, or the number of another copy to keep] `
                    : 'No copy reads as signed. Merge, keeping which? [number, or n] ',
                ),
                m.contracts.map((c) => c.contractId),
              );
            },
            decideLink: async (l) => {
              const named = `${l.reference.title}${l.reference.date ? ` dated ${l.reference.date}` : ''}`;
              if (l.parentId) {
                process.stdout.write(
                  `\n${l.childFile} names the ${named}: ${l.parentFile}\n`,
                );
                return pick(await ask('Link it under that agreement? [y/n] '), [
                  l.parentId,
                ]);
              }
              process.stdout.write(
                `\n${l.childFile} names the ${named}; ${l.match}.\n`,
              );
              if (!l.candidates.length) return { apply: false };
              l.candidateFiles.forEach((f, i) =>
                process.stdout.write(`  ${i + 1}. ${f}\n`),
              );
              return pick(
                await ask('Link it under which? [number, or n] '),
                l.candidates,
              );
            },
          }
        : acceptSuggested),
      log: (line) => process.stdout.write(`${line}\n`),
    });
    process.stdout.write(
      `\nMerged: ${result.merged} · linked: ${result.linked} · left for later: ${result.left}\n`,
    );
    return;
  }

  if (command === 'report') {
    const { workspace } = workspaceFromEnv();
    const data = await workspace.graphql<{
      migrationRun: { report: string | null } | null;
    }>(
      `query ($id: UUID!) { migrationRun(filter: { id: { eq: $id } }) { report } }`,
      { id: target },
    );
    process.stdout.write(
      `${data.migrationRun?.report ?? 'No report yet: the run has not finished.'}\n`,
    );
    return;
  }

  if (command !== 'run') fail(USAGE);
  if (!values.name && !values.resume)
    fail('A run needs --name, or --resume <runId>.');
  const { url, workspace } = workspaceFromEnv();
  const { root, files } = await surveyed(target);
  process.stdout.write(
    `${planText(plan(files, paceMs), root)}\n\nTarget workspace: ${url}\n`,
  );
  if (!values.yes) {
    if (!process.stdin.isTTY)
      fail('Not a terminal: pass --yes to import without the question.');
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    const answer = await rl.question(`Import into ${url}? [y/N] `);
    rl.close();
    if (!/^y(es)?$/i.test(answer.trim())) fail('Nothing imported.');
  }

  let stop = false;
  process.on('SIGINT', () => {
    if (stop) process.exit(130);
    stop = true;
    process.stderr.write(
      '\nStopping after this file. Ctrl-C again to quit at once.\n',
    );
  });
  const result = await runMigration(workspace, files, {
    name: values.name ?? '',
    source: root,
    resumeRunId: values.resume,
    limit: values.limit ? Number(values.limit) : undefined,
    paceMs,
    log: (line) => process.stdout.write(`${line}\n`),
    shouldStop: () => stop,
  });
  const reportPath = resolve(`migration-report-${result.runId}.md`);
  await writeFile(reportPath, result.report);
  process.stdout.write(
    `\n${result.report}\nRun ${result.runId}${result.interrupted ? ' stopped: resume with --resume ' + result.runId : ' finished'}. Report written to ${reportPath}\n`,
  );
};

main().catch((error) =>
  fail(error instanceof Error ? error.message : String(error)),
);
