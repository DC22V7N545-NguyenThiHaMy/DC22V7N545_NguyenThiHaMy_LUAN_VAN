"""Admin API, group "Trí tuệ nhân tạo" (/api/admin, admin session required; each route declares its permission group)."""
from fastapi import APIRouter, Depends, Query
from app.core.database import get_db
from app.schemas import AISettings, Experiment, ModelSettings
from app.services.accounts.auth import admin_user
from app.services.accounts.permissions import allow
from app.services.admin import ai as ai_service

router = APIRouter(prefix='/api/admin', dependencies=[Depends(admin_user)])

@router.get('/ai/status', dependencies=allow('ai'))
def ai_status(db=Depends(get_db)):
    return ai_service.ai_status(db=db)

@router.put('/ai/settings', dependencies=allow('ai'))
def ai_settings(payload: AISettings, db=Depends(get_db), user=Depends(admin_user)):
    return ai_service.ai_settings(payload=payload, db=db, user=user)

@router.get('/ai/models', dependencies=allow('ai'))
def model_settings(db=Depends(get_db)):
    from app.ai.model_config import PRESETS, get_config
    return {**get_config(db), 'presets': PRESETS}

@router.put('/ai/models', dependencies=allow('ai'))
def save_model_settings(payload: ModelSettings, db=Depends(get_db), user=Depends(admin_user)):
    return ai_service.save_model_settings(payload=payload, db=db, user=user)

@router.post('/audit/{entry_id}/revert', dependencies=allow('ai'))
def revert_change(entry_id: int, db=Depends(get_db), user=Depends(admin_user)):
    """Undo one recorded change of α or of the behaviour model: the setting goes back to its value before that change."""
    return ai_service.revert_change(entry_id=entry_id, db=db, user=user)

@router.get('/online', dependencies=allow('ai'))
def online(days: int = Query(30, ge=1, le=365), db=Depends(get_db)):
    from app.services.recommendation.experiments import online_metrics
    return online_metrics(db, days)

@router.put('/experiment', dependencies=allow('ai'))
def experiment(payload: Experiment, db=Depends(get_db), user=Depends(admin_user)):
    return ai_service.experiment(payload=payload, db=db, user=user)

@router.post('/ai/{kind}', dependencies=allow('ai'), status_code=202)
def start_ai_task(kind: str, k: int = Query(10, ge=1, le=50), db=Depends(get_db), user=Depends(admin_user)):
    return ai_service.start_ai_task(kind=kind, k=k, db=db, user=user)

@router.get('/ai/runs/{run_id}', dependencies=allow('ai'))
def get_run(run_id: int, db=Depends(get_db)):
    return ai_service.get_run(run_id=run_id, db=db)

@router.get('/evaluations', dependencies=allow('ai'))
def evaluations(db=Depends(get_db)):
    return ai_service.evaluations(db=db)

@router.get('/methodology', dependencies=allow('ai'))
def methodology(db=Depends(get_db)):
    """The recommender as it runs now, for the thesis page and its export (app/services/recommendation/methodology.py). Read-only."""
    from app.services.recommendation.methodology import describe
    return describe(db)

@router.get('/dataset', dependencies=allow('ai'))
def dataset(db=Depends(get_db)):
    return ai_service.dataset(db=db)
