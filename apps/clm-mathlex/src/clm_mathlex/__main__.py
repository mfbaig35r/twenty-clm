"""``clm-mathlex``: export a Twenty CLM contract as a Mathlex bundle, and check one.

    clm-mathlex export CONTRACT_ID OUT [--url URL] [--as-of YYYY-MM-DD]
    clm-mathlex check BUNDLE [--json]

``export`` reads Twenty with the token in ``TWENTY_API_KEY`` (or ``TWENTY_TOKEN``) at
``--url`` (default ``TWENTY_URL``, else http://localhost:2020), writes the bundle into
OUT, and prints what became of each fact. ``check`` runs the public Mathlex kernel on
a bundle and prints each document's status, findings and goals, or the verdict.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sys
from pathlib import Path
from typing import Any

from mathlex_kernel import check as kernel

from clm_mathlex import export
from clm_mathlex.twenty import Twenty


def _export(args: argparse.Namespace) -> int:
    token = os.environ.get("TWENTY_API_KEY") or os.environ.get("TWENTY_TOKEN")
    if not token:
        sys.stderr.write("clm-mathlex export: set TWENTY_API_KEY or TWENTY_TOKEN\n")
        return 2
    url = args.url or os.environ.get("TWENTY_URL") or "http://localhost:2020"
    twenty = Twenty(url, token)
    contract = twenty.contract(args.contract)
    document = twenty.download(contract.version.id)
    as_of = dt.date.fromisoformat(args.as_of) if args.as_of else dt.date.today()
    address, report = export.export(contract, document, Path(args.out), as_of)
    sys.stdout.write(
        json.dumps(
            {"bundle": address, "contract": contract.id, **report.to_json()}, indent=2
        )
        + "\n"
    )
    return 0


def _check(args: argparse.Namespace) -> int:
    result = kernel.check(Path(args.bundle))
    if result.verdict is None:
        for failure in result.failures:
            sys.stderr.write(f"{failure.code}: {failure.message}\n")
        return 1
    if args.json:
        sys.stdout.write(result.canonical.decode() + "\n")
        return 0
    verdict: dict[str, Any] = result.verdict
    if verdict["rehearsal"]:
        sys.stdout.write("Rehearsal: this verdict can never make a real final.\n")
    for document in verdict["documents"]:
        levels: dict[str, int] = {}
        for certificate in document["certificates"]:
            levels[certificate["level"]] = levels.get(certificate["level"], 0) + 1
        counted = ", ".join(f"{n} {level}" for level, n in sorted(levels.items()))
        sys.stdout.write(f"{document['id']}: {document['status']} ({counted})\n")
        for failure in document["failures"]:
            about = failure.get("rule") or failure.get("claim") or ""
            sys.stdout.write(f"  {failure['code']} {about}: {failure['message']}\n")
        for goal in document["goals"]:
            sys.stdout.write(f"  goal: {goal.get('reason', '')}\n")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="clm-mathlex", description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    exporting = commands.add_parser("export", help="a contract as a Mathlex bundle")
    exporting.add_argument("contract")
    exporting.add_argument("out")
    exporting.add_argument("--url")
    exporting.add_argument("--as-of")
    checking = commands.add_parser("check", help="check a bundle with the kernel")
    checking.add_argument("bundle")
    checking.add_argument("--json", action="store_true")
    args = parser.parse_args(argv)
    return _export(args) if args.command == "export" else _check(args)


if __name__ == "__main__":
    sys.exit(main())
