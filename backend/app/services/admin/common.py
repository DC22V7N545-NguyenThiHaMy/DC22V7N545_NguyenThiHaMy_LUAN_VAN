"""Helpers shared by several admin route groups."""
import json
from datetime import timedelta
from fastapi import HTTPException
from app.core.local_time import local_today


def date_window(start, end, default_days=30, longest=366):
    """The report's days: both ends included, the last 30 days when left out."""
    end = end or local_today()  # Việt Nam's today, not UTC's
    start = start or end - timedelta(days=default_days - 1)
    if start > end: raise HTTPException(422, 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.')
    if (end - start).days + 1 > longest: raise HTTPException(422, f'Chỉ xem được tối đa {longest} ngày một lần.')
    return start, end

def serialize_run(run):
    return {'id': run.id, 'kind': run.kind, 'status': run.status, 'message': run.message, 'result': json.loads(run.result), 'created_at': run.created_at.isoformat(), 'finished_at': run.finished_at.isoformat() if run.finished_at else None}
