"""A Twenty CLM contract as a Mathlex bundle (Mathlex M6 PR 6.4c).

Each fact a workspace member accepted becomes a ``decided`` claim of
``example.clm-contract.contract``, located in the latest version's file and resting
on a sign-off in that member's name. A fact still awaiting a decision is left out: if
the type requires it, the verdict's goal list says so. The trust root is a rehearsal
issued under Twenty CLM's own authority statement, which approves the two library
packages itself and assumes the exported file is the contract's latest version, so no
verdict from it can make a real final.
"""

from __future__ import annotations

import datetime as dt
import json
import re
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation
from pathlib import Path
from typing import Any

from mathlex_kernel.core import canonical

from clm_mathlex import library, locate
from clm_mathlex.twenty import Contract, Proposal

PACKAGES = (("core", "2.0.0"), ("example.clm-contract", "0.1.0"))
TYPE = "example.clm-contract.contract@0.1.0"
DOCUMENT = "contract"
AUTHORITY = "twenty-clm"
REHEARSAL = "twenty-clm-rehearsal"
STATEMENT = Path(__file__).parent / "statement.json"
#: Twenty CLM's proposable contract fields the type declares: claim id and kind.
FIELDS = {
    "counterpartyName": ("counterparty_name", "core.party.name"),
    "effectiveDate": ("effective_date", "core.date"),
    "endDate": ("end_date", "core.date"),
    "noticePeriodDays": ("notice_period_days", "core.integer"),
    "governingLaw": ("governing_law", "core.text"),
    "value": ("value", "core.money.usd"),
}
ISO_DATE = re.compile(r"^\d{4}-\d{2}-\d{2}")


@dataclass
class Report:
    """What became a claim, and why anything else did not."""

    claims: list[str] = field(default_factory=list)
    pending: list[str] = field(default_factory=list)
    unlocated: list[str] = field(default_factory=list)
    unreadable: list[str] = field(default_factory=list)
    no_member: list[str] = field(default_factory=list)
    other_version: list[str] = field(default_factory=list)
    not_in_type: list[str] = field(default_factory=list)

    def to_json(self) -> dict[str, list[str]]:
        return {k: v for k, v in vars(self).items() if v}


def value_of(kind: str, raw: str) -> str | int | None:
    """Twenty's proposed value as the claim's value, or None when it does not read."""
    text = raw.strip()
    try:
        if kind == "core.date":
            return text[:10] if ISO_DATE.match(text) else None
        if kind == "core.integer":
            number = Decimal(text)
            return int(number) if number == number.to_integral_value() else None
        if kind == "core.money.usd":
            return f"{Decimal(text.replace('$', '').replace(',', '')):.2f}"
    except InvalidOperation:
        return None
    return text or None


def timestamp(value: str) -> str:
    """An ISO instant as the records schema writes it: seconds, UTC, ``Z``."""
    moment = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
    return moment.astimezone(dt.UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def decided(contract: Contract, report: Report) -> dict[str, tuple[Proposal, str, str]]:
    """Each field's latest acceptance on the latest version, by field, with who
    accepted it and when."""
    chosen: dict[str, tuple[Proposal, str, str]] = {}
    for p in sorted(contract.proposals, key=lambda p: p.decided_at or ""):
        if p.field not in FIELDS:
            report.not_in_type.append(f"{p.field} ({p.id})")
        elif p.status == "PROPOSED":
            report.pending.append(f"{p.field} ({p.id})")
        elif p.status != "ACCEPTED":
            continue
        elif p.version_id != contract.version.id:
            report.other_version.append(f"{p.field} ({p.id})")
        elif p.decided_by is None or p.decided_at is None:
            report.no_member.append(f"{p.field} ({p.id})")
        else:
            chosen[p.field] = (p, p.decided_by, p.decided_at)
    return chosen


def export(
    contract: Contract, document: bytes, out: Path, as_of: dt.date
) -> tuple[str, Report]:
    """Write the bundle into ``out``; its address and what became of each fact."""
    report = Report()
    paragraphs = locate.read(document, contract.version.file_name)
    blobs: dict[str, bytes] = {}

    def put(data: bytes) -> str:
        address = canonical.content_address(data)
        blobs[address] = data
        return address

    def record(value: dict[str, Any]) -> str:
        return put(canonical.dumps(value))

    claims: list[dict[str, Any]] = []
    signoffs: list[str] = []
    for name, (p, by, when) in decided(contract, report).items():
        claim_id, kind = FIELDS[name]
        value = value_of(kind, p.value)
        if value is None:
            report.unreadable.append(f"{name} ({p.id}): {p.value!r}")
            continue
        at = locate.find(paragraphs, p.quote, locate.shown(kind, str(value)), p.clause)
        if at is None:
            report.unlocated.append(f"{name} ({p.id})")
            continue
        signoff = record(
            {
                "signoff": "1",
                "by": by,
                "role": "approver",
                "at": timestamp(when),
                "covers": {
                    "kind": "claim",
                    "document": DOCUMENT,
                    "claim": claim_id,
                    "value": value,
                },
                "bound": {},
            }
        )
        signoffs.append(signoff)
        claims.append(
            {
                "id": claim_id,
                "type": "decided",
                "kind": kind,
                "at": at,
                "value": value,
                "evidence": {"signoff": signoff},
            }
        )
        report.claims.append(claim_id)

    issued = f"{as_of.isoformat()}T00:00:00Z"
    entries = []
    for name, version in PACKAGES:
        package = library.load(name, version)
        blobs.update(package.blobs)
        entries.append(
            {"package": name, "version": version, "manifest": package.manifest}
        )
        signoffs.append(
            record(
                {
                    "signoff": "1",
                    "by": REHEARSAL,
                    "role": "rehearsal",
                    "at": issued,
                    "covers": {
                        "kind": "package",
                        "package": name,
                        "version": version,
                        "manifest": package.manifest,
                    },
                    "bound": {},
                }
            )
        )
    currency = record(
        {
            "assumption": "1",
            "name": "core.source_currency",
            "by": REHEARSAL,
            "role": "approver",
            "at": issued,
            "statement": (
                f"The file is version {contract.version.number}, the contract's "
                "latest in Twenty CLM when it was exported."
            ),
            "covers": {"documents": [DOCUMENT]},
        }
    )
    statement = put(canonical.dumps(json.loads(STATEMENT.read_bytes())))
    root = record(
        {
            "trust_root": "1",
            "authority": {"kind": "rehearsal", "id": AUTHORITY, "statement": statement},
            "issued_at": issued,
            "approvers": [{"by": REHEARSAL, "namespace": "*", "role": "rehearsal"}],
            "records": [*signoffs, currency],
        }
    )
    ir = record(
        {
            "ir": "1",
            "document_type": TYPE,
            "producer": {"name": "clm-mathlex", "version": "0.1.0"},
            "claims": claims,
        }
    )
    bundle = {
        "mathlex_bundle": "1",
        "purpose": "draft",
        "as_of": as_of.isoformat(),
        "documents": [
            {
                "id": DOCUMENT,
                "type": TYPE,
                "media_type": locate.media_type(contract.version.file_name),
                "file": put(document),
                "ir": ir,
            }
        ],
        "sources": [],
        "library": entries,
        "signoffs": signoffs,
        "assumptions": [currency],
        "trust_root": root,
    }
    (out / "blobs").mkdir(parents=True, exist_ok=True)
    for address, data in blobs.items():
        (out / "blobs" / address.removeprefix("sha256:")).write_bytes(data)
    data = canonical.dumps(bundle)
    (out / "bundle.json").write_bytes(data)
    return canonical.content_address(data), report
