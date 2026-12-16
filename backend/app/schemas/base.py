"""Shared by several schema modules: e-mail normalising, the image path type and whitespace squashing."""
import re
from typing import Annotated
from pydantic import Field


# A picture already on the server: shipped with the shop (/static/images) or uploaded by the admin (/static/uploads).
ImagePath = Annotated[str, Field(pattern=r'^/static/(images|uploads)/[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$')]


def clean_email(value):
    value = value.strip().lower()
    if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', value):
        raise ValueError('Email không hợp lệ')
    return value


def _text(value):
    return ' '.join(value.split())
