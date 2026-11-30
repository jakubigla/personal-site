#!/usr/bin/env -S uv run --script --quiet
# /// script
# requires-python = ">=3.11"
# dependencies = ["pyyaml==6.0.4"]
# ///
"""Fail a Dependabot config where any updates entry waits fewer than 7 days before proposing a release.

A release that was hijacked is usually pulled within days, so a cooldown keeps such a version out of
a pull request. Dependabot applies the cooldown to version updates only; a security update opens
at once whatever the cooldown says.

usage: check-dependabot-cooldown.py [.github/dependabot.yml]
"""
import sys

import yaml

MIN_DAYS = 7


def failures(config):
    updates = config.get("updates") if isinstance(config, dict) else None
    if not updates:
        return ["no updates entries"]
    bad = []
    for i, entry in enumerate(updates):
        entry = entry if isinstance(entry, dict) else {}
        where = f"{entry.get('package-ecosystem', '?')} {entry.get('directory') or entry.get('directories') or '?'} (entry {i + 1})"
        cooldown = entry.get("cooldown")
        days = cooldown.get("default-days") if isinstance(cooldown, dict) else None
        if days is None:
            bad.append(f"{where}: no cooldown.default-days")
        elif isinstance(days, bool) or not isinstance(days, int):
            bad.append(f"{where}: cooldown.default-days is {days!r}, not a number of days")
        elif days < MIN_DAYS:
            bad.append(f"{where}: cooldown.default-days is {days}, below {MIN_DAYS}")
    return bad


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else ".github/dependabot.yml"
    try:
        with open(path) as fh:
            config = yaml.safe_load(fh)
    except OSError as err:
        sys.exit(f"cannot read {path}: {err}")
    bad = failures(config)
    if bad:
        print(f"dependabot cooldown failures in {path}:\n  " + "\n  ".join(bad))
        sys.exit(1)
    print(f"{path}: every updates entry waits at least {MIN_DAYS} days")


main()
