"""Check the real Synapse HTTP endpoints used by Cloudflare's container startup."""

import base64
import json
import secrets
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, ProxyHandler, build_opener

sys.path.insert(0, "/opt/nolto")
from start import homeserver_config

origin = "http://127.0.0.1:8008"


class LocalRedirects(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        target = urlsplit(newurl)
        if target.scheme != "http" or target.netloc != urlsplit(origin).netloc:
            raise RuntimeError("The readiness probe redirected outside the container")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


with tempfile.TemporaryDirectory() as tmp:
    directory = Path(tmp)
    seed = base64.b64encode(secrets.token_bytes(32)).decode().rstrip("=")
    values = dict.fromkeys(("db_host", "db_password", "r2_bucket", "r2_access_key_id",
                            "r2_secret_access_key", "oauth_client_id", "oauth_client_secret"), "fixture")
    values.update(db_user="nolto_matrix", r2_endpoint="http://127.0.0.1:1",
                  signing_key="ed25519 fixture " + seed, macaroon_secret=secrets.token_hex(32),
                  form_secret=secrets.token_hex(32))
    config = homeserver_config("nolto.invalid", values, directory)
    config["database"] = {"name": "sqlite3", "args": {"database": str(directory / "test.db")}}
    config["trusted_key_servers"] = []
    path = directory / "homeserver.json"
    path.write_text(json.dumps(config))
    with subprocess.Popen([sys.executable, "-m", "synapse.app.homeserver", "-c", str(path)], cwd=tmp) as server:
        try:
            client = build_opener(ProxyHandler({}), LocalRedirects())
            for attempt in range(120):
                if server.poll() is not None:
                    raise RuntimeError("Synapse exited during startup")
                try:
                    with client.open(origin + "/health", timeout=1) as response:
                        assert response.status == 200
                    break
                except URLError:
                    if attempt == 119:
                        raise
                    time.sleep(0.25)
            with client.open(origin + "/", timeout=5) as root:
                assert root.status == 200
            with client.open(origin + "/_matrix/client/versions", timeout=5) as versions:
                assert json.load(versions)["versions"]
        finally:
            server.terminate()
