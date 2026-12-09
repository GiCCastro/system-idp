from sqlalchemy import Boolean, Column, ForeignKey, Integer, Text, true
from sqlalchemy.orm import relationship  
from app.config.database import Base

class FormQuestion(Base):
    __tablename__ = "form_question"
    
    id = Column(Integer, primary_key=True, autoincrement=True)
    question_text = Column(Text, nullable=False)
    competence_id = Column(Integer, ForeignKey("competence.id"), nullable=False)
    enterprise_id = Column(Integer, ForeignKey("enterprise.id"), nullable=False)
    is_active = Column(Boolean, nullable=False, default=True, server_default=true())
    version_number = Column(Integer, nullable=False, default=1, server_default="1")
    previous_version_id = Column(Integer, ForeignKey("form_question.id"), nullable=True)

    competence = relationship("Competence")
    enterprise = relationship("Enterprise")