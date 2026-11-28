import json
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import pandas as pd

MENU_COLUMNS = ("menuId", "restaurantId", "name", "normalPrice", "isActive")
RECORD_COLUMNS = (
    "productionRecordId", "menuId", "productionDate", "producedQuantity",
    "soldQuantity", "surplusQuantity", "recordedAt",
)
LISTING_COLUMNS = (
    "surplusListingId", "productionRecordId", "rescuePrice", "initialQuantity",
    "availableQuantity", "pickupStart", "pickupEnd", "status",
)


class ContractError(ValueError):
    pass


@dataclass
class TrainingData:
    menus: pd.DataFrame
    production_records: pd.DataFrame
    surplus_listings: pd.DataFrame
    synthetic: bool
    exported_at: str | None


def load_training_data(path_or_dict: str | Path | dict[str, Any]) -> TrainingData:
    try:
        document = (path_or_dict if isinstance(path_or_dict, dict)
                    else json.loads(Path(path_or_dict).read_text(encoding="utf-8")))
    except (OSError, ValueError) as exc:
        raise ContractError(f"Cannot read training data: {exc}") from exc
    if not isinstance(document, dict):
        raise ContractError("Training data must be a JSON object")
    for key in ("menus", "productionRecords"):
        if key not in document:
            raise ContractError(f"Missing required key: {key}")

    def frame(key: str, columns: tuple[str, ...]) -> pd.DataFrame:
        rows = document.get(key, [])
        if not isinstance(rows, list) or any(not isinstance(row, dict) for row in rows):
            raise ContractError(f"{key} must be an array of objects")
        return pd.DataFrame(rows, columns=list(columns), dtype=object)

    synthetic = document.get("synthetic", False)
    if not isinstance(synthetic, bool):
        raise ContractError("synthetic must be a boolean")
    records = frame("productionRecords", RECORD_COLUMNS)
    records["productionDate"] = pd.to_datetime(
        records["productionDate"].astype("string"), format="%Y-%m-%d", errors="coerce"
    ).dt.normalize()
    return TrainingData(
        frame("menus", MENU_COLUMNS), records, frame("surplusListings", LISTING_COLUMNS),
        synthetic, document.get("exportedAt"),
    )


def serialize_json(document: Any) -> str:
    return json.dumps(document, sort_keys=True, ensure_ascii=False, indent=2, allow_nan=False)


def write_json(path: str | Path, document: Any) -> None:
    destination = Path(path)
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes((serialize_json(document) + "\n").encode("utf-8"))
