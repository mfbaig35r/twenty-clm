"""The Mathlex library packages this adapter checks against, as the bundle carries them.

``library/`` holds byte-for-byte copies of ``core`` 2.0.0 and ``example.clm-contract``
0.1.0 from the public Mathlex repository (``corpus/twenty-clm/library/``). A package's
``package.json`` names its files by path; its manifest names the same files by the
content address of their canonical JSON (``bundle.md``, ``manifest.v1``).
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from mathlex_kernel.core import canonical

LIBRARY = Path(__file__).parent / "library"
#: Manifest keys that name one file, and type or set entry keys that do.
FILE_KEYS = ("policy", "derivations", "data", "kinds")
ENTRY_KEYS = ("definition", "form_spec")


@dataclass(frozen=True)
class Package:
    name: str
    version: str
    manifest: str
    blobs: dict[str, bytes]


def load(name: str, version: str, root: Path = LIBRARY) -> Package:
    """A package's manifest address and every blob it names, the manifest's own and
    its imports' too; an import names the manifest it means by address."""
    folder = root / name / version
    source: dict[str, Any] = json.loads((folder / "package.json").read_bytes())
    blobs: dict[str, bytes] = {}

    def put(data: bytes) -> str:
        address = canonical.content_address(data)
        blobs[address] = data
        return address

    def json_file(relative: str) -> str:
        return put(canonical.dumps(json.loads((folder / relative).read_bytes())))

    manifest: dict[str, Any] = {"manifest": "1", **source}
    for entry in manifest.get("imports", []):
        imported = load(entry["package"], entry["version"], root)
        blobs.update(imported.blobs)
        entry["manifest"] = imported.manifest
    for key in FILE_KEYS:
        if key in manifest:
            manifest[key] = json_file(manifest[key])
    for group in ("types", "sets"):
        for entry in manifest.get(group, []):
            for key in ENTRY_KEYS:
                if key in entry:
                    entry[key] = json_file(entry[key])
            if "form" in entry:
                entry["form"] = put((folder / entry["form"]).read_bytes())
    return Package(name, version, put(canonical.dumps(manifest)), blobs)
