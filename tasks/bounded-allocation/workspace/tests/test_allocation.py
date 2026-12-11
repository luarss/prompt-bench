import unittest

from allocation import allocate


def groups(*sizes):
    return [{"name": name, "size": size} for name, size in zip("ABCDEF", sizes)]


class TestAllocate(unittest.TestCase):
    def test_exact_proportions(self):
        self.assertEqual(allocate(10, groups(5, 3, 2)), {"A": 5, "B": 3, "C": 2})

    def test_leftover_goes_to_largest_remainder(self):
        self.assertEqual(allocate(10, groups(4, 3, 3)), {"A": 4, "B": 3, "C": 3})
        self.assertEqual(allocate(8, groups(5, 3, 2)), {"A": 4, "B": 2, "C": 2})

    def test_ties_favour_earlier_groups(self):
        self.assertEqual(allocate(10, groups(1, 1, 1)), {"A": 4, "B": 3, "C": 3})


if __name__ == "__main__":
    unittest.main()
