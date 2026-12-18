import { AssistantScene, IAssistantReplyService } from '../../domain';

const SCENES: Record<AssistantScene, string> = {
  count: 'Kaç kişi konaklayacağını sor.',
  offerSingle:
    'Yalnızca önerilen oda kartını inceleyip isterse Forma aktar düğmesini kullanabileceğini söyle. Oda sayısından veya özelliklerinden bahsetme.',
  offerMultiple:
    'Yalnızca önerilen oda kartlarını inceleyip uygun bulduğu oda için Forma aktar düğmesini kullanabileceğini söyle. Oda sayısından veya özelliklerinden bahsetme.',
  cheaper:
    'Daha ekonomik bir öneri bulunduğunu söyle ve bütçesini değiştirmek isteyip istemediğini sor.',
  compare: 'Kartlardaki olanakları ve toplam fiyatı karşılaştırmasını öner.',
  empty:
    'Eşleşme bulunmadığını söyle; tarih, bütçe veya özellik tercihini değiştirmesini öner.',
  first:
    'İlk öneriyi tekrar gösterdiğini söyle ve isterse Forma aktar düğmesini kullanmasını öner.'
};

export interface GeminiAssistantReplyServiceOptions {
  silent?: boolean;
}

/**
 * Only fixed, developer-authored instructions leave this process.
 * User messages, dates, room inventory, and session context stay on the server.
 */
export class GeminiAssistantReplyService implements IAssistantReplyService {
  private readonly silent: boolean;

  constructor(options: GeminiAssistantReplyServiceOptions = {}) {
    this.silent = options.silent ?? false;
  }

  public async generateReply(scene: AssistantScene): Promise<string> {
    const key = process.env.GEMINI_API_KEY;
    if (!key) {
      throw new Error('NOT_CONFIGURED');
    }

    const response = await fetch(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent',
      {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(12000),
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key
        },
        body: JSON.stringify({
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text:
                    'Türkçe otel asistanısın. En fazla iki kısa doğal cümle yaz. Sayı, fiyat, özel ad, ödeme, rezervasyon onayı, bağlantı, madde işareti veya başlık kullanma. Görev: ' +
                    SCENES[scene]
                }
              ]
            }
          ],
          generationConfig: { temperature: 0.4, maxOutputTokens: 512 }
        })
      }
    );

    if (!response.ok) {
      this.warn(`GEMINI_${response.status}`);
      throw new Error(`GEMINI_${response.status}`);
    }

    const body = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ thought?: boolean; text?: string }>;
        };
      }>;
    };

    const rawReply = body.candidates?.[0]?.content?.parts?.find(
      (part) => !part.thought
    )?.text;

    if (typeof rawReply !== 'string') {
      this.warn('GEMINI_INVALID_REPLY');
      throw new Error('INVALID_REPLY');
    }

    const cleaned = rawReply.replace(/[*_`#]/g, '').replace(/\s+/g, ' ').trim();
    if (
      !cleaned ||
      cleaned.length > 400 ||
      /[0-9₺@]|https?:/i.test(cleaned)
    ) {
      this.warn('GEMINI_INVALID_REPLY');
      throw new Error('INVALID_REPLY');
    }

    return cleaned;
  }

  private warn(code: string): void {
    if (!this.silent) {
      console.warn(code);
    }
  }
}
