import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { UserDetailResponse } from '../../core/models/auth/user.model';
import {
  DevelopmentPlanDetailResponse,
  ParsedAction702010,
  PlanStatus
} from '../../core/models/development/development-plan.model';
import { DevelopmentDetailResponse } from '../../core/models/development/development.model';
import { EvaluationDetailResponse } from '../../core/models/evaluation/evaluation.model';
import { ApiClientService } from '../../core/services/api-client.service';
import { AuthService } from '../../core/services/auth/auth.service';
import { DevelopmentPlanService } from '../../core/services/development/development-plan.service';
import { DevelopmentService } from '../../core/services/development/development.service';
import { EvaluationService } from '../../core/services/evaluation/evaluation.service';
import { FeedbackService } from '../../core/services/feedback.service';
import { UserService } from '../../core/services/user/user.service';

@Component({
  selector: 'app-development',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './development.component.html',
  styleUrl: './development.component.scss'
})
export class DevelopmentComponent implements OnInit {
  readonly authService = inject(AuthService);
  readonly apiClient = inject(ApiClientService);
  private readonly userService = inject(UserService);
  private readonly evaluationService = inject(EvaluationService);
  private readonly developmentService = inject(DevelopmentService);
  private readonly developmentPlanService = inject(DevelopmentPlanService);
  private readonly feedback = inject(FeedbackService);
  private readonly route = inject(ActivatedRoute);

  readonly users = signal<UserDetailResponse[]>([]);
  readonly evaluations = signal<EvaluationDetailResponse[]>([]);

  targetUserId = 0;
  selectedEvaluationIdForAi = 0;
  readonly generatingAiPdi = signal(false);

  readonly developments = signal<DevelopmentDetailResponse[]>([]);
  readonly selectedDevelopment = signal<DevelopmentDetailResponse | null>(null);
  readonly plans = signal<DevelopmentPlanDetailResponse[]>([]);
  readonly editingPlan = signal<DevelopmentPlanDetailResponse | null>(null);
  readonly savingPlanEdit = signal(false);
  editingAction = '';

  readonly showAiGeneratorModal = signal(false);

  readonly filteredEvaluationsForTargetUser = computed(() => {
    const uid = Number(this.targetUserId);
    const all = this.evaluations();
    if (!uid) return all;
    return all.filter((ev) => ev.user.id === uid);
  });

  async ngOnInit(): Promise<void> {
    if (this.authService.isHr()) {
      const [uRes, evalRes] = await Promise.all([
        this.userService.list(1, 100),
        this.evaluationService.listAll(1, 100)
      ]);
      this.users.set(uRes.items);
      this.evaluations.set(evalRes.items);

      if (evalRes.items.length > 0 && !this.selectedEvaluationIdForAi) {
        this.selectedEvaluationIdForAi = evalRes.items[0].id;
      }

    }

    this.route.queryParams.subscribe((params) => {
      const qUserId = params['userId'] ? Number(params['userId']) : null;
      const qDevId = params['developmentId'] ? Number(params['developmentId']) : null;

      if (this.authService.isHr()) {
        if (qUserId) {
          this.targetUserId = qUserId;
          void this.onCollaboratorChange(qUserId, qDevId);
        }
      } else {
        const userIdToLookup = qUserId ?? this.authService.currentUser()?.id ?? 0;
        this.targetUserId = userIdToLookup;
        void this.loadUserDevelopments(qDevId);
      }
    });
  }

  async onCollaboratorChange(userId: number, autoSelectDevId: number | null = null): Promise<void> {
    this.targetUserId = Number(userId);
    const matchingEvals = this.filteredEvaluationsForTargetUser();
    if (matchingEvals.length > 0) {
      this.selectedEvaluationIdForAi = matchingEvals[0].id;
    } else {
      this.selectedEvaluationIdForAi = 0;
    }
    await this.loadUserDevelopments(autoSelectDevId);
  }

  async generatePdiWithAi(): Promise<void> {
    if (!this.selectedEvaluationIdForAi) {
      this.feedback.showWarning(
        'Selecione uma avaliação válida do ciclo concluído (SELF + MANAGER respondidas) para gerar o PDI.'
      );
      return;
    }

    const chosenEval = this.evaluations().find(
      (e) => e.id === Number(this.selectedEvaluationIdForAi)
    );

    this.generatingAiPdi.set(true);
    try {
      const res = await this.developmentService.generateFromEvaluation(
        Number(this.selectedEvaluationIdForAi)
      );
      this.showAiGeneratorModal.set(false);
      if (chosenEval?.user?.id) {
        this.targetUserId = chosenEval.user.id;
      }
      if (this.targetUserId) {
        await this.loadUserDevelopments(res.development_id ?? null);
      }
    } finally {
      this.generatingAiPdi.set(false);
    }
  }

  async loadUserDevelopments(autoSelectDevId: number | null = null): Promise<void> {
    if (!this.targetUserId) return;

    this.selectedDevelopment.set(null);
    this.plans.set([]);
    try {
      const devs = await this.developmentService.listByUser(Number(this.targetUserId));
      this.developments.set(devs);
      if (autoSelectDevId && devs.length > 0) {
        const target = devs.find((d) => d.id === autoSelectDevId);
        if (target) {
          await this.selectDevelopment(target);
        }
      }
    } catch {
      this.developments.set([]);
      this.selectedDevelopment.set(null);
      this.plans.set([]);
      this.feedback.showError('Não foi possível carregar os desenvolvimentos. Tente novamente.');
    }
  }

  async selectDevelopment(dev: DevelopmentDetailResponse): Promise<void> {
    this.cancelPlanEdit();
    this.selectedDevelopment.set(dev);
    try {
      const items = await this.developmentPlanService.listByDevelopment(dev.id);
      this.plans.set(items);
    } catch {
      this.plans.set([]);
      this.feedback.showError('Não foi possível carregar as ações do desenvolvimento. Tente novamente.');
    }
  }

  async togglePlanStatus(plan: DevelopmentPlanDetailResponse): Promise<void> {
    const nextStatus: PlanStatus = plan.status === 'COMPLETE' ? 'PENDING' : 'COMPLETE';
    const res = await this.developmentPlanService.updateStatus(plan.id, nextStatus);

    this.plans.update((list) =>
      list.map((p) => (p.id === plan.id ? { ...p, status: nextStatus } : p))
    );

    const dev = this.selectedDevelopment();
    if (dev && res.development_status) {
      const updatedDev: DevelopmentDetailResponse = {
        ...dev,
        status: res.development_status
      };
      this.selectedDevelopment.set(updatedDev);
      this.developments.update((list) =>
        list.map((d) => (d.id === updatedDev.id ? updatedDev : d))
      );
    }
  }

  startPlanEdit(plan: DevelopmentPlanDetailResponse): void {
    if (!this.authService.isHr() || plan.status === 'COMPLETE' || this.savingPlanEdit()) return;
    this.editingPlan.set(plan);
    this.editingAction = plan.action;
  }

  cancelPlanEdit(): void {
    if (this.savingPlanEdit()) return;
    this.editingPlan.set(null);
    this.editingAction = '';
  }

  hasPlanActionChanged(plan: DevelopmentPlanDetailResponse): boolean {
    return (
      this.editingPlan()?.id === plan.id &&
      this.editingAction.trim().length > 0 &&
      this.editingAction.trim() !== plan.action.trim()
    );
  }

  async savePlanEdit(): Promise<void> {
    const plan = this.editingPlan();
    if (!plan || !this.authService.isHr()) return;
    if (plan.status === 'COMPLETE') {
      this.feedback.showWarning('Não é possível editar uma ação concluída.');
      this.cancelPlanEdit();
      return;
    }

    const action = this.editingAction.trim();
    if (!action) {
      this.feedback.showWarning('A ação é obrigatória e não pode conter apenas espaços.');
      return;
    }
    if (action === plan.action.trim()) return;

    this.savingPlanEdit.set(true);
    try {
      const response = await this.developmentPlanService.updateAction(plan.id, action);
      this.plans.update((items) =>
        items.map((item) =>
          item.id === plan.id ? { ...item, action: response.action } : item
        )
      );
      this.editingPlan.set(null);
      this.editingAction = '';
      this.feedback.showSuccess(response.message || 'Ação atualizada com sucesso.');
    } catch (error: unknown) {
      const status =
        typeof error === 'object' &&
        error !== null &&
        'status' in error &&
        typeof error.status === 'number'
          ? error.status
          : 0;
      const detail =
        typeof error === 'object' && error !== null && 'message' in error &&
        typeof error.message === 'string'
          ? error.message
          : typeof error === 'object' && error !== null && 'detail' in error &&
            typeof error.detail === 'string'
            ? error.detail
            : '';
      const friendlyMessages: Record<number, string> = {
        400: 'A ação é inválida ou o plano já foi concluído.',
        403: 'Você não tem autorização para editar este plano.',
        404: 'O plano de desenvolvimento não foi encontrado.',
        500: 'O servidor encontrou uma falha ao atualizar o plano.'
      };
      const message = friendlyMessages[status] ?? 'Não foi possível atualizar a ação.';
      this.feedback.showError(detail ? `${message} ${detail}` : message);
    } finally {
      this.savingPlanEdit.set(false);
    }
  }

  formatDate(date: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(date);
    if (!match) return date;
    return `${match[3]}-${match[2]}-${match[1]}`;
  }

  parseAction(actionText: string): ParsedAction702010 {
    return this.developmentPlanService.parseAction702010(actionText);
  }

  formatDevStatus(status: string): string {
    if (status === 'COMPLETE') return 'Concluído';
    if (status === 'IN_PROGRESS') return 'Em Andamento';
    return 'Pendente (PENDING)';
  }
}
