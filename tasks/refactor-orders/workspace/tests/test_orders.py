import unittest

from orders import summarize


class TestSummarize(unittest.TestCase):
    def test_simple_order(self):
        result = summarize([{"id": 1, "status": "shipped", "customer": "ann", "items": [{"price": 10, "qty": 2}]}])
        self.assertEqual(result["total"], 20)
        self.assertEqual(result["count"], 1)
        self.assertEqual(result["top_customer"], "ann")

    def test_cancelled_is_skipped(self):
        result = summarize([{"id": 7, "status": "cancelled", "items": [{"price": 5}]}])
        self.assertEqual(result["skipped"], [7])
        self.assertEqual(result["total"], 0)


if __name__ == "__main__":
    unittest.main()
