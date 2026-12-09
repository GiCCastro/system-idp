import re
from pydantic import BaseModel, EmailStr, field_validator
from typing import Optional
from app.schemas.competence.position import PositionResponse


class UserCreate(BaseModel):
    cpf: str
    name: str
    email: EmailStr
    password: str
    np: str
    role_id: int
    manager_id: Optional[int] = None
    position_id: int
    enterprise_id: int

    @field_validator("cpf", mode="before")
    @classmethod
    def clean_cpf(cls, value: str) -> str:
        if isinstance(value, str):
            return re.sub(r"\D", "", value)
        return value
    
class UserUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[EmailStr] = None
    role_id: Optional[int] = None
    manager_id: Optional[int] = None
    position_id: Optional[int] = None
    
    
class UserResponse(BaseModel):
    id: int
    cpf: str
    name: str
    email: EmailStr
    np: str
    role: str
    manager: Optional[str] = None
    position: str
    enterprise: str
    
    class Config:
        from_attributes = True
            
class UserSimpleResponse(BaseModel):
    id: int
    name: str
    email: EmailStr
    np: str

    class Config:
        from_attributes = True

class RoleResponse(BaseModel):
    id: int
    name: str

    class Config:
        from_attributes = True

class EnterpriseResponse(BaseModel):
    id: int
    cnpj: str
    name: str
    email: EmailStr
    niche: str

    class Config:
        from_attributes = True

class UserDetailResponse(BaseModel):
    id: int
    cpf: str
    name: str
    email: EmailStr
    np: str
    role: RoleResponse
    position: PositionResponse
    enterprise: EnterpriseResponse
    manager: Optional[UserSimpleResponse] = None

    class Config:
        from_attributes = True

class UserCreateResponse(BaseModel):
    message: str
    user: UserResponse
    
class UserUpdateResponse(BaseModel):
    message: str
    name: Optional[str] = None
    email: Optional[EmailStr] = None
    role_id: Optional[int] = None
    manager_id: Optional[int] = None
    position_id: Optional[int] = None

class UserLogin(BaseModel):
    email: Optional[EmailStr] = None
    np: Optional[str] = None
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse
