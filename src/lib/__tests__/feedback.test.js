import { test } from 'node:test';
import assert from 'node:assert/strict';
import { feedbackMail, hasAnswers } from '../feedback.js';

test('hasAnswers is false for an empty form and true for any answer', () => {
  assert.equal(hasAnswers({}), false);
  assert.equal(hasAnswers({ goal: [], helped: '  ' }), false);
  assert.equal(hasAnswers({ often: 'Daily' }), true);
  assert.equal(hasAnswers({ featOther: 'barcode scan' }), true);
});

test('feedbackMail lists every question, fills gaps with a dash and names "Other"', () => {
  const { subject, body } = feedbackMail({ since: '1–4 weeks', goal: ['Losing fat', 'Maintaining'], feat: ['Trends charts', 'Other'], featOther: 'step counter', helped: 'Down 3 kg' }, 'kaeji v1 · iPhone');
  assert.equal(subject, 'kaeji: feedback');
  assert.match(body, /How long have you used kaeji\?\n1–4 weeks/);
  assert.match(body, /How often do you open it\?\n—/);
  assert.match(body, /Losing fat, Maintaining/);
  assert.match(body, /Trends charts, Other \(step counter\)/);
  assert.match(body, /How has it helped you\?\nDown 3 kg/);
  assert.match(body, /Anything confusing or annoying\?\n—/);
  assert.match(body, /Anything else weighing on you\? \(LOL, get it\?\)\n—/);
  assert.ok(body.endsWith('---\nkaeji v1 · iPhone'));
});

test('"Other" with nothing typed stays as plain Other', () => {
  assert.match(feedbackMail({ feat: ['Other'] }).body, /most\?\nOther\n/);
});
