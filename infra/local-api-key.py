"""Mint a Twenty API key for a local twenty-app-dev instance (seeded Apple workspace).

Usage: python3 infra/local-api-key.py [http://localhost:2020] > .twenty-local-api-key
       python3 infra/local-api-key.py [base] --access-token   # 30-minute user token, for calling /s/ routes
Dev-only: uses the image's seeded user. Never point this at a real workspace.
"""
import json
import sys
import urllib.request

ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
BASE = ARGS[0] if ARGS else "http://localhost:2020"
WANT_ACCESS_TOKEN = "--access-token" in sys.argv
SEEDED_API_KEY_ID = "20202020-f401-4d8a-a731-64d007c27bad"


def gql(query: str, token: str | None = None) -> dict:
    body = json.dumps({"query": query}).encode()
    req = urllib.request.Request(f"{BASE}/metadata", data=body, headers={"content-type": "application/json"})
    if token:
        req.add_header("authorization", f"Bearer {token}")
    with urllib.request.urlopen(req) as r:
        out = json.load(r)
    if out.get("errors"):
        raise SystemExit(f"GraphQL error: {json.dumps(out['errors'])[:500]}")
    return out["data"]


login = gql(
    f'mutation {{ getLoginTokenFromCredentials(email:"tim@apple.dev", password:"tim@apple.dev", origin:"{BASE}") {{ loginToken {{ token }} }} }}'
)["getLoginTokenFromCredentials"]["loginToken"]["token"]
access = gql(
    f'mutation {{ getAuthTokensFromLoginToken(loginToken:"{login}", origin:"{BASE}") {{ tokens {{ accessOrWorkspaceAgnosticToken {{ token }} }} }} }}'
)["getAuthTokensFromLoginToken"]["tokens"]["accessOrWorkspaceAgnosticToken"]["token"]
if WANT_ACCESS_TOKEN:
    sys.stdout.write(access)
    raise SystemExit(0)
key = gql(
    f'mutation {{ generateApiKeyToken(apiKeyId:"{SEEDED_API_KEY_ID}", expiresAt:"2126-11-10T05:01:48.397Z") {{ token }} }}',
    access,
)["generateApiKeyToken"]["token"]
sys.stdout.write(key)
