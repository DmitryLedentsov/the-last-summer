"""Verify rendered DPM config; pass docker compose config --format json on stdin."""
import json
import sys

cfg = json.load(sys.stdin)
s = cfg["services"]
assert set(s) == {"postgres", "main", "game", "frontend"}
for name, spec in s.items():
    assert not spec.get("ports"), name
    assert "healthcheck" in spec, name
    assert spec.get("restart", "no") == "no", name
    assert spec.get("networks", {}).get("dpm-proxy") is None or name == "frontend", name
    if name != "frontend":
        assert "dpm-proxy" not in spec.get("networks", {}), name
    assert "MF_GITHUB_TOKEN" not in spec.get("environment", {}), name
assert cfg["networks"]["dpm-proxy"]["external"]
assert "postgres-data" in cfg["volumes"]
assert s["main"]["depends_on"]["postgres"]["condition"] == "service_healthy"
assert s["game"]["depends_on"]["main"]["condition"] == "service_healthy"
assert all(s["frontend"]["depends_on"][name]["condition"] == "service_healthy" for name in ("main", "game"))
assert s["game"]["environment"]["MF_GAME_SERVICE_PUBLIC_HTTP_URL"] == "http://game:8082"
assert s["game"]["environment"]["MF_GAME_SERVICE_PUBLIC_WS_URL"] == "https://lastsummer.example.com"
labels = s["frontend"]["labels"]
for route in ("lastsummer-http", "lastsummer-https"):
    assert labels[f"traefik.http.routers.{route}.rule"] == "Host(\x60lastsummer.example.com\x60)"
    assert int(labels[f"traefik.http.routers.{route}.priority"]) > 300
assert labels["traefik.http.routers.lastsummer-https.tls.certresolver"] == "letsencrypt"
assert cfg["secrets"]["mf_github_token"]["environment"] == "MF_GITHUB_TOKEN"
print("DPM Compose contract OK: isolated services, persistent PostgreSQL, readiness, domain-scoped TLS, internal HTTP and public WebSocket.")
