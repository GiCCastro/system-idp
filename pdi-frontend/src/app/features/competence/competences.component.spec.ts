import { TestBed } from '@angular/core/testing';
import { CompetenceResponse } from '../../core/models/competence/competence.model';
import { PositionCompetenceService } from '../../core/services/competence/position-competence.service';
import { CompetenceService } from '../../core/services/competence/competence.service';
import { PositionService } from '../../core/services/competence/position.service';
import { FormQuestionService } from '../../core/services/evaluation/form-question.service';
import { FeedbackService } from '../../core/services/feedback.service';
import { AuthService } from '../../core/services/auth/auth.service';
import { ApiClientService } from '../../core/services/api-client.service';
import { CompetencesComponent } from './competences.component';

describe('CompetencesComponent question editing', () => {
  let component: CompetencesComponent;
  let questions: jasmine.SpyObj<FormQuestionService>;
  let feedback: jasmine.SpyObj<FeedbackService>;
  const competence: CompetenceResponse = {
    id: 3,
    name: 'Colaboração',
    description: 'Trabalho em equipe'
  };

  const question = (id: number, versionNumber: number) => ({
    id,
    competence_id: competence.id,
    competence,
    question_text: 'Texto original',
    version_number: versionNumber
  });

  beforeEach(() => {
    questions = jasmine.createSpyObj<FormQuestionService>('FormQuestionService', [
      'list',
      'create',
      'update'
    ]);
    feedback = jasmine.createSpyObj<FeedbackService>('FeedbackService', [
      'showSuccess',
      'showWarning',
      'showError'
    ]);

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: {} },
        { provide: ApiClientService, useValue: {} },
        { provide: PositionService, useValue: {} },
        { provide: CompetenceService, useValue: {} },
        { provide: PositionCompetenceService, useValue: {} },
        { provide: FormQuestionService, useValue: questions },
        { provide: FeedbackService, useValue: feedback }
      ]
    });
    component = TestBed.runInInjectionContext(() => new CompetencesComponent());
  });

  it('updates the same active question ID when the API does not create a version', async () => {
    const original = question(41, 1);
    component.formQuestions.set([original]);
    component.startQuestionEdit(original);
    component.editingQuestionText = 'Texto atualizado';
    questions.update.and.resolveTo({
      message: 'Atualizada',
      id: 41,
      question_text: 'Texto atualizado',
      version_number: 2,
      created_new_version: false
    });

    await component.saveQuestionEdit(original);

    expect(questions.update).toHaveBeenCalledOnceWith(41, 'Texto atualizado');
    expect(component.formQuestions()).toEqual([
      { ...original, question_text: 'Texto atualizado', version_number: 2 }
    ]);
    expect(questions.list).not.toHaveBeenCalled();
    expect(feedback.showSuccess).toHaveBeenCalledOnceWith('Questão editada com sucesso.');
  });

  it('reloads active questions after a new version and explains historical evaluations remain unchanged', async () => {
    const original = question(41, 1);
    const activeVersion = question(78, 2);
    component.formQuestions.set([original]);
    component.startQuestionEdit(original);
    component.editingQuestionText = 'Texto da nova versão';
    questions.update.and.resolveTo({
      message: 'Nova versão',
      id: 78,
      question_text: 'Texto da nova versão',
      version_number: 2,
      created_new_version: true
    });
    questions.list.and.resolveTo({
      total: 1,
      page: 1,
      limit: 10,
      total_pages: 1,
      items: [activeVersion]
    });

    await component.saveQuestionEdit(original);

    expect(questions.update).toHaveBeenCalledOnceWith(41, 'Texto da nova versão');
    expect(questions.list).toHaveBeenCalledOnceWith(1, 10);
    expect(component.formQuestions()).toEqual([activeVersion]);
    expect(feedback.showSuccess).toHaveBeenCalledOnceWith(
      'Uma nova versão da questão foi criada. Avaliações e respostas anteriores mantêm o texto original.'
    );
  });

  it('keeps the question unchanged and reports API errors', async () => {
    const original = question(41, 1);
    component.formQuestions.set([original]);
    component.startQuestionEdit(original);
    component.editingQuestionText = 'Texto atualizado';
    questions.update.and.rejectWith(new Error('Questão não encontrada'));

    await component.saveQuestionEdit(original);

    expect(component.formQuestions()).toEqual([original]);
    expect(component.editingQuestionId).toBe(41);
    expect(feedback.showError).toHaveBeenCalledOnceWith(
      'Não foi possível editar a questão. Questão não encontrada'
    );
    expect(feedback.showSuccess).not.toHaveBeenCalled();
  });
});
