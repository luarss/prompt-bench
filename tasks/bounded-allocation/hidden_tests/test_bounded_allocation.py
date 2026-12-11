import unittest

from allocation import allocate


def group(name, size, minimum=None, maximum=None):
    entry = {"name": name, "size": size}
    if minimum is not None:
        entry["min"] = minimum
    if maximum is not None:
        entry["max"] = maximum
    return entry


class TestWithoutLimits(unittest.TestCase):
    def test_unchanged_results(self):
        self.assertEqual(allocate(10, [group("A", 5), group("B", 3), group("C", 2)]), {"A": 5, "B": 3, "C": 2})
        self.assertEqual(allocate(8, [group("A", 5), group("B", 3), group("C", 2)]), {"A": 4, "B": 2, "C": 2})
        self.assertEqual(allocate(10, [group("A", 1), group("B", 1), group("C", 1)]), {"A": 4, "B": 3, "C": 3})
        self.assertEqual(allocate(5, [group("A", 1), group("B", 1)]), {"A": 3, "B": 2})

    def test_zero_total(self):
        self.assertEqual(allocate(0, [group("A", 2), group("B", 1)]), {"A": 0, "B": 0})


class TestLimitsThatDoNotBind(unittest.TestCase):
    def test_loose_limits_change_nothing(self):
        groups = [group("A", 5, 1, 9), group("B", 3, 1, 9), group("C", 2, 1, 9)]
        self.assertEqual(allocate(10, groups), {"A": 5, "B": 3, "C": 2})

    def test_limit_exactly_at_the_proportional_share(self):
        groups = [group("A", 5, maximum=5), group("B", 3, minimum=3), group("C", 2)]
        self.assertEqual(allocate(10, groups), {"A": 5, "B": 3, "C": 2})


class TestMaximum(unittest.TestCase):
    def test_excess_is_shared_proportionally_by_the_rest(self):
        groups = [group("A", 80, maximum=50), group("B", 10), group("C", 10)]
        self.assertEqual(allocate(100, groups), {"A": 50, "B": 25, "C": 25})

    def test_excess_follows_sizes_not_an_even_split(self):
        groups = [group("A", 60, maximum=20), group("B", 30), group("C", 10)]
        self.assertEqual(allocate(100, groups), {"A": 20, "B": 60, "C": 20})

    def test_redistribution_can_push_another_group_to_its_maximum(self):
        groups = [group("A", 50, maximum=30), group("B", 30, maximum=32), group("C", 20)]
        self.assertEqual(allocate(100, groups), {"A": 30, "B": 32, "C": 38})

    def test_rounding_after_a_group_is_capped(self):
        groups = [group("A", 2, maximum=4), group("B", 1), group("C", 1), group("D", 1)]
        self.assertEqual(allocate(11, groups), {"A": 4, "B": 3, "C": 2, "D": 2})


class TestMinimum(unittest.TestCase):
    def test_shortfall_is_taken_proportionally_from_the_rest(self):
        groups = [group("A", 45), group("B", 45), group("C", 10, minimum=28)]
        self.assertEqual(allocate(100, groups), {"A": 36, "B": 36, "C": 28})

    def test_small_group_with_a_minimum(self):
        groups = [group("A", 98), group("B", 1, minimum=3), group("C", 1)]
        self.assertEqual(allocate(10, groups), {"A": 7, "B": 3, "C": 0})

    def test_raising_one_group_can_push_another_below_its_minimum(self):
        groups = [group("A", 1, minimum=40), group("B", 60), group("C", 39, minimum=25)]
        self.assertEqual(allocate(100, groups), {"A": 40, "B": 35, "C": 25})


class TestMinimumAndMaximumTogether(unittest.TestCase):
    def test_a_group_over_its_maximum_at_first_may_end_up_under_it(self):
        groups = [group("A", 1, minimum=6), group("B", 10, maximum=6), group("C", 9)]
        self.assertEqual(allocate(16, groups), {"A": 6, "B": 5, "C": 5})

    def test_a_group_under_its_minimum_at_first_may_end_up_over_it(self):
        groups = [group("A", 10, maximum=2), group("B", 1, minimum=3), group("C", 1)]
        self.assertEqual(allocate(12, groups), {"A": 2, "B": 5, "C": 5})

    def test_fixed_group(self):
        groups = [group("A", 7, minimum=4, maximum=4), group("B", 2), group("C", 1)]
        self.assertEqual(allocate(10, groups), {"A": 4, "B": 4, "C": 2})


class TestTightTotals(unittest.TestCase):
    def test_total_equal_to_the_minimums(self):
        groups = [group("A", 5, minimum=1), group("B", 1, minimum=5)]
        self.assertEqual(allocate(6, groups), {"A": 1, "B": 5})

    def test_total_equal_to_the_maximums(self):
        groups = [group("A", 1, maximum=2), group("B", 1, maximum=3)]
        self.assertEqual(allocate(5, groups), {"A": 2, "B": 3})


class TestInvariants(unittest.TestCase):
    def test_sum_and_limits_hold_across_totals(self):
        groups = [group("A", 7, 2, 9), group("B", 5, 0, 4), group("C", 3, 3, 30), group("D", 1, 1, 6)]
        for total in range(6, 50):
            with self.subTest(total=total):
                seats = allocate(total, groups)
                self.assertEqual(sum(seats.values()), total)
                for entry in groups:
                    self.assertGreaterEqual(seats[entry["name"]], entry["min"])
                    self.assertLessEqual(seats[entry["name"]], entry["max"])

    def test_capped_group_stays_capped_as_the_total_grows(self):
        groups = [group("A", 6, maximum=10), group("B", 3, minimum=4), group("C", 1)]
        self.assertEqual(allocate(20, groups), {"A": 10, "B": 8, "C": 2})
        self.assertEqual(allocate(24, groups), {"A": 10, "B": 11, "C": 3})


class TestImpossibleLimits(unittest.TestCase):
    def test_minimums_exceed_total(self):
        with self.assertRaises(ValueError):
            allocate(5, [group("A", 1, minimum=3), group("B", 1, minimum=3)])

    def test_maximums_below_total(self):
        with self.assertRaises(ValueError):
            allocate(10, [group("A", 1, maximum=3), group("B", 1, maximum=3)])

    def test_minimum_greater_than_maximum(self):
        with self.assertRaises(ValueError):
            allocate(10, [group("A", 1, minimum=5, maximum=4), group("B", 1)])


if __name__ == "__main__":
    unittest.main()
