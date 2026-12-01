from geoalchemy2 import Geography, WKTElement
from geoalchemy2.elements import WKBElement
from geoalchemy2.shape import to_shape
from sqlalchemy import cast, func

from app.schemas.common import LatLng


def to_wkt_point(p: LatLng) -> WKTElement:
    """Valor para gravar em colunas geography(Point, 4326). WKT usa ordem (lng lat)."""
    return WKTElement(f"POINT({p.lng} {p.lat})", srid=4326)


def geog_point(lat: float, lng: float):
    """Expressão SQL de ponto geography para usar em ST_DWithin/ST_Distance."""
    return cast(func.ST_SetSRID(func.ST_MakePoint(lng, lat), 4326), Geography(srid=4326))


def to_latlng(value: WKBElement | None) -> LatLng | None:
    if value is None:
        return None
    point = to_shape(value)
    return LatLng(lat=point.y, lng=point.x)
