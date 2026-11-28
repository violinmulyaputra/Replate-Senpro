import pandas as pd


def build_dataset(
    clean_records: pd.DataFrame, menus: pd.DataFrame, listings: pd.DataFrame,
) -> pd.DataFrame:
    menu_info = menus[["menuId", "restaurantId", "name", "normalPrice", "isActive"]]
    dataset = clean_records.merge(
        menu_info.rename(columns={"name": "menuName"}), on="menuId", how="left",
    )
    quantities = ["initialQuantity", "availableQuantity"]
    listing_quantities = listings[["productionRecordId", *quantities]].copy()
    for name in quantities:
        listing_quantities[name] = pd.to_numeric(listing_quantities[name], errors="coerce")
    totals = listing_quantities.groupby("productionRecordId")[quantities].sum(min_count=1)
    totals["rescue_sold"] = totals["initialQuantity"] - totals["availableQuantity"]
    totals["sell_through_rate"] = totals["rescue_sold"] / totals["initialQuantity"].where(
        totals["initialQuantity"] != 0
    )
    dataset = dataset.merge(totals, on="productionRecordId", how="left")
    produced = dataset["producedQuantity"]
    surplus = dataset["surplusQuantity"]
    dataset["day_of_week"] = dataset["productionDate"].dt.dayofweek
    dataset["is_weekend"] = dataset["day_of_week"] >= 5
    dataset["surplus_ratio"] = surplus / produced.where(produced != 0)
    dataset["sold_out"] = (surplus == 0) & (produced > 0)
    dataset["zero_sales"] = dataset["soldQuantity"] == 0
    return dataset


def daily_calendar(dataset: pd.DataFrame, menu_id: int) -> pd.DataFrame:
    history = dataset.loc[dataset["menuId"] == menu_id].set_index("productionDate").sort_index()
    history["observed"] = True
    if history.empty:
        return history
    calendar = pd.date_range(history.index.min(), history.index.max(), name="productionDate")
    result = history.reindex(calendar)
    result["observed"] = calendar.isin(history.index)
    return result
