"""A Twenty CLM contract through the adapter and the public kernel, end to end."""

from __future__ import annotations

import datetime as dt
import json
from pathlib import Path
from typing import Any

import fixtures
import pytest
from mathlex_kernel import check

from clm_mathlex import export, library, locate
from clm_mathlex.__main__ import main
from clm_mathlex.twenty import Contract

AS_OF = dt.date(2026, 1, 12)
#: core 2.0.0's manifest address as the Mathlex corpus carries it: the vendored copy
#: and this loader make exactly the library's manifest.
CORE_MANIFEST = (
    "sha256:59e4122d8735237f73be7f6844575929eb07b589ff84465542da32337204f1e0"
)


def _verdict(contract: Contract, document: bytes, out: Path) -> dict[str, Any]:
    export.export(contract, document, out, AS_OF)
    result = check.check(out)
    assert result.verdict is not None, [f.message for f in result.failures]
    verdict: dict[str, Any] = result.verdict
    return verdict


def _rules(document: dict[str, Any]) -> list[str]:
    return [
        f["rule"].rsplit(".", 1)[1]
        for f in document["failures"]
        if f["code"] == "core.rule.false"
    ]


def test_the_vendored_core_is_the_librarys() -> None:
    assert library.load("core", "2.0.0").manifest == CORE_MANIFEST


def test_a_contract_whose_facts_were_all_accepted(tmp_path: Path) -> None:
    verdict = _verdict(
        fixtures.contract(*fixtures.CLEAN), fixtures.agreement(), tmp_path
    )
    assert verdict["rehearsal"] is True
    assert verdict["authority"]["id"] == "twenty-clm"
    document = verdict["documents"][0]
    assert document["status"] == "final_eligible"
    assert document["failures"] == []
    assert {c["claim"]: c["level"] for c in document["certificates"]} == {
        "counterparty_name": "Assumed",
        "effective_date": "Assumed",
        "notice_period_days": "Assumed",
        "governing_law": "Assumed",
        "value": "Assumed",
    }


def test_a_position_the_contract_breaks(tmp_path: Path) -> None:
    texas = tuple(
        fixtures.proposal(
            "governingLaw", "Texas", "governed by the laws of the State of Texas"
        )
        if p.field == "governingLaw"
        else p
        for p in fixtures.CLEAN
    )
    document = _verdict(
        fixtures.contract(*texas), fixtures.agreement("Texas"), tmp_path
    )["documents"][0]
    assert document["status"] == "draft"
    assert _rules(document) == [
        "governed-by-delaware-law",
        "governed-by-delaware-new-york-or-california-law",
    ]


def test_a_fact_the_document_shows_otherwise_is_open(tmp_path: Path) -> None:
    """A member accepted 45 days; the contract says 60. The claim sits on the quote."""
    wrong = tuple(
        fixtures.proposal(
            "noticePeriodDays", "45", "terminate on 60 days' written notice"
        )
        if p.field == "noticePeriodDays"
        else p
        for p in fixtures.CLEAN
    )
    document = _verdict(fixtures.contract(*wrong), fixtures.agreement(), tmp_path)[
        "documents"
    ][0]
    levels = {c["claim"]: c["level"] for c in document["certificates"]}
    assert levels["notice_period_days"] == "Open"
    assert document["status"] == "draft"


def test_what_is_left_out_and_why(tmp_path: Path) -> None:
    contract = fixtures.contract(
        fixtures.proposal(
            "governingLaw",
            "Delaware",
            "governed by the laws of the State of Delaware",
            status="PROPOSED",
        ),
        fixtures.proposal(
            "counterpartyName", "Birch Example LLC", "a quote the file never had"
        ),
        fixtures.proposal("effectiveDate", "soon", "entered into as of"),
        fixtures.proposal("value", "250000", "fees", version_id="v-1"),
        fixtures.proposal("endDate", "2027-01-05", "ends", decided_by=None),
        fixtures.proposal("autoRenew", "true", "renews"),
        fixtures.proposal("name", "Old title", "x", status="REJECTED"),
    )
    _, report = export.export(contract, fixtures.agreement(), tmp_path, AS_OF)
    assert report.to_json() == {
        "pending": ["governingLaw (p-governingLaw)"],
        "unlocated": ["counterpartyName (p-counterpartyName)"],
        "unreadable": ["effectiveDate (p-effectiveDate): 'soon'"],
        "no_member": ["endDate (p-endDate)"],
        "other_version": ["value (p-value)"],
        "not_in_type": ["autoRenew (p-autoRenew)", "name (p-name)"],
    }
    result = check.check(tmp_path)
    assert result.verdict is not None
    verdict: dict[str, Any] = result.verdict
    goals = [g["reason"] for g in verdict["documents"][0]["goals"]]
    assert any("governing_law" in reason for reason in goals)
    codes = {f["code"] for f in verdict["documents"][0]["failures"]}
    assert "core.rule.invalid" not in codes


@pytest.mark.parametrize(
    ("kind", "raw", "value"),
    [
        ("core.date", "2026-01-05T00:00:00.000Z", "2026-01-05"),
        ("core.integer", "60", 60),
        ("core.integer", "60.5", None),
        ("core.money.usd", "$1,250,000", "1250000.00"),
        ("core.money.usd", "a lot", None),
        ("core.text", "  Delaware ", "Delaware"),
        ("core.text", " ", None),
    ],
)
def test_values_as_the_type_reads_them(
    kind: str, raw: str, value: str | int | None
) -> None:
    assert export.value_of(kind, raw) == value


def test_a_value_is_found_inside_its_quote_whatever_the_spacing() -> None:
    paragraphs = locate.read(fixtures.agreement(), "a.docx")
    at = locate.find(
        paragraphs, "governed  by the\nlaws of the State of Delaware", "Delaware"
    )
    assert at is not None
    line = paragraphs[4].text
    assert line[at["start"] : at["end"]] == "Delaware"
    assert locate.find(paragraphs, "", "x") is None
    assert locate.shown("core.date", "2026-01-05") == "January 5, 2026"
    assert locate.shown("core.money.usd", "250000.00") == "$250,000.00"
    assert locate.media_type("a.txt") == "text/plain"
    with pytest.raises(ValueError, match="no reader"):
        locate.read(b"%PDF", "a.pdf")


def test_a_plain_text_contract_reads_too() -> None:
    paragraphs = locate.read(b"One.\n\nTwo.\n", "a.txt")
    assert [p.text for p in paragraphs] == ["One.", "Two."]


def test_the_command_line_checks_an_export(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    export.export(
        fixtures.contract(*fixtures.CLEAN), fixtures.agreement(), tmp_path, AS_OF
    )
    assert main(["check", str(tmp_path)]) == 0
    out = capsys.readouterr().out
    assert "Rehearsal" in out
    assert "contract: final_eligible (5 Assumed)" in out
    assert main(["check", str(tmp_path), "--json"]) == 0
    assert json.loads(capsys.readouterr().out)["rehearsal"] is True
    assert main(["check", str(tmp_path / "missing")]) == 1


def test_a_paraphrased_quote_is_found_through_its_cited_clause() -> None:
    """A model's quote that is not in the contract: the value is looked for in the
    paragraphs of the clause the proposal cites, whatever their spacing."""
    paragraphs = locate.read(
        fixtures.docx(
            [
                "Choice of Law.",
                "This Agreement shall be construed in accordance with the laws of "
                "the State of Delaware.",
                "Made effective on December\u00a030, 2025.",
            ]
        ),
        "a.docx",
    )
    clause = (
        "Choice of Law.\nThis Agreement shall be construed in accordance with the "
        "laws of the State of Delaware."
    )
    at = locate.find(paragraphs, "governed by Delaware law", "Delaware", clause)
    assert at is not None
    assert at["path"] == ["body", "p", 1]
    assert paragraphs[1].text[at["start"] : at["end"]] == "Delaware"
    at = locate.find(paragraphs, "governed by Texas law", "Texas", clause)
    assert at is not None
    assert (at["start"], at["end"]) == (0, len(paragraphs[1].text))
    assert locate.find(paragraphs, "governed by Delaware law", "Delaware") is None
    dated = locate.find(
        paragraphs, "effective on December 30, 2025.", "December 30, 2025"
    )
    assert dated is not None
    assert paragraphs[2].text[dated["start"] : dated["end"]] == "December\u00a030, 2025"


def test_a_contract_with_no_counterparty_can_be_final(tmp_path: Path) -> None:
    """The counterparty is optional: Twenty's extraction does not always propose it."""
    without = tuple(p for p in fixtures.CLEAN if p.field != "counterpartyName")
    document = _verdict(fixtures.contract(*without), fixtures.agreement(), tmp_path)[
        "documents"
    ][0]
    assert document["status"] == "final_eligible"
    assert "counterparty_name" not in {c["claim"] for c in document["certificates"]}


def test_an_end_date_before_the_effective_date(tmp_path: Path) -> None:
    """example.clm-contract 0.2.0's untiered rule, which Mathlex ADR 0018 allows."""
    paragraphs = [*fixtures.AGREEMENT, "Term. This Agreement ends on {end}."]
    document = fixtures.docx(
        [p.format(law="Delaware", end="June 30, 2025") for p in paragraphs]
    )
    early = fixtures.proposal("endDate", "2025-06-30", "ends on June 30, 2025")
    verdict = _verdict(fixtures.contract(*fixtures.CLEAN, early), document, tmp_path)
    assert _rules(verdict["documents"][0]) == ["end-not-before-effective"]
