"""Prepare the first deployment's Wrangler secrets file without printing credentials."""

import argparse
import base64
from getpass import getpass
import json
import os
from pathlib import Path
import secrets
from urllib.request import Request, urlopen


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path, help="new file outside the repository")
    parser.add_argument("--domain", default="nolto.social", help="permanent Nolto domain")
    args = parser.parse_args()
    domain = args.domain
    settings = {
        "db_host": input("Supabase database or session-pooler host: ").strip(),
        "db_user": input("Matrix database user (nolto_matrix or nolto_matrix.PROJECT_REF): ").strip(),
        "db_password": getpass("Matrix database password: "),
        "r2_bucket": input("Private R2 bucket name: ").strip(),
        "r2_endpoint": input("R2 HTTPS S3 endpoint: ").strip(),
        "r2_access_key_id": getpass("Bucket-scoped R2 access key ID: "),
        "r2_secret_access_key": getpass("Bucket-scoped R2 secret key: "),
    }
    if not all(settings.values()) or settings["db_user"].split(".")[0] != "nolto_matrix":
        parser.error("Provide all settings and use the dedicated Matrix role.")
    ca_file = input("Postgres root CA file (Enter to use system CAs): ").strip()
    if ca_file:
        settings["db_ca"] = Path(ca_file).read_text()

    seed = base64.b64encode(secrets.token_bytes(32)).decode().rstrip("=")
    settings.update(signing_key=f"ed25519 nolto1 {seed}", macaroon_secret=secrets.token_hex(32),
                    form_secret=secrets.token_hex(32))
    # Reserve the path first. A rerun must never replace a server identity.
    fd = os.open(args.file, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    with os.fdopen(fd, "w") as out:
        try:
            request = Request(f"https://{domain}/api/v1/apps", headers={"Content-Type": "application/json"},
                              data=json.dumps({
                                  "client_name": "Nolto Matrix", "website": f"https://chat.{domain}",
                                  "redirect_uris": f"https://matrix.{domain}/_synapse/client/oidc/callback",
                                  "scopes": "read:accounts",
                              }).encode())
            with urlopen(request, timeout=20) as response:
                oauth = json.load(response)
            settings.update(oauth_client_id=oauth["client_id"], oauth_client_secret=oauth["client_secret"])
            json.dump({"MATRIX_SECRETS": json.dumps(settings)}, out)
        except Exception:
            args.file.unlink()
            raise


if __name__ == "__main__":
    main()
