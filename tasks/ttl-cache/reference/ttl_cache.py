import time
from collections import OrderedDict


class TTLCache:
    def __init__(self, capacity: int, ttl_seconds: float, clock=time.monotonic):
        if not isinstance(capacity, int) or capacity <= 0:
            raise ValueError("capacity must be a positive int")
        if ttl_seconds <= 0:
            raise ValueError("ttl_seconds must be positive")
        self._capacity = capacity
        self._ttl_seconds = ttl_seconds
        self._clock = clock
        self._entries: OrderedDict = OrderedDict()

    def _is_live(self, key) -> bool:
        entry = self._entries.get(key)
        if entry is None:
            return False
        _, expires_at = entry
        if self._clock() >= expires_at:
            del self._entries[key]
            return False
        return True

    def _drop_expired(self) -> None:
        now = self._clock()
        expired = [key for key, (_, expires_at) in self._entries.items() if now >= expires_at]
        for key in expired:
            del self._entries[key]

    def set(self, key, value) -> None:
        self._entries.pop(key, None)
        if len(self._entries) >= self._capacity:
            self._drop_expired()
        if len(self._entries) >= self._capacity:
            self._entries.popitem(last=False)
        self._entries[key] = (value, self._clock() + self._ttl_seconds)

    def get(self, key, default=None):
        if not self._is_live(key):
            return default
        self._entries.move_to_end(key)
        return self._entries[key][0]

    def delete(self, key) -> bool:
        if not self._is_live(key):
            return False
        del self._entries[key]
        return True

    def __contains__(self, key) -> bool:
        return self._is_live(key)

    def __len__(self) -> int:
        self._drop_expired()
        return len(self._entries)
