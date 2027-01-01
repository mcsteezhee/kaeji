// Where the food list, the formulas and the body figure come from. The list itself is data/sources.js.
import { I } from '../../components/icons.js';
import { SOURCES } from '../../data/sources.js';
import { openSheet, sheetHead } from '../../app/sheets.js';

const link = ([name, url]) => `<a class="link" href="${url}" target="_blank" rel="noopener">${name}${I.out}</a>`;

export function openSources() {
  openSheet(`${sheetHead('Sources and credits', 'What kaeji uses from others')}
    <div class="learn">${SOURCES.map(([group, list]) => `<section class="ln-sec src"><h3>${group}</h3>
      ${list.map(([name, use, from, links]) => `<div class="src-i"><h4>${name}</h4><p class="src-u">${use}</p><p>${from}</p>${links.length ? `<div class="src-l">${links.map(link).join('')}</div>` : ''}</div>`).join('')}</section>`).join('')}</div>`, 'full', 'Sources and credits');
}
// At the very bottom of Settings. It names HPB, whose licence asks for a notice that is easy to see.
export const sourcesLink = () => `<button class="src-go" data-act="sources"><b>Sources and credits${I.chev}</b><span>Food data from HPB’s SG FoodID and others, formulas and more</span></button>`;
