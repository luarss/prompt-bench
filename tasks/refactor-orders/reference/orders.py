from collections import defaultdict

DEFAULT_CURRENCY = "USD"
EXCLUDED_STATUSES = {"cancelled", "refunded"}
TENOFF_MINIMUM = 50
TENOFF_AMOUNT = 10


def is_billable(order: dict) -> bool:
    status = order.get("status")
    if status is None or status in EXCLUDED_STATUSES:
        return False
    if status == "pending":
        return order.get("paid") is True
    return True


def line_total(item: dict, order_id) -> float:
    quantity = item.get("qty", 1)
    if quantity < 0:
        raise ValueError(f"negative qty in order {order_id}")
    discount = item.get("discount", 0)
    if discount <= 0:
        return quantity * item["price"]
    return quantity * item["price"] * (1 - min(discount, 1))


def apply_coupon(subtotal: float, coupon) -> float:
    if coupon == "TENOFF" and subtotal >= TENOFF_MINIMUM:
        return subtotal - TENOFF_AMOUNT
    if coupon == "HALF":
        return subtotal / 2
    return subtotal


def order_value(order: dict, target_currency: str, rates: dict) -> float:
    currency = order.get("currency")
    if currency is None:
        currency = DEFAULT_CURRENCY
    if currency not in rates:
        raise ValueError(f"unknown currency: {currency}")
    subtotal = sum(line_total(item, order.get("id")) for item in order.get("items", []))
    subtotal = max(apply_coupon(subtotal, order.get("coupon")), 0)
    return subtotal * rates[currency] / rates.get(target_currency, 1.0)


def top_customer(totals_by_customer: dict):
    if not totals_by_customer:
        return None
    return max(totals_by_customer, key=lambda name: totals_by_customer[name])


def summarize(orders, currency="USD", rates=None):
    rates = rates if rates is not None else {DEFAULT_CURRENCY: 1.0}
    skipped = []
    totals_by_customer = defaultdict(float)
    grand_total = 0
    counted = 0
    for order in orders:
        if not is_billable(order):
            skipped.append(order.get("id"))
            continue
        value = order_value(order, currency, rates)
        grand_total += value
        counted += 1
        totals_by_customer[order.get("customer", "anonymous")] += value
    return {
        "total": round(grand_total, 2),
        "count": counted,
        "average": round(grand_total / counted, 2) if counted else 0.0,
        "top_customer": top_customer(totals_by_customer),
        "skipped": skipped,
        "by_customer": {name: round(totals_by_customer[name], 2) for name in sorted(totals_by_customer)},
    }
