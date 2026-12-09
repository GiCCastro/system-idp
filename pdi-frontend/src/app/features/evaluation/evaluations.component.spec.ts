import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { CompetenceResponse } from '../../core/models/competence/competence.model';
import { EvaluationQuestionDetailResponse } from '../../core/models/evaluation/evaluation-question.model';
import { EvaluationDetailResponse } from '../../core/models/evaluation/evaluation.model';
import { FormQuestionDetailResponse } from '../../core/models/evaluation/form-question.model';
import { ApiClientService } from '../../core/services/api-client.service';
import { AuthService } from '../../core/services/auth/auth.service';
import { CompetenceService } from '../../core/services/competence/competence.service';
import { PositionService } from '../../core/services/competence/position.service';
import { DevelopmentService } from '../../core/services/development/development.service';
import { EvaluationAnswerService } from '../../core/services/evaluation/evaluation-answer.service';
import { EvaluationQuestionService } from '../../core/services/evaluation/evaluation-question.service';
import { EvaluationService } from '../../core/services/evaluation/evaluation.service';
import { FormQuestionService } from '../../core/services/evaluation/form-question.service';
import { FeedbackService } from '../../core/services/feedback.service';
import { UserService } from '../../core/services/user/user.service';
import { EvaluationsComponent } from './evaluations.component';

describe('EvaluationsComponent question editing', () => {
  let component: EvaluationsComponent;
  let formQuestions: jasmine.SpyObj<FormQuestionService>;
  let feedback: jasmine.SpyObj<FeedbackService>;

  const competence: CompetenceResponse = {
    id: 8,
    name: 'Comunicação',
    description: 'Comunicação clara'
  };
  const evaluation: EvaluationDetailResponse = {
    id: 17,
    created_at: '2026-01-01T00:00:00Z',
    user: { id: 1, name: 'Pessoa avaliada', email: 'pessoa@example.com', np: '100' },
    evaluator: { id: 2, name: 'RH', email: 'rh@example.com', np: '200' },
    type: 'MANAGER',
    cycle: '2026.1'
  };
  const linkedQuestion = (): EvaluationQuestionDetailResponse => ({
    evaluation: {
      id: evaluation.id,
      user_id: evaluation.user.id,
      evaluator_id: evaluation.evaluator.id,
      type: evaluation.type,
      cycle: evaluation.cycle,
      created_at: evaluation.created_at
    },
    question: {
      id: 41,
      competence_id: competence.id,
      question_text: 'Pergunta gerada pela IA'
    }
  });
  const activeQuestion = (id: number, versionNumber: number): FormQuestionDetailResponse => ({
    id,
    question_text: 'Pergunta ajustada',
    competence,
    version_number: versionNumber
  });

  beforeEach(() => {
    formQuestions = jasmine.createSpyObj<FormQuestionService>('FormQuestionService', [
      'list',
      'update'
    ]);
    feedback = jasmine.createSpyObj<FeedbackService>('FeedbackService', [
      'showSuccess',
      'showWarning',
      'showError'
    ]);
    formQuestions.list.and.resolveTo({
      total: 0,
      page: 1,
      limit: 100,
      total_pages: 1,
      items: []
    });

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { isHr: () => true } },
        { provide: ApiClientService, useValue: {} },
        { provide: UserService, useValue: {} },
        { provide: PositionService, useValue: {} },
        { provide: CompetenceService, useValue: {} },
        { provide: FormQuestionService, useValue: formQuestions },
        { provide: EvaluationService, useValue: {} },
        { provide: EvaluationQuestionService, useValue: {} },
        { provide: EvaluationAnswerService, useValue: {} },
        { provide: DevelopmentService, useValue: {} },
        { provide: FeedbackService, useValue: feedback },
        { provide: ActivatedRoute, useValue: { queryParams: of({}) } },
        { provide: Router, useValue: jasmine.createSpyObj<Router>('Router', ['navigate']) }
      ]
    });
    component = TestBed.runInInjectionContext(() => new EvaluationsComponent());
    component.selectedEvaluation.set(evaluation);
    component.evaluationQuestions.set([linkedQuestion()]);
    component.isCycleLocked.set(false);
  });

  it('updates the displayed linked question without changing its ID', async () => {
    const linked = linkedQuestion();
    component.startEvaluationQuestionEdit(linked);
    component.evaluationQuestionEditText = 'Pergunta revisada';
    component.answerDrafts[41] = {
      question_id: 41,
      score: 4,
      answer_text: 'Evidência existente no rascunho'
    };
    formQuestions.update.and.resolveTo({
      message: 'Atualizada',
      id: 41,
      question_text: 'Pergunta revisada',
      version_number: 2,
      created_new_version: false
    });

    await component.saveEvaluationQuestionEdit(linked);

    expect(formQuestions.update).toHaveBeenCalledOnceWith(41, 'Pergunta revisada');
    expect(component.evaluationQuestions()[0].question).toEqual({
      ...linked.question,
      question_text: 'Pergunta revisada',
      version_number: 2
    });
    expect(component.answerDrafts[41].question_id).toBe(41);
    expect(feedback.showSuccess).toHaveBeenCalledOnceWith('Questão editada com sucesso.');
  });

  it('keeps the existing evaluation linked to the original ID when a new version is created', async () => {
    const linked = linkedQuestion();
    component.startEvaluationQuestionEdit(linked);
    component.evaluationQuestionEditText = 'Pergunta revisada';
    formQuestions.update.and.resolveTo({
      message: 'Nova versão',
      id: 78,
      question_text: 'Pergunta revisada',
      version_number: 2,
      created_new_version: true
    });
    formQuestions.list.and.resolveTo({
      total: 1,
      page: 1,
      limit: 100,
      total_pages: 1,
      items: [activeQuestion(78, 2)]
    });

    await component.saveEvaluationQuestionEdit(linked);

    expect(component.evaluationQuestions()[0].question).toEqual(linked.question);
    expect(component.allFormQuestions()).toEqual([activeQuestion(78, 2)]);
    expect(component.availableQuestionsToLink()).toEqual([]);
    expect(formQuestions.update).toHaveBeenCalledOnceWith(41, 'Pergunta revisada');
    expect(feedback.showSuccess).toHaveBeenCalledOnceWith(
      'Uma nova versão foi criada para avaliações futuras. Esta avaliação mantém a pergunta original vinculada.'
    );
  });

  it('reports API errors without changing the question', async () => {
    const linked = linkedQuestion();
    component.startEvaluationQuestionEdit(linked);
    component.evaluationQuestionEditText = 'Pergunta revisada';
    formQuestions.update.and.rejectWith(new Error('Falha de validação'));

    await component.saveEvaluationQuestionEdit(linked);

    expect(component.evaluationQuestions()[0].question).toEqual(linked.question);
    expect(component.evaluationQuestionEditId()).toBe(41);
    expect(feedback.showError).toHaveBeenCalledOnceWith(
      'Não foi possível editar a questão. Falha de validação'
    );
    expect(feedback.showSuccess).not.toHaveBeenCalled();
  });
});
