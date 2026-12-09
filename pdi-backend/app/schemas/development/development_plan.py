from datetime import date
from typing import Optional

from pydantic import BaseModel

from app.models.development.development_plan import PlanStatusEnum
from app.schemas.competence.competence import CompetenceResponse
from app.schemas.development.development import DevelopmentResponse


class DevelopmentPlanCreate(BaseModel):
    development_id: int
    competence_id: int
    gap: float
    action: str
    status: PlanStatusEnum = PlanStatusEnum.PENDING
    
class DevelopmentPlanUpdate(BaseModel):
    action: Optional[str] = None

class DevelopmentPlanUpdateResponse(BaseModel):
    message: str
    development_plan: DevelopmentPlanResponse

class DevelopmentPlanResponse(DevelopmentPlanCreate):
    id: int
    created_at: date
    
    class Config:
        from_attributes = True
        
class DevelopmentPlanDetailResponse(BaseModel):
    id: Optional[int] = None
    development: DevelopmentResponse
    competence: CompetenceResponse
    gap: float
    action: str
    status: PlanStatusEnum = PlanStatusEnum.PENDING 
    created_at: Optional[date] = None
    
    class Config: 
        from_attributes = True
        
class DevelopmentPlanCreateResponse(BaseModel):
    message: str
    development_plan: DevelopmentPlanResponse

class DevelopmentPlanStatusUpdate(BaseModel):
    status: PlanStatusEnum

class DevelopmentPlanStatusUpdateResponse(BaseModel):
    message: str
    development_plan: DevelopmentPlanResponse
    development_status: str

class DevelopmentPlanUpdateResponse(BaseModel):
    message: str
    action: Optional[str] = None
