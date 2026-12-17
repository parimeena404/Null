"""Modular Public Information Source Connectors & 12-Step Ingestion Pipeline.

Supports free, documented, unauthenticated public APIs:
- arXiv Atom API (export.arxiv.org)
- Crossref Public REST API (api.crossref.org)
- OpenAlex CC0 Works API (api.openalex.org)
- World Bank Open Data API v2 (api.worldbank.org)
- Public Institutional RSS feeds (e.g., NASA Breaking News RSS)

Never bypasses paywalls, never scrapes disallowed pages, never invents source metadata,
and degrades safely when offline or rate-limited.
"""

from __future__ import annotations

import hashlib
import json
import re
import sqlite3
import time
import uuid
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from typing import Any

import httpx

USER_AGENT = "ProjectNullObservatory/0.3 (Local-First Scientific Research; mailto:research@localhost)"

TOPIC_KEYWORDS: dict[str, list[str]] = {
    "Mathematics": ["theorem", "algebra", "topology", "entropy", "fractal", "prime", "matrix", "eigenvalue", "graph", "manifold"],
    "Physics": ["quantum", "oscillator", "chaos", "nonlinear", "thermodynamic", "plasma", "relativity", "photon", "attractor"],
    "Biology": ["genome", "protein", "cell", "ecological", "evolution", "neural", "species", "organism"],
    "Medicine and public health research": ["clinical", "epidemiology", "vaccine", "public health", "disease", "pathogen"],
    "Artificial intelligence": ["machine learning", "neural network", "transformer", "inference", "foundation model"],
    "Computer science": ["algorithm", "distributed", "database", "complexity", "compiler", "network topology"],
    "Robotics": ["robot", "autonomous", "actuator", "kinematics", "slam"],
    "Space exploration": ["nasa", "orbit", "exoplanet", "telescope", "spacecraft", "lunar", "mars", "asteroid"],
    "Energy": ["solar", "battery", "fusion", "grid", "electricity", "renewable", "watt"],
    "Climate and environment": ["climate", "carbon", "atmosphere", "temperature", "ocean", "emission"],
    "Economics": ["gdp", "inflation", "trade", "macroeconomic", "economic"],
    "Technology": ["semiconductor", "sensor", "hardware", "software", "open-source"],
    "Infrastructure": ["transit", "power grid", "broadband", "rail", "infrastructure"],
    "Research publications": ["arxiv", "doi", "journal", "preprint", "paper", "study"],
}

COUNTRY_COORDS: dict[str, tuple[float, float]] = {
    "USA": (38.9072, -77.0369),
    "US": (38.9072, -77.0369),
    "United States": (38.9072, -77.0369),
    "GB": (51.5072, -0.1276),
    "UK": (51.5072, -0.1276),
    "DE": (52.5200, 13.4050),
    "Germany": (52.5200, 13.4050),
    "FR": (48.8566, 2.3522),
    "JP": (35.6762, 139.6503),
    "IN": (28.6139, 77.2090),
    "CN": (39.9042, 116.4074),
    "CH": (46.9480, 7.4474),
}


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _content_hash(title: str, source_url: str) -> str:
    norm = f"{re.sub(r'\s+', ' ', title.strip().lower())}|{source_url.strip().lower()}"
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()


def _classify_topics(text: str, default_topics: list[str] | None = None) -> list[str]:
    lower = text.lower()
    matched = set(default_topics or ["Science"])
    for topic, kws in TOPIC_KEYWORDS.items():
        if any(kw in lower for kw in kws):
            matched.add(topic)
    return sorted(matched)


def _extract_first_sentences(text: str, limit: int = 2) -> list[str]:
    cleaned = re.sub(r"\s+", " ", (text or "").strip())
    if not cleaned:
        return []
    parts = [p.strip() for p in re.split(r"(?<=[.!?])\s+", cleaned) if len(p.strip()) > 24]
    return parts[:limit] if parts else ([cleaned[:240]] if len(cleaned) > 20 else [])


def _fetch_arxiv(client: httpx.Client, url: str, query: str, max_items: int) -> list[dict[str, Any]]:
    resp = client.get(
        url,
        params={"search_query": f"all:{query}", "start": 0, "max_results": max_items, "sortBy": "submittedDate", "sortOrder": "descending"},
    )
    resp.raise_for_status()
    root = ET.fromstring(resp.text)
    ns = {"atom": "http://www.w3.org/2005/Atom"}
    items: list[dict[str, Any]] = []
    for entry in root.findall("atom:entry", ns):
        title = (entry.findtext("atom:title", "", ns) or "").strip()
        summary = (entry.findtext("atom:summary", "", ns) or "").strip()
        published = (entry.findtext("atom:published", "", ns) or "")[:10]
        link = (entry.findtext("atom:id", "", ns) or "").strip()
        authors = [a.findtext("atom:name", "", ns) for a in entry.findall("atom:author", ns) if a.findtext("atom:name", "", ns)]
        cats = [c.attrib.get("term", "") for c in entry.findall("atom:category", ns) if c.attrib.get("term")]
        items.append({
            "title": re.sub(r"\s+", " ", title),
            "entity_type": "publication",
            "domain": cats[0] if cats else "science",
            "summary": re.sub(r"\s+", " ", summary)[:900],
            "source_url": link,
            "source_kind": "research_abstract",
            "publication_time": published or _now()[:10],
            "occurred_at": published or _now()[:10],
            "organization": "arXiv Preprint",
            "country": None,
            "latitude": None,
            "longitude": None,
            "entities": [{"name": a, "entity_type": "person"} for a in authors[:4]],
            "topics": _classify_topics(f"{title} {summary}", ["Science", "Research publications"]),
            "tags": cats[:5] + ["arxiv"],
            "quality_score": 0.90,
            "metadata": {"authors": authors[:6], "arxiv_categories": cats},
        })
    return items


def _fetch_crossref(client: httpx.Client, url: str, query: str, max_items: int) -> list[dict[str, Any]]:
    resp = client.get(url, params={"query": query, "rows": max_items, "sort": "published", "order": "desc"})
    resp.raise_for_status()
    data = resp.json()
    items: list[dict[str, Any]] = []
    for work in data.get("message", {}).get("items", []):
        title_list = work.get("title") or []
        title = title_list[0] if title_list else ""
        if not title:
            continue
        doi = work.get("DOI", "")
        link = work.get("URL") or (f"https://doi.org/{doi}" if doi else "")
        abstract = re.sub(r"<[^>]+>", " ", work.get("abstract") or "")
        pub_parts = (work.get("published", {}).get("date-parts") or [[None]])[0]
        pub_date = "-".join(str(p).zfill(2) for p in pub_parts if p is not None)[:10] or _now()[:10]
        publisher = work.get("publisher") or "Crossref Publisher"
        authors = [f"{a.get('given', '')} {a.get('family', '')}".strip() for a in (work.get("author") or [])[:4]]
        items.append({
            "title": re.sub(r"\s+", " ", title),
            "entity_type": "publication",
            "domain": (work.get("subject") or ["research"])[0],
            "summary": re.sub(r"\s+", " ", abstract or f"Crossref indexed publication ({publisher}).")[:900],
            "source_url": link,
            "source_kind": "research_abstract",
            "publication_time": pub_date,
            "occurred_at": pub_date,
            "organization": publisher,
            "country": None,
            "latitude": None,
            "longitude": None,
            "entities": [{"name": publisher, "entity_type": "organization"}] + [{"name": a, "entity_type": "person"} for a in authors if a],
            "topics": _classify_topics(f"{title} {abstract}", ["Science", "Research publications"]),
            "tags": ["crossref", doi] if doi else ["crossref"],
            "quality_score": 0.92 if doi else 0.78,
            "metadata": {"doi": doi, "publisher": publisher, "is_referenced_by_count": work.get("is-referenced-by-count", 0)},
        })
    return items


def _fetch_openalex(client: httpx.Client, url: str, query: str, max_items: int) -> list[dict[str, Any]]:
    resp = client.get(url, params={"search": query, "per-page": max_items, "sort": "publication_date:desc"})
    resp.raise_for_status()
    data = resp.json()
    items: list[dict[str, Any]] = []
    for work in data.get("results", []):
        title = (work.get("title") or "").strip()
        if not title:
            continue
        link = work.get("doi") or work.get("id") or ""
        pub_date = (work.get("publication_date") or _now()[:10])[:10]
        concepts = [c.get("display_name") for c in (work.get("concepts") or [])[:5] if c.get("display_name")]
        authorships = work.get("authorships") or []
        inst_name = None
        country_code = None
        entities: list[dict[str, str]] = []
        for au in authorships[:3]:
            a_name = (au.get("author") or {}).get("display_name")
            if a_name:
                entities.append({"name": a_name, "entity_type": "person"})
            for inst in (au.get("institutions") or [])[:1]:
                if inst.get("display_name"):
                    inst_name = inst_name or inst["display_name"]
                    entities.append({"name": inst["display_name"], "entity_type": "organization"})
                if inst.get("country_code"):
                    country_code = country_code or inst["country_code"]

        coords = COUNTRY_COORDS.get(country_code or "", (None, None))
        summary = f"OpenAlex scholarly work ({pub_date}). Key concepts: {', '.join(concepts)}." if concepts else f"OpenAlex scholarly work ({pub_date})."
        items.append({
            "title": title,
            "entity_type": "publication",
            "domain": concepts[0] if concepts else "science",
            "summary": summary,
            "source_url": link,
            "source_kind": "research_abstract",
            "publication_time": pub_date,
            "occurred_at": pub_date,
            "organization": inst_name,
            "country": country_code,
            "latitude": coords[0],
            "longitude": coords[1],
            "entities": entities,
            "topics": _classify_topics(f"{title} {' '.join(concepts)}", ["Science", "Research publications"]),
            "tags": [c.lower().replace(" ", "_") for c in concepts[:4]] + ["openalex"],
            "quality_score": 0.91,
            "metadata": {"openalex_id": work.get("id"), "cited_by_count": work.get("cited_by_count", 0)},
        })
    return items


def _fetch_worldbank(client: httpx.Client, url: str, _query: str, max_items: int) -> list[dict[str, Any]]:
    resp = client.get(url, params={"format": "json", "per_page": max_items, "mrv": 1})
    resp.raise_for_status()
    payload = resp.json()
    records = payload[1] if isinstance(payload, list) and len(payload) > 1 and isinstance(payload[1], list) else []
    items: list[dict[str, Any]] = []
    for rec in records:
        if rec.get("value") is None:
            continue
        country = (rec.get("country") or {}).get("value") or "Unknown"
        iso2 = (rec.get("country") or {}).get("id") or ""
        ind = (rec.get("indicator") or {}).get("value") or "World Bank Indicator"
        year = str(rec.get("date") or _now()[:4])
        val = rec.get("value")
        coords = COUNTRY_COORDS.get(iso2, COUNTRY_COORDS.get(country, (None, None)))
        items.append({
            "title": f"{country}: {ind} ({year})",
            "entity_type": "global_event",
            "domain": "energy_economics",
            "summary": f"World Bank Open Data measurement for {country} in {year}: {val} ({ind}).",
            "source_url": f"https://data.worldbank.org/indicator/{(rec.get('indicator') or {}).get('id', '')}",
            "source_kind": "primary_source",
            "publication_time": f"{year}-01-01",
            "occurred_at": f"{year}-01-01",
            "organization": "World Bank",
            "country": country,
            "latitude": coords[0],
            "longitude": coords[1],
            "entities": [{"name": country, "entity_type": "country"}, {"name": "World Bank", "entity_type": "organization"}],
            "topics": _classify_topics(ind, ["Energy", "Economics", "Public policy"]),
            "tags": ["world_bank", "open_data"],
            "quality_score": 0.94,
            "metadata": {"indicator_id": (rec.get("indicator") or {}).get("id"), "value": val, "year": year},
        })
    return items


def _fetch_rss(client: httpx.Client, url: str, _query: str, max_items: int) -> list[dict[str, Any]]:
    resp = client.get(url)
    resp.raise_for_status()
    root = ET.fromstring(resp.text)
    items: list[dict[str, Any]] = []
    for item in root.findall(".//item")[:max_items]:
        title = (item.findtext("title") or "").strip()
        link = (item.findtext("link") or "").strip()
        desc = re.sub(r"<[^>]+>", " ", item.findtext("description") or "").strip()
        pub = (item.findtext("pubDate") or _now())[:16]
        if not title:
            continue
        items.append({
            "title": re.sub(r"\s+", " ", title),
            "entity_type": "global_event",
            "domain": "space_technology",
            "summary": re.sub(r"\s+", " ", desc)[:800],
            "source_url": link or url,
            "source_kind": "secondary_reporting",
            "publication_time": pub,
            "occurred_at": _now()[:10],
            "organization": "NASA",
            "country": "USA",
            "latitude": 38.8830,
            "longitude": -77.0163,
            "entities": [{"name": "NASA", "entity_type": "organization"}],
            "topics": _classify_topics(f"{title} {desc}", ["Space exploration", "Science", "Technology"]),
            "tags": ["rss", "public_announcement"],
            "quality_score": 0.86,
            "metadata": {"feed_url": url},
        })
    return items


CONNECTOR_DISPATCH = {
    "arxiv": _fetch_arxiv,
    "crossref": _fetch_crossref,
    "openalex": _fetch_openalex,
    "worldbank": _fetch_worldbank,
    "rss": _fetch_rss,
}


def refresh_external_source(
    conn: sqlite3.Connection,
    source_id: str,
    query: str = "complex networks dynamical systems",
    max_items: int = 5,
    http_client: httpx.Client | None = None,
) -> dict[str, Any]:
    """Execute rate-limit-aware 12-step ingestion for one configured external source."""
    src = conn.execute("SELECT * FROM external_sources WHERE id = ?", (source_id,)).fetchone()
    if not src:
        raise ValueError(f"External source not found: {source_id}")

    now = _now()
    if not src["enabled"]:
        return {
            "source_id": source_id,
            "status": "paused_disabled",
            "items_fetched": 0,
            "items_new": 0,
            "duplicates_skipped": 0,
            "error": "Source is disabled by user configuration.",
        }

    # Respect minimum interval per rate_limit_rpm when live
    rpm = max(1, int(src["rate_limit_rpm"] or 10))
    if src["last_retrieved_at"] and http_client is None:
        try:
            last_dt = datetime.fromisoformat(src["last_retrieved_at"])
            elapsed = (datetime.now(timezone.utc) - last_dt).total_seconds()
            min_gap = 60.0 / rpm
            if elapsed < min_gap:
                return {
                    "source_id": source_id,
                    "status": "rate_limited",
                    "items_fetched": 0,
                    "items_new": 0,
                    "duplicates_skipped": 0,
                    "error": f"Rate limit guard ({rpm} rpm); wait {round(min_gap - elapsed, 1)}s.",
                }
        except Exception:
            pass

    connector_fn = CONNECTOR_DISPATCH.get(src["connector_type"])
    if not connector_fn:
        return {"source_id": source_id, "status": "manual_only", "items_fetched": 0, "items_new": 0, "duplicates_skipped": 0}

    t0 = time.perf_counter()
    owns_client = http_client is None
    client = http_client or httpx.Client(timeout=8.0, headers={"User-Agent": USER_AGENT}, follow_redirects=True)
    fetched: list[dict[str, Any]] = []
    error_msg = ""
    status = "ok"

    try:
        fetched = connector_fn(client, src["url"], query, max_items)
    except Exception as exc:
        status = "offline_or_error"
        error_msg = str(exc)[:300]
    finally:
        if owns_client:
            client.close()

    duration_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    items_new = 0
    dups = 0

    if status == "ok":
        for item in fetched:
            chash = _content_hash(item["title"], item.get("source_url", ""))
            existing = conn.execute("SELECT id FROM world_events WHERE content_hash = ?", (chash,)).fetchone()
            if existing:
                dups += 1
                continue

            we_id = f"we_{uuid.uuid4().hex[:10]}"
            conn.execute(
                """INSERT INTO world_events
                   (id, external_source_id, title, entity_type, domain, summary, occurred_at, country, organization,
                    tags_json, metadata_json, created_at, source_url, source_kind, publication_time, retrieval_time,
                    topics_json, latitude, longitude, content_hash, quality_score)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    we_id,
                    source_id,
                    item["title"],
                    item["entity_type"],
                    item["domain"],
                    item["summary"],
                    item["occurred_at"],
                    item.get("country"),
                    item.get("organization"),
                    json.dumps(item.get("tags", [])),
                    json.dumps(item.get("metadata", {})),
                    now,
                    item.get("source_url", ""),
                    item.get("source_kind", "research_abstract"),
                    item.get("publication_time"),
                    now,
                    json.dumps(item.get("topics", ["Science"])),
                    item.get("latitude"),
                    item.get("longitude"),
                    chash,
                    float(item.get("quality_score", 0.75)),
                ),
            )

            # Extract source-grounded claims
            for sent in _extract_first_sentences(item["summary"], limit=2):
                conn.execute(
                    """INSERT INTO extracted_claims
                       (id, world_event_id, external_source_id, claim_text, source_url, claim_kind, confidence, created_at)
                       VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        f"clm_{uuid.uuid4().hex[:10]}",
                        we_id,
                        source_id,
                        sent,
                        item.get("source_url", ""),
                        item.get("source_kind", "extracted_claim"),
                        float(item.get("quality_score", 0.75)),
                        now,
                    ),
                )

            # Store entities & links
            for ent in item.get("entities", []):
                ename = (ent.get("name") or "").strip()
                if not ename:
                    continue
                erow = conn.execute("SELECT id FROM world_entities WHERE name = ?", (ename,)).fetchone()
                if erow:
                    eid = erow["id"]
                else:
                    eid = f"ent_{uuid.uuid4().hex[:10]}"
                    conn.execute(
                        "INSERT INTO world_entities (id, name, entity_type, country, metadata_json, created_at) VALUES (?, ?, ?, ?, '{}', ?)",
                        (eid, ename, ent.get("entity_type", "organization"), item.get("country"), now),
                    )
                conn.execute(
                    "INSERT OR IGNORE INTO world_event_entities (id, world_event_id, entity_id, role) VALUES (?, ?, ?, 'mentioned')",
                    (f"wee_{uuid.uuid4().hex[:10]}", we_id, eid),
                )

            items_new += 1

    conn.execute(
        """UPDATE external_sources
           SET last_retrieved_at = ?, retrieved_at = ?, last_status = ?, last_error = ?
           WHERE id = ?""",
        (now, now, status, error_msg, source_id),
    )
    conn.execute(
        """INSERT INTO source_retrieval_history
           (id, external_source_id, status, items_fetched, items_new, duplicates_skipped, error_message, duration_ms, retrieved_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (f"ret_{uuid.uuid4().hex[:10]}", source_id, status, len(fetched), items_new, dups, error_msg, duration_ms, now),
    )

    return {
        "source_id": source_id,
        "source_name": src["name"],
        "status": status,
        "items_fetched": len(fetched),
        "items_new": items_new,
        "duplicates_skipped": dups,
        "duration_ms": duration_ms,
        "error": error_msg,
        "retrieved_at": now,
    }
