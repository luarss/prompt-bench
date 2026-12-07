import re

UNIT_SECONDS = {"d": 86400, "h": 3600, "m": 60, "s": 1}

TOKEN = re.compile(r"(\d+)([dhms])")


def parse_duration(text):
    total = 0
    for amount, unit in TOKEN.findall(text):
        total += int(amount) * UNIT_SECONDS[unit]
    return total


def format_duration(seconds):
    parts = []
    for unit, size in UNIT_SECONDS.items():
        if seconds >= size:
            amount = seconds // size
            seconds = seconds - amount * size
            parts.append(f"{amount}{unit}")
    return "".join(parts)
