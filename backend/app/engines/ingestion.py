"""Universal observation ingestion and dataset parsing."""

from __future__ import annotations

import csv
import hashlib
import io
import json
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import pandas as pd

from app.config import ARTIFACTS_DIR, ensure_directories


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def infer_payload_shape(payload: Any, requested_type: str = "unknown") -> tuple[str, dict[str, Any]]:
    """Normalize arbitrary observation payloads without forcing premature classification."""
    if isinstance(payload, dict):
        if "nodes" in payload and "edges" in payload:
            inferred = "graph" if requested_type == "unknown" else requested_type
            return inferred, payload
        if "events" in payload and isinstance(payload["events"], list):
            inferred = "event_sequence" if requested_type == "unknown" else requested_type
            return inferred, payload
        if "matrix" in payload and isinstance(payload["matrix"], list):
            inferred = "matrix" if requested_type == "unknown" else requested_type
            return inferred, payload
        if "values" in payload and isinstance(payload["values"], list):
            if "timestamps" in payload and len(payload["timestamps"]) == len(payload["values"]):
                inferred = "time_series" if requested_type == "unknown" else requested_type
            else:
                inferred = "sequence" if requested_type == "unknown" else requested_type
            return inferred, payload
        return requested_type, payload

    if isinstance(payload, list):
        if len(payload) > 0 and all(isinstance(x, (int, float)) for x in payload):
            inferred = "sequence" if requested_type == "unknown" else requested_type
            return inferred, {"values": [float(x) for x in payload]}
        if len(payload) > 0 and all(isinstance(x, list) for x in payload):
            inferred = "matrix" if requested_type == "unknown" else requested_type
            return inferred, {"matrix": payload}
        if len(payload) > 0 and all(isinstance(x, dict) for x in payload):
            inferred = "tabular" if requested_type == "unknown" else requested_type
            return inferred, {"records": payload}
        return requested_type, {"items": payload}

    if isinstance(payload, str):
        # Try parsing comma/whitespace-separated numeric sequence
        tokens = [t.strip() for t in payload.replace("\n", ",").split(",") if t.strip()]
        try:
            nums = [float(t) for t in tokens]
            if nums:
                inferred = "sequence" if requested_type == "unknown" else requested_type
                return inferred, {"values": nums}
        except ValueError:
            pass
        return requested_type, {"raw_text": payload}

    return requested_type, {"raw_value": payload}


def parse_uploaded_file(filename: str, content: bytes) -> dict[str, Any]:
    """Parse uploaded CSV or JSON bytes into normalized payload + optional Parquet artifact."""
    ensure_directories()
    lower = filename.lower()
    digest = hashlib.sha256(content).hexdigest()
    art_id = uuid.uuid4().hex[:12]

    if lower.endswith(".csv"):
        text = content.decode("utf-8-sig")
        df = pd.read_csv(io.StringIO(text))
        artifact_rel = ""
        if len(df) >= 200:
            parquet_path = ARTIFACTS_DIR / f"{art_id}_{Path(filename).stem}.parquet"
            df.to_parquet(parquet_path, index=False)
            artifact_rel = parquet_path.name

        numeric_cols = df.select_dtypes(include=["number"]).columns.tolist()
        if len(numeric_cols) == 1:
            data_type = "sequence"
            payload: dict[str, Any] = {
                "values": [float(v) for v in df[numeric_cols[0]].dropna().tolist()],
                "column": numeric_cols[0],
                "columns": df.columns.tolist(),
            }
        elif len(numeric_cols) >= 2:
            # Check if first column looks like monotonic time/index
            first_col = df.columns[0]
            if df[first_col].is_monotonic_increasing and len(numeric_cols) == 2 and first_col in numeric_cols:
                val_col = [c for c in numeric_cols if c != first_col][0]
                data_type = "time_series"
                payload = {
                    "timestamps": [float(v) for v in df[first_col].tolist()],
                    "values": [float(v) for v in df[val_col].tolist()],
                    "columns": [first_col, val_col],
                }
            else:
                data_type = "matrix"
                payload = {
                    "columns": numeric_cols,
                    "matrix": df[numeric_cols].dropna().values.tolist(),
                }
        else:
            data_type = "tabular"
            payload = {
                "columns": df.columns.tolist(),
                "records": df.head(500).to_dict(orient="records"),
            }

        return {
            "format": "csv",
            "data_type": data_type,
            "payload": payload,
            "row_count": int(len(df)),
            "column_count": int(len(df.columns)),
            "checksum_sha256": digest,
            "artifact_path": artifact_rel,
        }

    if lower.endswith(".json"):
        parsed = json.loads(content.decode("utf-8"))
        data_type, payload = infer_payload_shape(parsed, "unknown")
        json_path = ARTIFACTS_DIR / f"{art_id}_{Path(filename).stem}.json"
        json_path.write_bytes(content)
        row_count = 0
        if isinstance(payload, dict):
            if "values" in payload:
                row_count = len(payload["values"])
            elif "matrix" in payload:
                row_count = len(payload["matrix"])
            elif "nodes" in payload:
                row_count = len(payload["nodes"])
            elif "records" in payload:
                row_count = len(payload["records"])
        return {
            "format": "json",
            "data_type": data_type,
            "payload": payload,
            "row_count": row_count,
            "column_count": 1,
            "checksum_sha256": digest,
            "artifact_path": json_path.name,
        }

    # Plain text / log fallback
    text = content.decode("utf-8", errors="replace")
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    data_type, payload = infer_payload_shape(text, "unknown")
    return {
        "format": Path(filename).suffix.lstrip(".") or "txt",
        "data_type": data_type,
        "payload": payload,
        "row_count": len(lines),
        "column_count": 1,
        "checksum_sha256": digest,
        "artifact_path": "",
    }
