def summarize(orders, currency="USD", rates=None):
    r = {}
    t = 0
    n = 0
    skipped = []
    c = {}
    if rates == None:
        rates = {"USD": 1.0}
    for i in range(len(orders)):
        o = orders[i]
        if o.get("status") != None:
            if o["status"] == "cancelled" or o["status"] == "refunded":
                skipped.append(o.get("id"))
                continue
            else:
                if o["status"] == "pending":
                    if o.get("paid") == True:
                        pass
                    else:
                        skipped.append(o.get("id"))
                        continue
        else:
            skipped.append(o.get("id"))
            continue
        cur = o.get("currency")
        if cur == None:
            cur = "USD"
        if not cur in rates:
            raise ValueError("unknown currency: " + str(cur))
        sub = 0
        for j in range(len(o.get("items", []))):
            it = o["items"][j]
            q = it.get("qty", 1)
            if q < 0:
                raise ValueError("negative qty in order " + str(o.get("id")))
            p = it["price"]
            d = it.get("discount", 0)
            if d > 0:
                if d >= 1:
                    d = 1
                sub = sub + q * p * (1 - d)
            else:
                sub = sub + q * p
        if o.get("coupon") != None:
            if o["coupon"] == "TENOFF":
                if sub >= 50:
                    sub = sub - 10
            elif o["coupon"] == "HALF":
                sub = sub / 2
            else:
                pass
        if sub < 0:
            sub = 0
        conv = sub * rates[cur] / rates.get(currency, 1.0)
        t = t + conv
        n = n + 1
        cust = o.get("customer", "anonymous")
        if cust in c:
            c[cust] = c[cust] + conv
        else:
            c[cust] = conv
    r["total"] = round(t, 2)
    r["count"] = n
    if n > 0:
        r["average"] = round(t / n, 2)
    else:
        r["average"] = 0.0
    top = None
    topv = -1
    for k in c:
        if c[k] > topv:
            topv = c[k]
            top = k
    r["top_customer"] = top
    r["skipped"] = skipped
    r["by_customer"] = {}
    for k in sorted(c.keys()):
        r["by_customer"][k] = round(c[k], 2)
    return r
