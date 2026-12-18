import type { Express } from 'express';
import type { AppContainer } from '../container';
import { DateRange } from '../domain';
import { generateReply } from '../infrastructure/Gemini';
import { asyncHandler } from './middleware/asyncHandler';

interface State {
  token:string;
  dates:string;
  guests:number;
  budget:number;
  total:boolean;
  preference:string;
  first:string;
  lastPrice:number;
}

export function installAssistant(app: Express, container: AppContainer) {
  const history = new Map<string,State>();
  const attempts = new Map<string,number[]>();
  app.post('/api/assistant', asyncHandler(async (req,res) => {
    const {user,token} = res.locals;
    const {message,checkIn,checkOut,reset} = req.body ?? {};
    if (typeof message !== 'string' || !message.trim() || message.length > 320 ||
        typeof checkIn !== 'string' || typeof checkOut !== 'string') {
      res.status(400).json({error:{code:'INVALID_QUERY',message:'Tarihleri ve mesajı kontrol edin.'}});
      return;
    }
    const range = DateRange.create(checkIn,checkOut);
    if (range.isCheckInInPast(container.clock.now())) {
      res.status(400).json({error:{code:'PAST',message:'Gelecekte bir tarih seçin.'}});
      return;
    }
    const now = Date.now();
    const times = (attempts.get(user) ?? []).filter(t => now-t < 60000);
    if (times.length >= 6) { res.sendStatus(429); return; }
    attempts.set(user,[...times,now]);
    const saved = history.get(user);
    const dates = checkIn + '/' + checkOut;
    const prev = !reset && saved && saved.token === token && saved.dates === dates ? saved : undefined;
    const q = message.toLocaleLowerCase('tr').replace(/(\d)\.(?=\d{3})/g,'$1');
    const count = q.match(/(\d+|bir|iki|üç|dört|beş|altı)\s*kişi|^(\d+)$/);
    const words = ['','bir','iki','üç','dört','beş','altı'];
    const value = count?.[1] || count?.[2];
    const guests = value ? (words.includes(value) ? words.indexOf(value) : Number(value)) :
      /eşimle|ikimiz/.test(q) ? 2 : prev?.guests ?? 0;
    const limit = q.match(/(\d+)\s*(bin\s*)?(?:tl|₺|lira)/);
    const budget = limit ? Number(limit[1]) * (limit[2] ? 1000 : 1) : prev?.budget ?? Infinity;
    const total = limit ? q.includes('toplam') : prev?.total ?? false;
    const cheaper = /daha (?:ucuz|ekonomik|uygun|hesaplı)/.test(q);
    const first = !!prev?.first && /ilk öner|ilk oda|ilkini/.test(q);
    const rooms = await container.useCases.listRooms.execute(range);
    const explicit = rooms.filter(r => q.replace(/\d+\s*(bin\s*)?(tl|₺|lira)/g, "").split(/\D+/).includes(r.roomNumber));
    const preference = cheaper || first || explicit.length ? '' :
      q.match(/deniz|teras|balkon|jakuzi|bahçe|çalışma|suit|şehir/)?.[0] ?? prev?.preference ?? '';
    const matches = rooms.filter(r => r.available && guests > 0 && r.capacity >= guests &&
      r.pricePerNight * (total ? range.nights() : 1) <= budget &&
      (!first || r.id === prev?.first) && (!explicit.length || explicit.includes(r)) &&
      (!cheaper || r.pricePerNight < (prev?.lastPrice ?? Infinity)) &&
      [r.name,...r.amenities].join(' ').toLocaleLowerCase('tr').includes(preference))
      .sort((a,b) => a.pricePerNight-b.pricePerNight).slice(0,3)
      .map(r => ({...r,totalPrice:r.pricePerNight * range.nights()}));
    const scene = !guests ? 'count' : !matches.length ? 'empty' : first ? 'first' :
      cheaper ? 'cheaper' : explicit.length > 1 ? 'compare' : 'offer';
    try {
      const reply = await generateReply(scene);
      history.set(user,{token,dates,guests,budget,total,preference,first:prev?.first || matches[0]?.id || '',
        lastPrice:matches[0]?.pricePerNight ?? prev?.lastPrice ?? Infinity});
      res.json({guests,checkIn,checkOut,rooms:matches,reply});
    } catch (e) {
      if (e instanceof Error && /^GEMINI_\d+$/.test(e.message)) console.warn(e.message);
      res.sendStatus(503);
    }
  }));
}
