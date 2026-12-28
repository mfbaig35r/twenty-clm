"""Where a fact is in the contract, as the Mathlex kernel reads it.

The kernel locates a claim by a path to a paragraph of the document it reads and a
span in that paragraph's text. Twenty CLM's proposals carry the quote they came from,
cut from Twenty's own extracted text, so the quote is found again in the paragraphs
the kernel's reader gives, and the value's shown text inside it, whatever the whitespace. A
quote a model paraphrased is not in the contract; then the value is looked for in the
paragraphs of the clause the proposal cites. Where the contract shows the value
differently from how the kernel renders it, the claim is placed on the quote (or the
clause) and the kernel reports the difference.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from decimal import Decimal
from typing import Any

from mathlex_kernel.core import model
from mathlex_kernel.readers import docx, text

SPACE = re.compile(r"\s+")
MONTHS = (
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
)


@dataclass(frozen=True)
class Paragraph:
    path: tuple[str | int, ...]
    text: str


def read(data: bytes, file_name: str) -> list[Paragraph]:
    """The contract's paragraphs as the kernel reads them; docx and plain text."""
    suffix = file_name.lower().rsplit(".", 1)[-1]
    if suffix == "docx":
        document = docx.read(data)
    elif suffix == "txt":
        document = text.read(data)
    else:
        raise ValueError(f"the kernel has no reader for {file_name!r}")
    return [Paragraph(tuple(path), p.text) for path, p in model.paragraphs(document)]


def media_type(file_name: str) -> str:
    if file_name.lower().endswith(".docx"):
        return "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    return "text/plain"


def shown(kind: str, value: str) -> str:
    """How the kernel's ``core`` 2.0.0 renders a value of this kind."""
    if kind == "core.date":
        year, month, day = (int(x) for x in value.split("-"))
        return f"{MONTHS[month - 1]} {day}, {year}"
    if kind == "core.money.usd":
        return f"${Decimal(value):,.2f}"
    return value


def _normal(line: str) -> tuple[str, list[int]]:
    """The line with each run of whitespace one space, and where each character was."""
    out: list[str] = []
    where: list[int] = []
    for match in re.finditer(r"\s+|\S", line):
        out.append(" " if match.group().isspace() else match.group())
        where.append(match.start())
    return "".join(out), where


def _within(
    paragraph: Paragraph, needle: str, start: int, end: int
) -> tuple[int, int] | None:
    """Where ``needle`` is between ``start`` and ``end``, whatever the whitespace."""
    flat, where = _normal(paragraph.text)
    target = SPACE.sub(" ", needle).strip()
    if not target:
        return None
    lo = next((i for i, w in enumerate(where) if w >= start), len(where))
    at = flat.find(target, lo)
    if at < 0 or where[at + len(target) - 1] >= end:
        return None
    return where[at], where[at + len(target) - 1] + 1


def _span(paragraph: Paragraph, start: int, end: int) -> dict[str, Any]:
    return {"path": list(paragraph.path), "start": start, "end": end}


#: A paragraph this long, wholly inside the cited clause's text, is part of the clause.
CLAUSE_LINE = 20


def find(
    paragraphs: list[Paragraph], quote: str, value: str, clause: str = ""
) -> dict[str, Any] | None:
    """Where the contract shows ``value``, as the kernel reads it.

    First inside the first paragraph holding ``quote``; on the quote itself when the
    value is not shown there. When no paragraph holds the quote (a quote a model
    paraphrased), inside the paragraphs of the cited ``clause``; on the clause's first
    paragraph when the value is not shown there. None when neither is found."""
    for paragraph in paragraphs:
        found = _within(paragraph, quote, 0, len(paragraph.text))
        if found is not None:
            inside = _within(paragraph, value, *found)
            return _span(paragraph, *(inside or found))
    whole = SPACE.sub(" ", clause).strip()
    members = [
        p
        for p in paragraphs
        if len(line := SPACE.sub(" ", p.text).strip()) >= CLAUSE_LINE and line in whole
    ]
    for paragraph in members:
        inside = _within(paragraph, value, 0, len(paragraph.text))
        if inside is not None:
            return _span(paragraph, *inside)
    if members:
        return _span(members[0], 0, len(members[0].text))
    return None
