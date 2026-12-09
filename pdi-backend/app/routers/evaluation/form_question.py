from fastapi import APIRouter, HTTPException, Depends, status, Query
from sqlalchemy.orm import Session

from app.config.database import get_db
from app.config import security
from app.models.competence.competence import Competence
from app.models.evaluation.evaluation_answer import EvaluationAnswer
from app.models.evaluation.form_question import FormQuestion
from app.schemas.evaluation.form_question import FormQuestionCreate, FormQuestionDetailResponse, FormQuestionResponse, FormQuestionCreateResponse, FormQuestionUpdate, FormQuestionUpdateResponse
from app.utils.pagination import PaginatedResponse, paginate

router = APIRouter(prefix="/form_question", tags=["Form_Question"])

@router.post(
    "/create",
    status_code=status.HTTP_201_CREATED,
    response_model=FormQuestionCreateResponse,
    summary="Cria uma nova questão de formulário para a empresa do usuário logado."
)
def create_form_question(
    form_question: FormQuestionCreate,
    db: Session = Depends(get_db),
    user_logged: dict = Depends(security.get_logged_in_user)
):
    roles_permitted = ["Recursos Humanos"]
    if user_logged["role"] not in roles_permitted:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso Negado. Apenas membros do RH podem criar questões de formulário."
        )

    enterprise_id = user_logged.get("enterprise_id")
    if not enterprise_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Usuário logado não possui empresa vinculada."
        )
        
    existing_competence = db.query(Competence).filter(Competence.id == form_question.competence_id).first()
    if not existing_competence:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A competência informada não existe no sistema."
        )

    if existing_competence.enterprise_id != enterprise_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso negado. A competência informada pertence a outra empresa."
        )
        
    new_form_question = FormQuestion(
        question_text = form_question.question_text,
        competence_id = form_question.competence_id,
        enterprise_id = enterprise_id
    )
    
    try:
        db.add(new_form_question)
        db.commit()
        db.refresh(new_form_question)
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao cadastrar a questão de formulário: {str(e)}"
        )
        
    return FormQuestionCreateResponse(
        message = "Questão de formulário criada com sucesso!",
        form_question = FormQuestionResponse(
            id=new_form_question.id,
            question_text=new_form_question.question_text,
            competence_id=new_form_question.competence_id,
        )
    )
    
@router.patch(
    "/update/{form_question_id}",
    response_model=FormQuestionUpdateResponse,
    summary="Atualiza uma questão de formulário."
)

def update_form_question(
    form_question_id: int,
    form_question_update: FormQuestionUpdate,
    db: Session = Depends(get_db),
    user_logged: dict = Depends(security.get_logged_in_user)
):
    roles_permitted = ["Recursos Humanos"]
    if user_logged["role"] not in roles_permitted:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso Negado. Apenas membros do RH podem atualizar questões de formulário."
        )

    existing_form_question = db.query(FormQuestion).filter(FormQuestion.id == form_question_id).first()
    if not existing_form_question:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="A questão de formulário informada não existe no sistema."
        )
    
    enterprise_id = user_logged.get("enterprise_id")
    if existing_form_question.enterprise_id != enterprise_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Acesso negado. A questão de formulário pertence a outra empresa."
        )

    if not existing_form_question.is_active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Esta versão da pergunta está inativa. Atualize a versão ativa."
        )

    if form_question_update.question_text is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="O texto da pergunta é obrigatório."
        )

    has_answers = db.query(EvaluationAnswer.id).filter(
        EvaluationAnswer.question_id == existing_form_question.id
    ).first() is not None

    if has_answers:
        existing_form_question.is_active = False
        updated_form_question = FormQuestion(
            question_text=form_question_update.question_text,
            competence_id=existing_form_question.competence_id,
            enterprise_id=existing_form_question.enterprise_id,
            is_active=True,
            version_number=existing_form_question.version_number + 1,
            previous_version_id=existing_form_question.id,
        )
        db.add(updated_form_question)
        created_new_version = True
    else:
        existing_form_question.question_text = form_question_update.question_text
        updated_form_question = existing_form_question
        created_new_version = False
    
    try:
        db.commit()
        db.refresh(updated_form_question)
    except Exception as e:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro interno ao atualizar a questão de formulário: {str(e)}"
        )
        
    return FormQuestionUpdateResponse(
        message=(
            "Nova versão da questão criada com sucesso!"
            if created_new_version
            else "Questão de formulário atualizada com sucesso!"
        ),
        id=updated_form_question.id,
        question_text=updated_form_question.question_text,
        version_number=updated_form_question.version_number,
        created_new_version=created_new_version,
    )

@router.get(
    "/list",
    response_model=PaginatedResponse[FormQuestionDetailResponse],
    summary="Lista todas as questões de formulário da empresa cadastradas com paginação."
)
def list_form_questions(
    page: int = Query(default=1, ge=1, description="Número da página"),
    limit: int = Query(default=10, ge=1, le=100, description="Quantidade por página"),
    db: Session = Depends(get_db),
    user_logged: dict = Depends(security.get_logged_in_user)
):
    query = db.query(FormQuestion)
    query = query.filter(FormQuestion.is_active.is_(True))
    if user_logged.get("enterprise_id"):
        query = query.filter(FormQuestion.enterprise_id == user_logged["enterprise_id"])
    query = query.order_by(FormQuestion.id.asc())
    return paginate(query, page=page, limit=limit)
