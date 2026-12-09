import { TestBed } from '@angular/core/testing';
import { ApiClientService } from '../api-client.service';
import { DevelopmentService } from './development.service';
import { DevelopmentPlanService } from './development-plan.service';

describe('DevelopmentPlanService', () => {
  it('PATCHes the action by plan ID and never sends whitespace-only text', async () => {
    const api = jasmine.createSpyObj<ApiClientService>('ApiClientService', ['patch']);
    TestBed.configureTestingModule({
      providers: [
        DevelopmentPlanService,
        { provide: ApiClientService, useValue: api },
        { provide: DevelopmentService, useValue: {} }
      ]
    });
    const service = TestBed.inject(DevelopmentPlanService);

    await service.updateAction(62, '  Ação revisada  ');

    expect(api.patch).toHaveBeenCalledOnceWith(
      '/development_plan/update/62',
      { action: 'Ação revisada' },
      { notifySuccess: false, silentError: true }
    );

    let rejected = false;
    try {
      await service.updateAction(62, '   ');
    } catch {
      rejected = true;
    }

    expect(rejected).toBeTrue();
    expect(api.patch).toHaveBeenCalledTimes(1);
  });
});
