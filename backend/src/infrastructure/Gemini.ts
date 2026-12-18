const scenes = {
  count: 'Kaç kişi konaklayacağını sor',
  offer: 'Yalnızca oda kartını inceleyip isterse Forma aktar düğmesini kullanabileceğini söyle. Oda sayısından veya özelliklerinden bahsetme.',
  cheaper: 'Ekonomik bir öneri bulunduğunu söyle ve bütçesini değiştirmek isteyip istemediğini sor',
  compare: 'Kartlardaki olanakları ve toplam fiyatı karşılaştırmasını öner',
  empty: 'Eşleşme yok, tarih veya bütçe değişikliği öner',
  first: 'İlk öneriyi tekrar göster ve forma aktarmayı öner'
};

// Only fixed, developer-authored instructions leave this process.
export async function generateReply(scene: keyof typeof scenes) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('NOT_CONFIGURED');
  const response = await fetch(
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent',
    {
      method:'POST', redirect:'error', signal:AbortSignal.timeout(12000),
      headers: { 'Content-Type':'application/json', 'x-goog-api-key':key },
      body: JSON.stringify({
        contents:[{role:'user',parts:[{text:'Türkçe otel asistanısın. En fazla iki kısa doğal cümle yaz. Sayı, fiyat, özel ad, ödeme, rezervasyon onayı, bağlantı veya başlık kullanma. Görev: ' + scenes[scene]}]}],
        generationConfig:{temperature:0.4, maxOutputTokens:512}
      })
    });
  if (!response.ok) throw new Error('GEMINI_' + response.status);
  const body = await response.json();
  const reply = body.candidates?.[0]?.content?.parts?.find((p:{thought?:boolean}) => !p.thought)?.text;
  if (typeof reply !== 'string' || !reply.trim() || reply.length > 400 || /[0-9₺@]|https?:/i.test(reply)) {
    throw new Error('INVALID_REPLY');
  }
  return reply.trim();
}
