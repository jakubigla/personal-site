#!/usr/bin/env -S uv run --script --quiet
# /// script
# requires-python = ">=3.11"
# dependencies = ["pyyaml==6.0.4"]
# ///
"""Fail a Dependabot config where any updates entry waits fewer than 7 days before proposing a release.

A release that was hijacked is usually pulled within days, so a cooldown keeps such a version out of
a pull request. Dependabot applies the cooldown to version updates only; a security update opens
at once whatever the cooldown says. The semver-*-days overrides must wait the full week too, and an
include or exclude list is refused: either one leaves some dependencies with no cooldown.

usage: check-dependabot-cooldown.py [.github/dependabot.yml]
"""
import sys

import yaml

MIN_DAYS = 7
# A per-update-type key overrides default-days for that kind of release, so each one present must
# also wait the full week.
OVERRIDES = ("semver-major-days", "semver-minor-days", "semver-patch-days")


def short_days(where, key, days):
    if isinstance(days, bool) or not isinstance(days, int):
        return f"{where}: cooldown.{key} is {days!r}, not a number of days"
    if days < MIN_DAYS:
        return f"{where}: cooldown.{key} is {days}, below {MIN_DAYS}"
    return None


def failures(config):
    updates = config.get("updates") if isinstance(config, dict) else None
    if not updates:
        return ["no updates entries"]
    bad = []
    for i, entry in enumerate(updates):
        entry = entry if isinstance(entry, dict) else {}
        where = f"{entry.get('package-ecosystem', '?')} {entry.get('directory') or entry.get('directories') or '?'} (entry {i + 1})"
        cooldown = entry.get("cooldown")
        cooldown = cooldown if isinstance(cooldown, dict) else {}
        if cooldown.get("default-days") is None:
            bad.append(f"{where}: no cooldown.default-days")
            present = [key for key in OVERRIDES if key in cooldown]
        else:
            present = [key for key in ("default-days", *OVERRIDES) if key in cooldown]
        for key in present:
            problem = short_days(where, key, cooldown[key])
            if problem:
                bad.append(problem)
        # exclude lifts the cooldown off the dependencies it names, and include leaves every
        # dependency it does not name without one: either lets a release in before the week is up.
        if cooldown.get("exclude"):
            bad.append(f"{where}: cooldown.exclude lets some dependencies skip the cooldown")
        include = cooldown.get("include")
        if include and include != ["*"]:
            bad.append(f"{where}: cooldown.include leaves the dependencies it does not name without a cooldown")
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
