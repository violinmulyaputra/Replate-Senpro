from datetime import date, datetime, time, timedelta, timezone
from typing import Any

import numpy as np

NOTICE = "SYNTHETIC DATA — generated for development/testing only; not real Replate data."


def generate_synthetic(
    seed: int = 42, start: str = "2026-08-03", days: int = 112,
) -> dict[str, Any]:
    first_day = date.fromisoformat(start)
    if days < 1:
        raise ValueError("days must be at least 1")
    rng = np.random.default_rng(seed)
    menus = [
        {"menuId": menu_id, "restaurantId": 1 if menu_id <= 3 else 2,
         "name": name, "normalPrice": 18000 + menu_id * 2000, "isActive": menu_id != 4}
        for menu_id, name in enumerate(
            ("Nasi Ayam", "Nasi Ikan", "Sop Sayur", "Mie Goreng", "Nasi Tahu", "Bubur Ayam"), 1
        )
    ]
    records = []
    listings = []
    for menu_id in range(1, 7):
        history_days = days if menu_id <= 4 else min(days, 6 if menu_id == 5 else 2)
        for offset in range(days - history_days, days):
            if menu_id <= 4 and offset != 0 and rng.random() < 0.08:
                continue
            day = first_day + timedelta(days=offset)
            mean = 20 + menu_id + offset * 0.045
            if menu_id in (1, 2) and day.weekday() in (4, 5):
                mean *= 1.45
            demand = int(rng.poisson(mean))
            produced = max(1, round(rng.normal(mean * 1.08, 5)))
            sold = 0 if menu_id <= 3 and offset in (0, 27) else min(produced, demand)
            surplus = produced - sold
            record_id = len(records) + 1
            records.append({
                "productionRecordId": record_id, "menuId": menu_id,
                "productionDate": day.isoformat(), "producedQuantity": produced,
                "soldQuantity": sold, "surplusQuantity": surplus,
                "recordedAt": f"{day.isoformat()}T15:00:00Z",
            })
            if surplus > 0 and rng.random() < 0.60:
                available = surplus - int(rng.binomial(surplus, 0.65))
                listings.append({
                    "surplusListingId": len(listings) + 1, "productionRecordId": record_id,
                    "rescuePrice": 9000 + menu_id * 1000, "initialQuantity": surplus,
                    "availableQuantity": available, "pickupStart": f"{day.isoformat()}T10:00:00Z",
                    "pickupEnd": f"{day.isoformat()}T14:00:00Z",
                    "status": "SoldOut" if available == 0 else "Expired",
                })
    first_by_menu = {}
    for record in records:
        first_by_menu.setdefault(record["menuId"], record)
    for menu_id in (1, 2):
        first_by_menu[menu_id]["producedQuantity"] += 1
    negative = first_by_menu[3]
    negative["soldQuantity"] = -1
    negative["surplusQuantity"] = negative["producedQuantity"] + 1
    records.append({**first_by_menu[4], "productionRecordId": len(records) + 1})
    exported = datetime.combine(first_day + timedelta(days=days), time(), timezone.utc)
    return {
        "schemaVersion": "1", "synthetic": True, "notice": NOTICE,
        "exportedAt": exported.isoformat().replace("+00:00", "Z"), "menus": menus,
        "productionRecords": records, "surplusListings": listings,
    }
