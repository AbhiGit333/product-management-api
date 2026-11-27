#!/usr/bin/env python3
"""
Compute how many days old the pinned uuid version (8.3.2) is compared to today.
"""

from datetime import datetime, date

# uuid 8.3.2 release date from npm
pinned_version_date = date(2020, 12, 8)

# Today's date (from system reminder)
today = date(2026, 11, 25)

# Compute difference
delta = today - pinned_version_date
days_old = delta.days

print(f"Pinned uuid version: 8.3.2 (released {pinned_version_date})")
print(f"Today: {today}")
print(f"Days old: {days_old} days")
print(f"Years old: {days_old / 365.25:.1f} years")

# Also show latest major version info
print(f"\nLatest major version: 14.0.3 (released 2026-10-10)")
print(f"Major versions behind: {14 - 8} = 6 major versions")