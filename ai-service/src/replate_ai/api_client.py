import json
import os
import time
from datetime import date
from http.client import HTTPException
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from .contract import MENU_COLUMNS, RECORD_COLUMNS, LISTING_COLUMNS, TrainingData, load_training_data
from .recommend import RecommendationRun


class ApiError(ValueError):
    pass


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class AiApiClient:
    def __init__(self, base_url: str, api_key: str, timeout: float = 15):
        try:
            url = urlsplit(base_url)
            port = url.port
        except ValueError:
            raise ApiError("AI_API_BASE_URL harus berupa origin HTTP/HTTPS yang valid.") from None
        loopback = url.hostname in {"localhost", "127.0.0.1", "::1"}
        if (not url.hostname or url.username is not None or url.password is not None or port == 0
                or url.path not in {"", "/"} or url.query or url.fragment
                or not (url.scheme == "https" or (url.scheme == "http" and loopback))
                or any(char.isspace() for char in base_url)):
            raise ApiError("AI_API_BASE_URL harus berupa origin HTTPS atau HTTP loopback.")
        if not api_key or not all(33 <= ord(char) <= 126 for char in api_key):
            raise ApiError("AI_TRAINING_API_KEY belum diisi atau formatnya tidak valid.")
        self._base_url = base_url.rstrip("/")
        self.is_loopback = loopback
        self._api_key = api_key
        self._timeout = timeout
        self._opener = build_opener(_NoRedirect())

    @classmethod
    def from_env(cls):
        return cls(os.environ.get("AI_API_BASE_URL", ""), os.environ.get("AI_TRAINING_API_KEY", ""))

    def _request(self, path: str, operation: str, body: bytes | None = None) -> dict:
        headers = {"Accept": "application/json", "x-api-key": self._api_key}
        if body is not None:
            headers["Content-Type"] = "application/json"
        request = Request(self._base_url + path, data=body, headers=headers)
        attempts = 2 if body is not None else 1
        for attempt in range(attempts):
            try:
                with self._opener.open(request, timeout=self._timeout) as response:
                    if response.status != 200 or response.headers.get_content_type() != "application/json":
                        raise ApiError(f"{operation}: respons API tidak valid.")
                    limit = 16 * 1024 * 1024
                    raw = response.read(limit + 1)
                    if len(raw) > limit:
                        raise ApiError(f"{operation}: respons API terlalu besar.")
                break
            except HTTPError as error:
                status = error.code
                error.close()
                if status in {401, 403}:
                    raise ApiError(f"{operation}: autentikasi API ditolak (HTTP {status}).") from None
                if status not in {502, 503, 504} or attempt + 1 == attempts:
                    raise ApiError(f"{operation}: API mengembalikan HTTP {status}.") from None
            except (OSError, HTTPException) as error:
                reason = error.reason if isinstance(error, URLError) else error
                if attempt + 1 == attempts:
                    detail = "waktu koneksi atau respons habis" if isinstance(reason, TimeoutError) else "koneksi API gagal"
                    raise ApiError(f"{operation}: {detail}.") from None
            time.sleep(0.25)
        try:
            data = json.loads(raw)
        except (UnicodeError, ValueError, RecursionError):
            raise ApiError(f"{operation}: respons JSON tidak valid.") from None
        if not isinstance(data, dict):
            raise ApiError(f"{operation}: respons JSON harus berupa objek.")
        return data

    def restaurants(self) -> list[int]:
        result = self._request("/api/ai/restaurants", "Ambil daftar restoran")
        rows = result.get("restaurants")
        if not isinstance(rows, list) or any(
            not isinstance(row, dict) or type(row.get("restaurantId")) is not int
            or not 1 <= row["restaurantId"] <= 2_147_483_647 for row in rows
        ):
            raise ApiError("Ambil daftar restoran: respons tidak sesuai kontrak.")
        ids = [row["restaurantId"] for row in rows]
        if len(ids) != len(set(ids)):
            raise ApiError("Ambil daftar restoran: ID restoran duplikat.")
        return ids

    def training_data(self, restaurant_id: int, start: date, end: date, *, synthetic: bool = False) -> TrainingData:
        query = urlencode({"restaurantId": restaurant_id, "from": start.isoformat(), "to": end.isoformat()})
        data = self._request(f"/api/ai/training-data?{query}", "Ambil histori")
        if data.get("schemaVersion") != "1" or type(data.get("synthetic")) is not bool:
            raise ApiError("Ambil histori: metadata respons tidak sesuai kontrak.")
        for key, columns in (("menus", MENU_COLUMNS), ("productionRecords", RECORD_COLUMNS),
                             ("surplusListings", LISTING_COLUMNS)):
            rows = data.get(key, [] if key == "surplusListings" else None)
            if not isinstance(rows, list) or any(not isinstance(row, dict) or not row.keys() >= set(columns) for row in rows):
                raise ApiError(f"Ambil histori: {key} tidak sesuai kontrak.")
        menus = data["menus"]
        if any(type(menu["menuId"]) is not int or menu["menuId"] < 1
               or type(menu["restaurantId"]) is not int or menu["restaurantId"] != restaurant_id
               or type(menu["isActive"]) is not bool for menu in menus):
            raise ApiError("Ambil histori: identitas menu atau restoran tidak valid.")
        menu_ids = {menu["menuId"] for menu in menus}
        if len(menu_ids) != len(menus) or any(type(row["menuId"]) is not int or row["menuId"] not in menu_ids
                                            for row in data["productionRecords"]):
            raise ApiError("Ambil histori: referensi menu tidak valid.")
        data["synthetic"] = data["synthetic"] or synthetic
        return load_training_data(data)

    def save(self, run: RecommendationRun) -> None:
        body = run.to_json().encode("utf-8")
        result = self._request("/api/ai/recommendations", "Simpan rekomendasi", body)
        expected = {"saved": len(run.recommendations), "skipped": len(run.skipped)}
        if any(type(result.get(key)) is not int or result[key] != value for key, value in expected.items()):
            raise ApiError("Simpan rekomendasi: konfirmasi API tidak sesuai kontrak.")
