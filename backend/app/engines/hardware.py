"""Hardware and environment inspection for adaptive resource degradation."""

from __future__ import annotations

import ctypes
import os
import platform
import shutil
import sys
from typing import Any

from app.config import DATA_DIR


def _read_memory_info() -> dict[str, Any]:
    """Read physical and available RAM without external dependencies."""
    if platform.system() == "Windows":
        try:
            ctypes.windll.kernel32.GlobalMemoryStatusEx.argtypes = [ctypes.c_void_p]
            buf = (ctypes.c_ulonglong * 8)()
            ctypes.cast(buf, ctypes.POINTER(ctypes.c_ulong))[0] = 64
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(buf):
                total_bytes = int(buf[1])
                avail_bytes = int(buf[2])
                return {
                    "total_ram_gb": round(total_bytes / (1024**3), 2),
                    "available_ram_gb": round(avail_bytes / (1024**3), 2),
                    "memory_load_pct": round((1 - avail_bytes / max(total_bytes, 1)) * 100, 1),
                }
        except Exception:
            pass
    elif hasattr(os, "sysconf"):
        try:
            page_size = os.sysconf("SC_PAGE_SIZE")
            total_pages = os.sysconf("SC_PHYS_PAGES")
            avail_pages = os.sysconf("SC_AVPHYS_PAGES")
            total_bytes = page_size * total_pages
            avail_bytes = page_size * avail_pages
            return {
                "total_ram_gb": round(total_bytes / (1024**3), 2),
                "available_ram_gb": round(avail_bytes / (1024**3), 2),
                "memory_load_pct": round((1 - avail_bytes / max(total_bytes, 1)) * 100, 1),
            }
        except Exception:
            pass
    return {
        "total_ram_gb": None,
        "available_ram_gb": None,
        "memory_load_pct": None,
    }


def detect_hardware_profile() -> dict[str, Any]:
    """Inspect host CPU, RAM, disk, and software stack and recommend quality tier."""
    mem = _read_memory_info()
    disk = shutil.disk_usage(str(DATA_DIR if DATA_DIR.exists() else "."))
    cpu_count = os.cpu_count() or 2

    total_ram = mem.get("total_ram_gb")
    avail_ram = mem.get("available_ram_gb")

    if total_ram is None or total_ram <= 8.0 or (avail_ram is not None and avail_ram < 1.5):
        recommended_tier = "low_resource"
        reason = "Conservative memory budget detected; capping 3D DPR and enabling lean rendering."
    elif total_ram <= 16.0:
        recommended_tier = "balanced"
        reason = "Moderate RAM detected; standard 3D fidelity with instanced geometry."
    else:
        recommended_tier = "high"
        reason = "High memory headroom available."

    return {
        "os": platform.platform(),
        "architecture": platform.machine(),
        "processor": platform.processor() or "Unknown CPU",
        "logical_cores": cpu_count,
        "total_ram_gb": total_ram,
        "available_ram_gb": avail_ram,
        "memory_load_pct": mem.get("memory_load_pct"),
        "disk_free_gb": round(disk.free / (1024**3), 2),
        "disk_total_gb": round(disk.total / (1024**3), 2),
        "python_version": sys.version.split()[0],
        "recommended_tier": recommended_tier,
        "recommendation_reason": reason,
    }
