// Feedback form: the questions and the email they turn into. Pure, no DOM.

export const FB_CHOICE = [
  { id: 'since', q: 'How long have you used kaeji?', opts: ['Less than a week', '1–4 weeks', '1–3 months', '3+ months'] },
  { id: 'often', q: 'How often do you open it?', opts: ['Daily', 'A few times a week', 'Weekly', 'Now and then'] },
  { id: 'goal', q: 'What do you use it for?', multi: true, opts: ['Losing fat', 'Building muscle', 'Maintaining', 'Just curious'] },
  { id: 'feat', q: 'Which features do you use most?', multi: true, other: true,
    opts: ['Body fat from a tape', 'Weigh-ins & weekly average', 'Trends charts', 'Calorie counter', 'Logging food with your AI', 'Weekly calorie balance', 'Saved meals', 'Other'] },
];

export const FB_TEXT = [
  { id: 'helped', q: 'How has it helped you?' },
  { id: 'add', q: 'Any features you’d like to see?' },
  { id: 'annoy', q: 'Anything confusing or annoying?', optional: true },
  { id: 'else', q: 'Anything else weighing on you?', aside: '(LOL, get it?)', optional: true },
];

const val = (v) => (Array.isArray(v) ? v.join(', ') : String(v || '').trim());

// True when at least one question has an answer.
export function hasAnswers(a = {}) {
  return [...FB_CHOICE, ...FB_TEXT].some((x) => val(a[x.id])) || !!val(a.featOther);
}

// a: { since, often, goal: [], feat: [], featOther, helped, add, annoy }; meta: a footer line such as "kaeji v1.2 · iPhone".
export function feedbackMail(a = {}, meta = '') {
  const feat = (a.feat || []).map((f) => (f === 'Other' && val(a.featOther) ? `Other (${val(a.featOther)})` : f));
  const pick = (id) => val(id === 'feat' ? feat : a[id]) || '—';
  const lines = FB_CHOICE.map((x) => `${x.q}\n${pick(x.id)}`);
  const texts = FB_TEXT.map((x) => `${x.q}${x.aside ? ` ${x.aside}` : ''}\n${val(a[x.id]) || '—'}`);
  const body = [...lines, ...texts].join('\n\n') + (meta ? `\n\n---\n${meta}` : '');
  return { subject: 'kaeji: feedback', body };
}
