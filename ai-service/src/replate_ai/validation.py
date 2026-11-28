from collections import Counter
from dataclasses import dataclass
from datetime import date
from typing import Any

import pandas as pd

from .contract import TrainingData, serialize_json

QUANTITIES = ("producedQuantity", "soldQuantity", "surplusQuantity")


@dataclass
class ValidationResult:
    clean_records: pd.DataFrame
    issues: list[dict[str, Any]]

    def summary(self) -> dict[str, int]:
        return dict(sorted(Counter(issue["code"] for issue in self.issues).items()))


def validate(data: TrainingData, as_of: date | str | None = None) -> ValidationResult:
    records = data.production_records
    cutoff = pd.Timestamp(as_of).normalize() if as_of is not None else None
    menu_ids = set(data.menus["menuId"])
    duplicate = records.duplicated(["menuId", "productionDate"], keep=False)
    issues = []
    clean_positions = []
    for position, row in enumerate(records.to_dict("records")):
        day = row["productionDate"]
        valid_day = pd.notna(day)
        menu_id = row["menuId"]
        quantities = [row[name] for name in QUANTITIES]
        integers = all(
            type(value) is int or (type(value) is float and value.is_integer())
            for value in quantities
        )
        errors = {}
        if not integers:
            errors["NON_INTEGER_QUANTITY"] = "Quantities must be integers"
        if any(type(value) in (int, float) and value < 0 for value in quantities):
            errors["NEGATIVE_QUANTITY"] = "Quantities must be non-negative"
        if integers:
            produced, sold, surplus = map(int, quantities)
            if sold + surplus != produced:
                errors["INCONSISTENT_TOTAL"] = "Sold plus surplus must equal produced"
        if not valid_day:
            errors["INVALID_DATE"] = "Invalid production date"
        elif duplicate.iloc[position]:
            errors["DUPLICATE_RECORD"] = "Duplicate menu and production date"
        if type(menu_id) is not int or menu_id not in menu_ids:
            errors["UNKNOWN_MENU"] = "Menu does not exist"
        if valid_day and cutoff is not None and day > cutoff:
            errors["FUTURE_DATE"] = "Production date is after the cutoff"
        if not errors:
            clean_positions.append(position)
        for code, message in errors.items():
            issues.append({
                "productionRecordId": row["productionRecordId"], "menuId": menu_id,
                "productionDate": day.date().isoformat() if valid_day else None,
                "code": code, "message": message,
            })
    clean = records.iloc[clean_positions].copy()
    for name in QUANTITIES:
        clean[name] = pd.to_numeric(clean[name])
    return ValidationResult(clean, sorted(issues, key=serialize_json))
