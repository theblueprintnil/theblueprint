from __future__ import annotations

import socket
import urllib.request
from urllib.parse import urlsplit

import httpx

from .config import get_settings


def _target() -> tuple[str, str, int]:
    base = get_settings().omni_route_base_url.rstrip("/")
    parts = urlsplit(base)
    host = parts.hostname or ""
    port = parts.port or (443 if parts.scheme == "https" else 80)
    return base, host, port


def _raw_connect(host: str, port: int) -> list[dict]:
    out: list[dict] = []
    seen: set[tuple[str, str]] = set()
    try:
        infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except OSError as exc:
        return [{"resolve_error": f"{type(exc).__name__}: {exc}"}]
    for af, _type, _proto, _canon, sa in infos:
        fam = "IPv6" if af == socket.AF_INET6 else "IPv4"
        key = (fam, sa[0])
        if key in seen:
            continue
        seen.add(key)
        entry: dict = {"family": fam, "addr": sa[0]}
        sock = socket.socket(af, socket.SOCK_STREAM)
        sock.settimeout(5)
        try:
            sock.connect(sa)
            entry["connect"] = "OK"
        except OSError as exc:
            entry["connect"] = f"{type(exc).__name__} errno={exc.errno} {exc.strerror}"
        finally:
            sock.close()
        out.append(entry)
    return out


def _try(label: str, get) -> dict:
    try:
        return {"status": get()}
    except Exception as exc:
        return {"error": f"{type(exc).__name__}: {str(exc)[:220]}"}


def run_diagnostics() -> dict:
    base, host, port = _target()
    url = f"{base}/models"
    report: dict = {"base": base, "host": host, "port": port, "raw": _raw_connect(host, port)}

    def plain() -> int:
        with httpx.Client(timeout=8.0, trust_env=False) as client:
            return client.get(url).status_code

    def pinned() -> int:
        transport = httpx.HTTPTransport(local_address="0.0.0.0", retries=2)
        with httpx.Client(transport=transport, timeout=8.0, trust_env=False) as client:
            return client.get(url).status_code

    def v4only() -> int:
        original = socket.getaddrinfo

        def _v4(h, p, family=0, type=0, proto=0, flags=0):
            return original(h, p, socket.AF_INET, type, proto, flags)

        socket.getaddrinfo = _v4
        try:
            with httpx.Client(timeout=8.0, trust_env=False) as client:
                return client.get(url).status_code
        finally:
            socket.getaddrinfo = original

    report["httpx_plain"] = _try("plain", plain)
    report["httpx_pinned"] = _try("pinned", pinned)
    report["httpx_v4only"] = _try("v4only", v4only)
    return report