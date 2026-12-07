import unittest

from duration import format_duration, parse_duration


class TestParseValid(unittest.TestCase):
    def test_single_units(self):
        self.assertEqual(parse_duration("2d"), 172800)
        self.assertEqual(parse_duration("3h"), 10800)
        self.assertEqual(parse_duration("90m"), 5400)
        self.assertEqual(parse_duration("45s"), 45)

    def test_zero(self):
        self.assertEqual(parse_duration("0s"), 0)

    def test_all_units(self):
        self.assertEqual(parse_duration("1d2h3m4s"), 93784)

    def test_case_insensitive(self):
        self.assertEqual(parse_duration("1H30M"), 5400)
        self.assertEqual(parse_duration("1D1s"), 86401)

    def test_inner_whitespace(self):
        self.assertEqual(parse_duration("1h 30m"), 5400)
        self.assertEqual(parse_duration("1d  2h\t3m"), 93780)

    def test_surrounding_whitespace(self):
        self.assertEqual(parse_duration("  1h30m \n"), 5400)

    def test_skipping_units_is_fine(self):
        self.assertEqual(parse_duration("1d5s"), 86405)


class TestParseInvalid(unittest.TestCase):
    INVALID = [
        "",
        "   ",
        "90x",
        "h",
        "1h30",
        "abc1h",
        "1h abc",
        "-1h",
        "1.5h",
        "30m1h",
        "1s1m",
        "1h1h",
        "1h 1H",
    ]

    def test_invalid_inputs_raise(self):
        for text in self.INVALID:
            with self.subTest(text=text), self.assertRaises(ValueError):
                parse_duration(text)


class TestFormat(unittest.TestCase):
    def test_zero(self):
        self.assertEqual(format_duration(0), "0s")

    def test_negative_raises(self):
        with self.assertRaises(ValueError):
            format_duration(-5)

    def test_compound(self):
        self.assertEqual(format_duration(3661), "1h1m1s")
        self.assertEqual(format_duration(86400), "1d")
        self.assertEqual(format_duration(5400), "1h30m")

    def test_round_trip(self):
        for seconds in list(range(0, 200)) + [3599, 3600, 3601, 86399, 86400, 90061, 10**7]:
            with self.subTest(seconds=seconds):
                self.assertEqual(parse_duration(format_duration(seconds)), seconds)


if __name__ == "__main__":
    unittest.main()
