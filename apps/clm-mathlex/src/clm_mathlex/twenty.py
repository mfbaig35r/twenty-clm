"""What the adapter reads from Twenty CLM, through its REST API with an API key or a
member's token: a contract's latest document version and its file, its extraction
proposals in every status with the clause each cites, and who decided each one.

Reads only. Fetching the file asks the app for a presigned link, and the app records
that request in the contract's audit log as ``VERSION_DOWNLOADED``.
"""

from __future__ import annotations

import json
import urllib.parse
import urllib.request
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from typing import Any

#: method, URL, headers, body -> response body.
Fetch = Callable[[str, str, dict[str, str], bytes | None], bytes]
PAGE = 60


@dataclass(frozen=True)
class Version:
    id: str
    number: int
    file_name: str


@dataclass(frozen=True)
class Proposal:
    id: str
    field: str
    value: str
    quote: str
    status: str
    version_id: str | None
    #: The text of the clause the proposal cites, or empty.
    clause: str
    #: The deciding member's email, when a member decided it.
    decided_by: str | None
    decided_at: str | None


@dataclass(frozen=True)
class Contract:
    id: str
    name: str
    version: Version
    proposals: tuple[Proposal, ...]


def urlopen_fetch(
    method: str, url: str, headers: dict[str, str], body: bytes | None
) -> bytes:
    request = urllib.request.Request(url, data=body, method=method, headers=headers)
    with urllib.request.urlopen(request, timeout=30) as response:
        return bytes(response.read())


class Twenty:
    def __init__(self, base_url: str, token: str, fetch: Fetch = urlopen_fetch) -> None:
        self.base = base_url.rstrip("/")
        self.headers = {
            "authorization": f"Bearer {token}",
            "content-type": "application/json",
        }
        self.fetch = fetch

    def _json(self, method: str, path: str, body: object = None) -> Any:
        data = None if body is None else json.dumps(body).encode()
        return json.loads(self.fetch(method, self.base + path, self.headers, data))

    def _records(self, plural: str, query: dict[str, str]) -> Iterator[dict[str, Any]]:
        """Every record of a REST list, page by page."""
        after: str | None = None
        while True:
            params = {**query, "limit": str(PAGE)}
            if after is not None:
                params["starting_after"] = after
            answer = self._json(
                "GET", f"/rest/{plural}?{urllib.parse.urlencode(params)}"
            )
            yield from answer["data"][plural]
            page = answer.get("pageInfo") or {}
            if not page.get("hasNextPage"):
                return
            after = page["endCursor"]

    def contract(self, contract_id: str) -> Contract:
        """The contract, its latest version and every proposal with its decider."""
        of_contract = {"filter": f'contractId[eq]:"{contract_id}"'}
        record = self._json("GET", f"/rest/contracts/{contract_id}")["data"]["contract"]
        versions = list(
            self._records(
                "documentVersions",
                {**of_contract, "order_by": "versionNumber[DescNullsLast]"},
            )
        )
        if not versions:
            raise LookupError(f"contract {contract_id} has no document version")
        latest = versions[0]
        deciders: dict[str, str] = {}
        for event in self._records("documentEvents", of_contract):
            if event.get("eventType") != "EXTRACTION_DECIDED":
                continue
            detail = json.loads(event.get("detail") or "{}")
            if detail.get("actorMemberId"):
                deciders[detail["proposalId"]] = detail["actorMemberId"]
        emails: dict[str, str] = {}
        clauses: dict[str, str] = {}
        proposals = []
        for p in self._records("extractionProposals", of_contract):
            member = deciders.get(p["id"])
            if member is not None and member not in emails:
                emails[member] = self._json("GET", f"/rest/workspaceMembers/{member}")[
                    "data"
                ]["workspaceMember"]["userEmail"]
            cited = p.get("documentClauseId")
            if cited and cited not in clauses:
                clauses[cited] = str(
                    self._json("GET", f"/rest/documentClauses/{cited}")["data"][
                        "documentClause"
                    ].get("text")
                    or ""
                )
            proposals.append(
                Proposal(
                    id=p["id"],
                    field=p["contractField"],
                    value=str(p.get("proposedValue") or ""),
                    quote=str(p.get("quote") or ""),
                    status=p["status"],
                    version_id=p.get("documentVersionId"),
                    clause=clauses.get(cited, "") if cited else "",
                    decided_by=None if member is None else emails[member],
                    decided_at=p.get("decidedAt"),
                )
            )
        return Contract(
            id=contract_id,
            name=str(record.get("name") or ""),
            version=Version(
                latest["id"], int(latest["versionNumber"]), str(latest["fileName"])
            ),
            proposals=tuple(proposals),
        )

    def download(self, version_id: str) -> bytes:
        """The version's file, by a presigned link the app signs (and audits)."""
        signed = self._json(
            "POST", "/s/storage/sign-download", {"documentVersionId": version_id}
        )
        return self.fetch("GET", signed["downloadUrl"], {}, None)
