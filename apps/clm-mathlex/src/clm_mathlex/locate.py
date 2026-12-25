"""Where a fact is in the contract, as the Mathlex kernel reads it.

The kernel locates a claim by a path to a paragraph of the document it reads and a
span in that paragraph's text. Twenty CLM's proposals carry the quote they came from,
cut from Twenty's own extracted text, so the quote is found again in the paragraphs
the kernel's reader gives, and the value's shown text inside it. Where the contract
shows the value differently from how the kernel renders it, the claim is placed on the
quote and the kernel reports the difference.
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


def find(paragraphs: list[Paragraph], quote: str, value: str) -> dict[str, Any] | None:
    """A span on ``value`` inside the first paragraph holding ``quote``; on the quote
    when the value is not shown there; None when no paragraph holds the quote."""
    needle = SPACE.sub(" ", quote).strip()
    if not needle:
        return None
    for paragraph in paragraphs:
        flat, where = _normal(paragraph.text)
        at = flat.find(needle)
        if at < 0:
            continue
        start = where[at]
        last = at + len(needle) - 1
        end = where[last] + 1
        inside = paragraph.text.find(value, start, end) if value else -1
        if inside >= 0:
            start, end = inside, inside + len(value)
        return {"path": list(paragraph.path), "start": start, "end": end}
    return None
