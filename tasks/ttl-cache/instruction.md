Create `ttl_cache.py` in the current directory containing a class `TTLCache`.

Constructor: `TTLCache(capacity: int, ttl_seconds: float, clock=time.monotonic)`.
- `capacity` must be a positive int and `ttl_seconds` a positive number, otherwise raise ValueError.
- `clock` is a zero-argument callable returning the current time in seconds.

Behaviour:
- `set(key, value)` stores the value; it expires `ttl_seconds` after this set call.
  Setting an existing key replaces the value and resets its expiry.
- `get(key, default=None)` returns the value if present and not expired, else `default`.
  A successful get marks the key as most recently used.
- `delete(key)` removes the key and returns True if a live entry was removed, else False.
- `len(cache)` is the number of live (unexpired) entries.
- `key in cache` is True only for live entries and does not change recency.
- When a set would exceed `capacity`, first drop expired entries, then evict the
  least recently used live entry.
- An entry is expired when `clock() >= stored_at + ttl_seconds`.

Use only the Python standard library. Add your own tests if you like.
