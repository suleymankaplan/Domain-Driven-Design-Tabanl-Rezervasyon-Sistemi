export type AssistantScene =
  | 'count'
  | 'offerSingle'
  | 'offerMultiple'
  | 'cheaper'
  | 'compare'
  | 'empty'
  | 'first';

export interface IAssistantReplyService {
  generateReply(scene: AssistantScene): Promise<string>;
}
