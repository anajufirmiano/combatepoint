from geoalchemy2 import Geography


def GeoPoint() -> Geography:  # noqa: N802
    # spatial_index=False: os índices GIST são declarados explicitamente em __table_args__
    return Geography(geometry_type="POINT", srid=4326, spatial_index=False)


def GeoPolygon() -> Geography:  # noqa: N802
    return Geography(geometry_type="POLYGON", srid=4326, spatial_index=False)
