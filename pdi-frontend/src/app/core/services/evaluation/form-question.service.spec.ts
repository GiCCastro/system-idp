import { TestBed } from '@angular/core/testing';
import { ApiClientService } from '../api-client.service';
import { FormQuestionService } from './form-question.service';

describe('FormQuestionService', () => {
  it('PATCHes the edited text using the original question ID', async () => {
    const api = jasmine.createSpyObj<ApiClientService>('ApiClientService', ['patch']);
    TestBed.configureTestingModule({
      providers: [
        FormQuestionService,
        { provide: ApiClientService, useValue: api }
      ]
    });
    const service = TestBed.inject(FormQuestionService);

    await service.update(41, 'Texto atualizado');

    expect(api.patch).toHaveBeenCalledOnceWith(
      '/form_question/update/41',
      { question_text: 'Texto atualizado' },
      { notifySuccess: false, silentError: true }
    );
  });
});
