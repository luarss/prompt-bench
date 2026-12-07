import unittest

from ttl_cache import TTLCache


class FakeClock:
    def __init__(self):
        self.now = 0.0

    def __call__(self):
        return self.now

    def advance(self, seconds):
        self.now += seconds


def make_cache(capacity=3, ttl=10.0):
    clock = FakeClock()
    return TTLCache(capacity, ttl, clock=clock), clock


class TestValidation(unittest.TestCase):
    def test_rejects_zero_capacity(self):
        with self.assertRaises(ValueError):
            TTLCache(0, 1.0)

    def test_rejects_negative_capacity(self):
        with self.assertRaises(ValueError):
            TTLCache(-1, 1.0)

    def test_rejects_non_positive_ttl(self):
        with self.assertRaises(ValueError):
            TTLCache(1, 0)
        with self.assertRaises(ValueError):
            TTLCache(1, -5)


class TestBasicOperations(unittest.TestCase):
    def test_set_and_get(self):
        cache, _ = make_cache()
        cache.set("a", 1)
        self.assertEqual(cache.get("a"), 1)

    def test_missing_returns_default(self):
        cache, _ = make_cache()
        self.assertIsNone(cache.get("missing"))
        self.assertEqual(cache.get("missing", 42), 42)

    def test_stores_falsy_values(self):
        cache, _ = make_cache()
        cache.set("zero", 0)
        cache.set("none", None)
        self.assertEqual(cache.get("zero", "default"), 0)
        self.assertIsNone(cache.get("none", "default"))
        self.assertIn("none", cache)

    def test_overwrite_replaces_value(self):
        cache, _ = make_cache()
        cache.set("a", 1)
        cache.set("a", 2)
        self.assertEqual(cache.get("a"), 2)
        self.assertEqual(len(cache), 1)

    def test_delete(self):
        cache, _ = make_cache()
        cache.set("a", 1)
        self.assertTrue(cache.delete("a"))
        self.assertFalse(cache.delete("a"))
        self.assertNotIn("a", cache)


class TestExpiry(unittest.TestCase):
    def test_expires_exactly_at_ttl(self):
        cache, clock = make_cache(ttl=10)
        cache.set("a", 1)
        clock.advance(9.999)
        self.assertEqual(cache.get("a"), 1)
        clock.advance(0.001)
        self.assertIsNone(cache.get("a"))

    def test_overwrite_resets_expiry(self):
        cache, clock = make_cache(ttl=10)
        cache.set("a", 1)
        clock.advance(8)
        cache.set("a", 2)
        clock.advance(8)
        self.assertEqual(cache.get("a"), 2)

    def test_get_does_not_extend_expiry(self):
        cache, clock = make_cache(ttl=10)
        cache.set("a", 1)
        clock.advance(6)
        cache.get("a")
        clock.advance(6)
        self.assertIsNone(cache.get("a"))

    def test_len_counts_only_live_entries(self):
        cache, clock = make_cache(ttl=10)
        cache.set("a", 1)
        clock.advance(5)
        cache.set("b", 2)
        clock.advance(5)
        self.assertEqual(len(cache), 1)

    def test_delete_expired_returns_false(self):
        cache, clock = make_cache(ttl=10)
        cache.set("a", 1)
        clock.advance(10)
        self.assertFalse(cache.delete("a"))

    def test_contains_respects_expiry(self):
        cache, clock = make_cache(ttl=10)
        cache.set("a", 1)
        clock.advance(10)
        self.assertNotIn("a", cache)


class TestEviction(unittest.TestCase):
    def test_evicts_least_recently_set(self):
        cache, _ = make_cache(capacity=2)
        cache.set("a", 1)
        cache.set("b", 2)
        cache.set("c", 3)
        self.assertNotIn("a", cache)
        self.assertIn("b", cache)
        self.assertIn("c", cache)

    def test_get_refreshes_recency(self):
        cache, _ = make_cache(capacity=2)
        cache.set("a", 1)
        cache.set("b", 2)
        cache.get("a")
        cache.set("c", 3)
        self.assertIn("a", cache)
        self.assertNotIn("b", cache)

    def test_contains_does_not_refresh_recency(self):
        cache, _ = make_cache(capacity=2)
        cache.set("a", 1)
        cache.set("b", 2)
        self.assertIn("a", cache)
        cache.set("c", 3)
        self.assertNotIn("a", cache)

    def test_overwrite_refreshes_recency(self):
        cache, _ = make_cache(capacity=2)
        cache.set("a", 1)
        cache.set("b", 2)
        cache.set("a", 10)
        cache.set("c", 3)
        self.assertEqual(cache.get("a"), 10)
        self.assertNotIn("b", cache)

    def test_expired_entries_dropped_before_lru_eviction(self):
        cache, clock = make_cache(capacity=2, ttl=10)
        cache.set("old", 1)
        clock.advance(5)
        cache.set("fresh", 2)
        cache.get("old")
        clock.advance(5)
        cache.set("new", 3)
        self.assertIn("fresh", cache)
        self.assertIn("new", cache)
        self.assertEqual(len(cache), 2)

    def test_overwrite_at_capacity_does_not_evict(self):
        cache, _ = make_cache(capacity=2)
        cache.set("a", 1)
        cache.set("b", 2)
        cache.set("b", 3)
        self.assertIn("a", cache)
        self.assertEqual(len(cache), 2)

    def test_capacity_one(self):
        cache, _ = make_cache(capacity=1)
        cache.set("a", 1)
        cache.set("b", 2)
        self.assertNotIn("a", cache)
        self.assertEqual(cache.get("b"), 2)


if __name__ == "__main__":
    unittest.main()
