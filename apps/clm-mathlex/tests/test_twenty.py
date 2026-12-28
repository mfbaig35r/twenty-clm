"""Reading Twenty CLM's REST API, against a recorded fake."""

from __future__ import annotations

import datetime as dt
import json
import urllib.parse
from pathlib import Path

import fixtures
import pytest

from clm_mathlex import __main__ as cli
from clm_mathlex.twenty import Twenty

BASE = "http://twenty.test"
VERSIONS = [
    {"id": "v-2", "versionNumber": 2, "fileName": "services-agreement.docx"},
    {"id": "v-1", "versionNumber": 1, "fileName": "draft.docx"},
]
PROPOSALS = [
    {
        "id": "p-law",
        "contractField": "governingLaw",
        "proposedValue": "Delaware",
        "quote": "governed by the laws of the State of Delaware",
        "status": "ACCEPTED",
        "documentVersionId": "v-2",
        "documentClauseId": "cl-12",
        "decidedAt": "2026-01-10T09:30:00.000Z",
    },
    {
        "id": "p-notice",
        "contractField": "noticePeriodDays",
        "proposedValue": None,
        "quote": None,
        "status": "PROPOSED",
        "documentVersionId": "v-2",
        "decidedAt": None,
    },
]
EVENTS = [
    {"eventType": "VERSION_DOWNLOADED", "detail": "{}"},
    {
        "eventType": "EXTRACTION_DECIDED",
        "detail": json.dumps(
            {"proposalId": "p-law", "decision": "ACCEPT", "actorMemberId": "m-1"}
        ),
    },
    {"eventType": "EXTRACTION_DECIDED", "detail": json.dumps({"proposalId": "x"})},
]


class Fake:
    """Twenty's answers by path; documentEvents comes in two pages."""

    def __init__(self) -> None:
        self.calls: list[tuple[str, str, dict[str, str]]] = []

    def __call__(
        self, method: str, url: str, headers: dict[str, str], body: bytes | None
    ) -> bytes:
        self.calls.append((method, url, headers))
        if url == "https://minio.test/signed":
            return fixtures.agreement()
        parsed = urllib.parse.urlparse(url)
        query = dict(urllib.parse.parse_qsl(parsed.query))
        path = parsed.path
        answer: object
        if path == "/rest/contracts/c-1":
            answer = {"data": {"contract": {"name": "Services Agreement"}}}
        elif path == "/rest/documentVersions":
            answer = {"data": {"documentVersions": VERSIONS}}
        elif path == "/rest/extractionProposals":
            answer = {"data": {"extractionProposals": PROPOSALS}}
        elif path == "/rest/documentEvents" and "starting_after" not in query:
            answer = {
                "data": {"documentEvents": EVENTS[:1]},
                "pageInfo": {"hasNextPage": True, "endCursor": "e-1"},
            }
        elif path == "/rest/documentEvents":
            answer = {"data": {"documentEvents": EVENTS[1:]}}
        elif path == "/rest/documentClauses/cl-12":
            answer = {"data": {"documentClause": {"text": "Governing Law. Delaware."}}}
        elif path == "/rest/workspaceMembers/m-1":
            answer = {"data": {"workspaceMember": {"userEmail": "pat@example.com"}}}
        elif path == "/s/storage/sign-download":
            assert json.loads(body or b"") == {"documentVersionId": "v-2"}
            answer = {"downloadUrl": "https://minio.test/signed"}
        else:
            raise AssertionError(url)
        return json.dumps(answer).encode()


def test_a_contract_its_latest_version_and_who_decided_what() -> None:
    fake = Fake()
    contract = Twenty(BASE + "/", "key", fake).contract("c-1")
    assert contract.name == "Services Agreement"
    assert contract.version.id == "v-2"
    law, notice = contract.proposals
    assert (law.decided_by, law.value, law.status) == (
        "pat@example.com",
        "Delaware",
        "ACCEPTED",
    )
    assert law.clause == "Governing Law. Delaware."
    assert (notice.decided_by, notice.value, notice.quote, notice.clause) == (
        None,
        "",
        "",
        "",
    )
    assert all(h["authorization"] == "Bearer key" for _, _, h in fake.calls)
    assert any("starting_after=e-1" in url for _, url, _ in fake.calls)


def test_a_contract_with_no_version_is_refused() -> None:
    fake = Fake()
    VERSIONS_BACKUP = list(VERSIONS)
    VERSIONS.clear()
    try:
        with pytest.raises(LookupError, match="no document version"):
            Twenty(BASE, "key", fake).contract("c-1")
    finally:
        VERSIONS.extend(VERSIONS_BACKUP)


def test_the_file_comes_by_a_presigned_link_without_the_token() -> None:
    fake = Fake()
    assert Twenty(BASE, "key", fake).download("v-2") == fixtures.agreement()
    assert fake.calls[-1] == ("GET", "https://minio.test/signed", {})


def test_export_from_the_command_line(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    monkeypatch.delenv("TWENTY_API_KEY", raising=False)
    monkeypatch.delenv("TWENTY_TOKEN", raising=False)
    assert cli.main(["export", "c-1", str(tmp_path)]) == 2
    monkeypatch.setenv("TWENTY_API_KEY", "key")
    fake = Fake()
    monkeypatch.setattr(
        cli,
        "Twenty",
        lambda url, token: Twenty(url, token, fake),
    )
    out = tmp_path / "bundle"
    assert cli.main(["export", "c-1", str(out), "--as-of", "2026-01-12"]) == 0
    report = json.loads(capsys.readouterr().out)
    assert report["claims"] == ["governing_law"]
    assert report["pending"] == ["noticePeriodDays (p-notice)"]
    assert fake.calls[0][1].startswith("http://localhost:2020/")
    assert (out / "bundle.json").is_file()
    monkeypatch.setenv("TWENTY_URL", BASE)
    assert cli.main(["export", "c-1", str(tmp_path / "again")]) == 0
    assert fake.calls[-1][1] == "https://minio.test/signed"
    assert (
        dt.date.today().isoformat() in (tmp_path / "again" / "bundle.json").read_text()
    )
