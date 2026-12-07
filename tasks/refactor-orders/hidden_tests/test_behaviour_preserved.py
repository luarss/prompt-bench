import copy
import itertools
import unittest

import original_orders
from orders import summarize


def outcome(function, orders, **kwargs):
    try:
        return ("ok", function(copy.deepcopy(orders), **kwargs))
    except Exception as error:
        return ("raised", type(error).__name__, str(error))


ITEM_VARIANTS = [
    [],
    [{"price": 10}],
    [{"price": 10, "qty": 3}],
    [{"price": 20, "qty": 2, "discount": 0.25}],
    [{"price": 20, "qty": 1, "discount": 1.5}],
    [{"price": 20, "qty": 1, "discount": -0.5}],
    [{"price": 30, "qty": 2}, {"price": 5, "qty": 0}],
    [{"price": -100, "qty": 1}],
    [{"price": 10, "qty": -1}],
    [{"price": 33.333, "qty": 3, "discount": 0.1}],
]

ORDER_SHAPES = [
    {"status": "shipped"},
    {"status": "cancelled"},
    {"status": "refunded"},
    {"status": "pending"},
    {"status": "pending", "paid": True},
    {"status": "pending", "paid": "yes"},
    {"status": None},
    {},
    {"status": "weird"},
]

COUPONS = [None, "TENOFF", "HALF", "BOGUS"]
CURRENCIES = [None, "USD", "EUR", "JPY"]
RATES = [None, {"USD": 1.0, "EUR": 1.1, "JPY": 0.0067}, {"EUR": 1.1}]


def build_order(order_id, shape, items, coupon, currency, customer):
    order = {"id": order_id, **shape, "items": items}
    if coupon is not None:
        order["coupon"] = coupon
    if currency is not None:
        order["currency"] = currency
    if customer is not None:
        order["customer"] = customer
    return order


class TestBehaviourMatchesOriginal(unittest.TestCase):
    def assert_same(self, orders, **kwargs):
        expected = outcome(original_orders.summarize, orders, **kwargs)
        actual = outcome(summarize, orders, **kwargs)
        self.assertEqual(actual, expected, msg=f"orders={orders} kwargs={kwargs}")

    def test_single_order_matrix(self):
        for shape, items, coupon in itertools.product(ORDER_SHAPES, ITEM_VARIANTS, COUPONS):
            with self.subTest(shape=shape, items=items, coupon=coupon):
                self.assert_same([build_order(1, shape, items, coupon, None, "ann")])

    def test_currency_matrix(self):
        for currency, rates, target in itertools.product(CURRENCIES, RATES, ["USD", "EUR", "GBP"]):
            order = build_order(1, {"status": "shipped"}, [{"price": 100}], None, currency, "ann")
            with self.subTest(currency=currency, rates=rates, target=target):
                self.assert_same([order], currency=target, rates=rates)

    def test_tenoff_threshold(self):
        for price in [40, 49.99, 50, 50.01, 60]:
            order = build_order(1, {"status": "shipped"}, [{"price": price}], "TENOFF", None, "ann")
            with self.subTest(price=price):
                self.assert_same([order])

    def test_multiple_customers_and_ties(self):
        orders = [
            build_order(1, {"status": "shipped"}, [{"price": 10}], None, None, "bob"),
            build_order(2, {"status": "shipped"}, [{"price": 10}], None, None, "ann"),
            build_order(3, {"status": "cancelled"}, [{"price": 99}], None, None, "zed"),
            build_order(4, {"status": "shipped"}, [{"price": 5}], None, None, None),
            build_order(5, {"status": "shipped"}, [{"price": 5}], None, None, None),
        ]
        self.assert_same(orders)

    def test_all_zero_orders(self):
        orders = [
            build_order(1, {"status": "shipped"}, [], None, None, "bob"),
            build_order(2, {"status": "shipped"}, [], None, None, "ann"),
        ]
        self.assert_same(orders)

    def test_empty_and_all_skipped(self):
        self.assert_same([])
        self.assert_same([{"status": "cancelled"}, {"id": 9}])

    def test_order_without_items_key(self):
        self.assert_same([{"id": 1, "status": "shipped", "customer": "ann"}])

    def test_error_stops_processing(self):
        orders = [
            build_order(1, {"status": "shipped"}, [{"price": 10}], None, None, "ann"),
            build_order(2, {"status": "shipped"}, [{"price": 10, "qty": -2}], None, None, "bob"),
        ]
        self.assert_same(orders)

    def test_does_not_mutate_input(self):
        orders = [build_order(1, {"status": "shipped"}, [{"price": 20, "discount": 2}], "HALF", "EUR", "ann")]
        snapshot = copy.deepcopy(orders)
        rates = {"USD": 1.0, "EUR": 1.1}
        summarize(orders, rates=rates)
        self.assertEqual(orders, snapshot)
        self.assertEqual(rates, {"USD": 1.0, "EUR": 1.1})

    def test_signature_default_currency(self):
        order = build_order(1, {"status": "shipped"}, [{"price": 100}], None, "EUR", "ann")
        rates = {"USD": 1.0, "EUR": 1.1}
        self.assertEqual(summarize([order], rates=rates), original_orders.summarize([order], rates=rates))


if __name__ == "__main__":
    unittest.main()
