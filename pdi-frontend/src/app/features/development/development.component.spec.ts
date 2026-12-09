import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { UserSimpleResponse } from '../../core/models/auth/user.model';
import { CompetenceResponse } from '../../core/models/competence/competence.model';
import { PositionResponse } from '../../core/models/competence/position.model';
import { DevelopmentDetailResponse } from '../../core/models/development/development.model';
import { DevelopmentPlanDetailResponse } from '../../core/models/development/development-plan.model';
import { ApiClientService } from '../../core/services/api-client.service';
import { AuthService } from '../../core/services/auth/auth.service';
import { DevelopmentPlanService } from '../../core/services/development/development-plan.service';
import { DevelopmentService } from '../../core/services/development/development.service';
import { EvaluationService } from '../../core/services/evaluation/evaluation.service';
import { FeedbackService } from '../../core/services/feedback.service';
import { UserService } from '../../core/services/user/user.service';
import { DevelopmentComponent } from './development.component';

describe('DevelopmentComponent action editing', () => {
  let component: DevelopmentComponent;
  let planService: jasmine.SpyObj<DevelopmentPlanService>;
  let developmentService: jasmine.SpyObj<DevelopmentService>;
  let authService: jasmine.SpyObj<AuthService>;
  let feedback: jasmine.SpyObj<FeedbackService>;

  const user: UserSimpleResponse = {
    id: 8,
    name: 'Pessoa colaboradora',
    email: 'pessoa@example.com',
    np: '800'
  };
  const position: PositionResponse = { id: 5, name: 'Analista', description: 'Cargo' };
  const competence: CompetenceResponse = {
    id: 3,
    name: 'Comunicação',
    description: 'Comunicação clara'
  };
  const plan: DevelopmentPlanDetailResponse = {
    id: 62,
    development: {
      id: 23,
      user_id: user.id,
      position_id: position.id,
      title: 'PDI 2026',
      status: 'PENDING',
      created_at: '2026-01-01T00:00:00Z'
    },
    competence,
    gap: 2,
    action: '[Prática 70%]: Ação original',
    status: 'PENDING',
    created_at: '2026-01-01T00:00:00Z'
  };
  const development: DevelopmentDetailResponse = {
    id: 23,
    user,
    position,
    title: 'PDI 2026',
    status: 'PENDING',
    created_at: '2026-01-01T00:00:00Z'
  };

  beforeEach(() => {
    authService = jasmine.createSpyObj<AuthService>('AuthService', ['isHr']);
    authService.isHr.and.returnValue(true);
    developmentService = jasmine.createSpyObj<DevelopmentService>('DevelopmentService', [
      'getCachedSnapshot',
      'listByUser'
    ]);
    planService = jasmine.createSpyObj<DevelopmentPlanService>('DevelopmentPlanService', [
      'listByDevelopment',
      'updateStatus',
      'updateAction'
    ]);
    feedback = jasmine.createSpyObj<FeedbackService>('FeedbackService', [
      'showSuccess',
      'showWarning',
      'showError'
    ]);

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authService },
        { provide: ApiClientService, useValue: {} },
        { provide: UserService, useValue: {} },
        { provide: EvaluationService, useValue: {} },
        { provide: DevelopmentService, useValue: developmentService },
        { provide: DevelopmentPlanService, useValue: planService },
        { provide: FeedbackService, useValue: feedback },
        { provide: ActivatedRoute, useValue: { queryParams: of({}) } }
      ]
    });
    component = TestBed.runInInjectionContext(() => new DevelopmentComponent());
    component.plans.set([plan]);
  });

  it('opens the editor with the current action and cancels without sending a request', () => {
    component.startPlanEdit(plan);

    expect(component.editingPlan()).toBe(plan);
    expect(component.editingAction).toBe(plan.action);
    expect(component.hasPlanActionChanged(plan)).toBeFalse();

    component.editingAction = 'Texto temporário';
    component.cancelPlanEdit();

    expect(component.editingPlan()).toBeNull();
    expect(component.editingAction).toBe('');
    expect(planService.updateAction).not.toHaveBeenCalled();
  });

  it('saves a changed action and updates the plan locally', async () => {
    component.startPlanEdit(plan);
    component.editingAction = '  Ação revisada  ';
    planService.updateAction.and.resolveTo({
      message: 'Ação atualizada com sucesso!',
      action: 'Ação revisada'
    });

    await component.savePlanEdit();

    expect(planService.updateAction).toHaveBeenCalledOnceWith(plan.id, 'Ação revisada');
    expect(component.plans()[0]).toEqual({ ...plan, action: 'Ação revisada' });
    expect(component.editingPlan()).toBeNull();
    expect(feedback.showSuccess).toHaveBeenCalledOnceWith('Ação atualizada com sucesso!');
  });

  it('loads current developments for non-HR users instead of relying on the cached snapshot', async () => {
    authService.isHr.and.returnValue(false);
    developmentService.listByUser.and.resolveTo([development]);
    component.targetUserId = user.id;

    await component.loadUserDevelopments();

    expect(developmentService.listByUser).toHaveBeenCalledOnceWith(user.id);
    expect(developmentService.getCachedSnapshot).not.toHaveBeenCalled();
    expect(component.developments()).toEqual([development]);
  });

  it('loads current development plans for non-HR users instead of using cached plans', async () => {
    authService.isHr.and.returnValue(false);
    planService.listByDevelopment.and.resolveTo([plan]);

    await component.selectDevelopment(development);

    expect(planService.listByDevelopment).toHaveBeenCalledOnceWith(development.id);
    expect(developmentService.getCachedSnapshot).not.toHaveBeenCalled();
    expect(component.plans()).toEqual([plan]);
  });

  it('rejects whitespace-only text and does not allow editing a completed plan', async () => {
    component.startPlanEdit(plan);
    component.editingAction = '   ';
    await component.savePlanEdit();
    expect(planService.updateAction).not.toHaveBeenCalled();

    const completedPlan = { ...plan, status: 'COMPLETE' as const };
    component.cancelPlanEdit();
    component.startPlanEdit(completedPlan);
    expect(component.editingPlan()).toBeNull();

    component.editingPlan.set(completedPlan);
    component.editingAction = 'Tentativa de alteração';
    await component.savePlanEdit();
    expect(planService.updateAction).not.toHaveBeenCalled();
    expect(feedback.showWarning).toHaveBeenCalledWith(
      'Não é possível editar uma ação concluída.'
    );
  });

  it('keeps save and cancel disabled while the request is pending', async () => {
    component.startPlanEdit(plan);
    component.editingAction = 'Ação revisada';
    let resolveRequest: (() => void) | undefined;
    planService.updateAction.and.returnValue(
      new Promise((resolve) => {
        resolveRequest = () => resolve({ message: 'Atualizada', action: 'Ação revisada' });
      })
    );

    const saveRequest = component.savePlanEdit();
    expect(component.savingPlanEdit()).toBeTrue();
    component.cancelPlanEdit();
    expect(component.editingPlan()).toBe(plan);
    component.startPlanEdit({ ...plan, id: plan.id + 1 });
    expect(component.editingPlan()).toBe(plan);

    resolveRequest?.();
    await saveRequest;

    expect(component.savingPlanEdit()).toBeFalse();
    expect(component.editingPlan()).toBeNull();
  });

  it('shows friendly status errors and includes the API detail', async () => {
    const cases = [
      [400, 'A ação é inválida ou o plano já foi concluído.'],
      [403, 'Você não tem autorização para editar este plano.'],
      [404, 'O plano de desenvolvimento não foi encontrado.'],
      [500, 'O servidor encontrou uma falha ao atualizar o plano.']
    ] as const;

    for (const [status, message] of cases) {
      component.startPlanEdit(plan);
      component.editingAction = 'Ação revisada';
      planService.updateAction.and.rejectWith({ status, message: 'Detalhe da API' });

      await component.savePlanEdit();

      expect(feedback.showError).toHaveBeenCalledWith(`${message} Detalhe da API`);
      expect(component.plans()[0]).toEqual(plan);
      feedback.showError.calls.reset();
    }
  });
});
