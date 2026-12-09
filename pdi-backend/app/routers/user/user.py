from fastapi import APIRouter, Depends, Query, HTTPException, status
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.config import security
from app.models.auth.role import Role
from app.models.auth.user import User
from app.models.competence.position import Position
from app.schemas.auth.user import UserDetailResponse, UserUpdate, UserUpdateResponse
from app.utils.pagination import PaginatedResponse, paginate

router = APIRouter(prefix="/users", tags=["Users"])

@router.patch(
    "/update/{user_id}",
    status_code=status.HTTP_200_OK,
    response_model=UserUpdateResponse,
    summary="Atualiza os dados de um usuário específico."
)
def update_user(
    user_id: int,
    user: UserUpdate,
    db: Session = Depends(get_db),
    user_logged: dict = Depends(security.get_logged_in_user),
):
    roles_permitted = ["Recursos Humanos"]
    
    if user_logged["role"] not in roles_permitted:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso negado. Apenas membros do RH podem atualizar usuários."
        )
        
    existing_user = db.query(User).filter(User.id == user_id).first()
    if not existing_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Usuário não encontrado."
        )

    if user.email and user.email != existing_user.email:
        if db.query(User).filter(User.email == user.email).first():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Este e-mail já está cadastrado no sistema."
            )
    else:
        user.email = existing_user.email 
        
    existing_role = db.query(Role).filter(Role.id == user.role_id).first()
    if not existing_role:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A role informada não existe no sistema."
        )
   
    if user.manager_id:
        existing_manager = db.query(User).filter(User.id == user.manager_id).first()
        if not existing_manager:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="O usuário informado como gestor não existe no sistema."
         )
            
        if user_logged.get("enterprise_id") and existing_manager.enterprise_id != user_logged["enterprise_id"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="O gestor vinculado deve pertencer à mesma empresa do colaborador."
            )
                
        manager_role = db.query(Role).filter(Role.id == existing_manager.role_id).first()
        if not manager_role or manager_role.name != "Gestor":
                raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="O superior vinculado deve ter o perfil de Gestor."
                )
        manager_name = existing_manager.name
    
    if user.position_id:
        existing_position = db.query(Position).filter(Position.id == user.position_id).first()
        if not existing_position:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="O cargo informado não existe no sistema."
            )
            
    else:
        user.position_id = existing_user.position_id
    
    if user_logged.get("enterprise_id") and existing_user.enterprise_id != user_logged["enterprise_id"]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="O colaborador deve pertencer à empresa."
        )
        
    
    existing_user.name = user.name
    existing_user.email = user.email
    existing_user.role_id = user.role_id
    existing_user.manager_id = user.manager_id
    existing_user.position_id = user.position_id
    
    try: 
        db.add(existing_user)
        db.commit()
        db.refresh(existing_user)
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro interno ao atualizar usuário {str(e)}."
        )
        
    return UserUpdateResponse(
        message="Usuário atualizado com sucesso!",
        name=existing_user.name,
        email=existing_user.email,
        role_id=existing_user.role_id,
        manager_id=existing_user.manager_id,
        position_id=existing_user.position_id
    )

@router.get(
    "/list",
    response_model=PaginatedResponse[UserDetailResponse],
    summary="Lista todos os usuários cadastrados no sistema com paginação."
)
def list_users(
    page: int = Query(default=1, ge=1, description="Número da página"),
    limit: int = Query(default=10, ge=1, le=100, description="Quantidade por página"),
    db: Session = Depends(get_db),
    user_logged: dict = Depends(security.get_logged_in_user)
):
    roles_permitted = ["Recursos Humanos"]
    if user_logged["role"] not in roles_permitted:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso negado. Apenas membros do RH podem listar colaboradores."
        )

    query = db.query(User)
    if user_logged.get("enterprise_id"):
        query = query.filter(User.enterprise_id == user_logged["enterprise_id"])

    return paginate(query, page=page, limit=limit)


@router.get(
    "/{user_id}",
    response_model=UserDetailResponse,
    summary="Busca os detalhes de um usuário específico por ID."
)
def get_user_by_id(
    user_id: int,
    db: Session = Depends(get_db),
    user_logged: dict = Depends(security.get_logged_in_user)
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Usuário não encontrado."
        )

    if user_logged.get("enterprise_id") and user.enterprise_id != user_logged["enterprise_id"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso negado. Este colaborador pertence a outra empresa."
        )

    is_self = (user.id == user_logged["user_id"])
    is_manager = (user.manager_id == user_logged["user_id"])
    is_hr = (user_logged["role"] == "Recursos Humanos")

    if not (is_self or is_manager or is_hr):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Você não tem permissão para visualizar os dados deste usuário."
        )

    return user
