"""Start the single Synapse process using the same identity on every cold start."""

import json
import os
from pathlib import Path
import sys


def homeserver_config(domain, secrets, directory):
    api = f"https://matrix.{domain}"
    site = f"https://{domain}"
    if secrets["db_user"].split(".")[0] != "nolto_matrix":
        raise ValueError("A dedicated nolto_matrix database role is required")
    root_cert = "/etc/ssl/certs/ca-certificates.crt"
    if secrets.get("db_ca"):
        root_cert = str(directory / "postgres-ca.pem")
        Path(root_cert).write_text(secrets["db_ca"])

    return {
        "server_name": domain,
        "public_baseurl": api + "/",
        # Cloudflare probes the HTTP root before Synapse's health endpoint.
        # Element is advertised in discovery so the root can redirect locally.
        "signing_key": secrets["signing_key"],
        "macaroon_secret_key": secrets["macaroon_secret"],
        "form_secret": secrets["form_secret"],
        "report_stats": False,
        "enable_registration": False,
        "allow_guest_access": False,
        "password_config": {"enabled": False},
        "encryption_enabled_by_default_for_room_type": "invite",
        "url_preview_enabled": False,
        "max_upload_size": "16M",
        "media_store_path": str(directory / "media"),
        "media_storage_providers": [{
            "module": "s3_storage_provider.S3StorageProviderBackend",
            "store_local": True,
            "store_remote": True,
            "store_synchronous": True,
            "config": {
                "bucket": secrets["r2_bucket"],
                "region_name": "auto",
                "endpoint_url": secrets["r2_endpoint"],
                "access_key_id": secrets["r2_access_key_id"],
                "secret_access_key": secrets["r2_secret_access_key"],
            },
        }],
        "database": {
            "name": "psycopg2",
            "args": {
                "host": secrets["db_host"], "port": 5432, "database": "nolto_matrix",
                "user": secrets["db_user"], "password": secrets["db_password"],
                "sslmode": "verify-full", "sslrootcert": root_cert,
                "cp_min": 1, "cp_max": 4,
            },
        },
        "listeners": [{
            "port": 8008, "type": "http", "bind_addresses": ["0.0.0.0"],
            "tls": False, "x_forwarded": True,
            "resources": [{"names": ["client", "federation"], "compress": False}],
        }],
        "sso": {"client_whitelist": [f"https://chat.{domain}/"]},
        "oidc_providers": [{
            "idp_id": "nolto", "idp_name": "Nolto", "discover": False,
            "issuer": site, "authorization_endpoint": site + "/oauth/authorize",
            "token_endpoint": site + "/oauth/token",
            "userinfo_endpoint": site + "/api/v1/accounts/verify_credentials",
            "client_id": secrets["oauth_client_id"], "client_secret": secrets["oauth_client_secret"],
            "client_auth_method": "client_secret_post", "pkce_method": "always",
            "scopes": ["read:accounts"], "user_profile_method": "userinfo_endpoint",
            "allow_existing_users": False,
            "user_mapping_provider": {"config": {
                "subject_claim": "id", "localpart_template": "{{ user.username }}",
                "display_name_template": "{{ user.display_name }}",
            }},
        }],
    }


if __name__ == "__main__":
    os.umask(0o077)
    work = Path("/tmp/nolto-matrix")
    work.mkdir(mode=0o700, exist_ok=True)
    os.chdir(work)
    config = homeserver_config(os.environ["NOLTO_DOMAIN"], json.loads(os.environ.pop("MATRIX_SECRETS")), work)
    filename = work / "homeserver.json"
    filename.write_text(json.dumps(config))
    os.execv(sys.executable, [sys.executable, "-m", "synapse.app.homeserver", "-c", str(filename)])
