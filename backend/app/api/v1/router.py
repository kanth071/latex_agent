from fastapi import APIRouter
from backend.app.api.v1.endpoints import health, analyze, latex, pdf, detect, reports

api_router = APIRouter()

api_router.include_router(health.router, tags=["Health & Models"])
api_router.include_router(analyze.router, tags=["Browser Research Analysis"])
api_router.include_router(latex.router, prefix="/latex", tags=["LaTeX Processing"])
api_router.include_router(pdf.router, prefix="/pdf", tags=["PDF Processing & Coordinates"])
api_router.include_router(detect.router, prefix="/detect", tags=["Paragraph AI Detection"])
api_router.include_router(reports.router, prefix="/reports", tags=["PDF Annotation & Reports"])
