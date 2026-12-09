import { CompetenceResponse } from '../competence/competence.model';

export interface FormQuestionCreate {
  question_text: string;
  competence_id: number;
}

export interface FormQuestionResponse extends FormQuestionCreate {
  id: number;
  version_number?: number;
}

export interface FormQuestionUpdateResponse {
  message: string;
  id: number;
  question_text: string;
  version_number: number;
  created_new_version: boolean;
}

export interface FormQuestionDetailResponse {
  id: number;
  question_text: string;
  competence: CompetenceResponse;
  version_number?: number;
}

export interface FormQuestionCreateResponse {
  message: string;
  form_question: FormQuestionResponse;
}
