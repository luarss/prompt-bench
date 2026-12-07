import unittest

from duration import format_duration, parse_duration


class TestDuration(unittest.TestCase):
    def test_parse_compound(self):
        self.assertEqual(parse_duration("1h30m"), 5400)

    def test_format_compound(self):
        self.assertEqual(format_duration(5400), "1h30m")


if __name__ == "__main__":
    unittest.main()
