"""Synthetic contracts for the tests: a small docx, and Twenty CLM's view of it."""

from __future__ import annotations

import io
import zipfile
from xml.sax.saxutils import escape

from clm_mathlex.twenty import Contract, Proposal, Version

W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
CONTENT_TYPES = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    '<Default Extension="xml" ContentType="application/xml"/>'
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    "</Types>"
)
RELS = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
    "</Relationships>"
)


def docx(paragraphs: list[str]) -> bytes:
    """A minimal Word file: one run per paragraph."""
    body = "".join(
        f'<w:p><w:r><w:t xml:space="preserve">{escape(p)}</w:t></w:r></w:p>'
        for p in paragraphs
    )
    document = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        f'<w:document xmlns:w="{W}"><w:body>{body}</w:body></w:document>'
    )
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w") as package:
        for name, part in (
            ("[Content_Types].xml", CONTENT_TYPES),
            ("_rels/.rels", RELS),
            ("word/document.xml", document),
        ):
            package.writestr(zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0)), part)
    return out.getvalue()


AGREEMENT = [
    "Services Agreement",
    "This Services Agreement is entered into as of January 5, 2026 between "
    "Alder Example Corp. and Birch Example LLC.",
    "Fees. Customer will pay fees not exceeding $250,000.00 in total.",
    "Termination. Either party may terminate on 60 days' written notice.",
    "Governing Law. This Agreement is governed by the laws of the State of {law}.",
]


def agreement(law: str = "Delaware") -> bytes:
    return docx([p.format(law=law) for p in AGREEMENT])


VERSION = Version("v-2", 2, "services-agreement.docx")


def proposal(
    field: str,
    value: str,
    quote: str,
    status: str = "ACCEPTED",
    version_id: str = VERSION.id,
    decided_by: str | None = "reviewer@example.com",
    clause: str = "",
) -> Proposal:
    decided = status != "PROPOSED"
    return Proposal(
        id=f"p-{field}",
        field=field,
        value=value,
        quote=quote,
        status=status,
        clause=clause,
        version_id=version_id,
        decided_by=decided_by if decided else None,
        decided_at="2026-01-10T09:30:00.000Z" if decided else None,
    )


def contract(*proposals: Proposal) -> Contract:
    return Contract("c-1", "Services Agreement", VERSION, proposals)


CLEAN = (
    proposal(
        "counterpartyName",
        "Birch Example LLC",
        "between Alder Example Corp. and Birch Example LLC",
    ),
    proposal(
        "effectiveDate", "2026-01-05", "entered into as of January 5, 2026 between"
    ),
    proposal("noticePeriodDays", "60", "terminate on 60 days' written notice"),
    proposal(
        "governingLaw", "Delaware", "governed by the laws of the State of Delaware"
    ),
    proposal("value", "250000", "fees not exceeding $250,000.00 in total"),
)
