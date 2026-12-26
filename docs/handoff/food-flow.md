# Handoff: new Log food flow

Agreed on 26 Dec 2026, on top of 1.46.0 (#70). Nothing is built yet: this branch only adds this handoff. Follow `CLAUDE.md` throughout.

- Pictures, in this folder: `food-search.png` (steps 3, A1–A6), `food-manual-saved.png` (B1–B5, D1–D2), `food-your-ai.png` (C1–C8)
- Clickable mockup, page "Storyboard" (needs the owner's Claude login): https://claude.ai/artifact/TGXfoeL2DqzazQW2SoyYJS

The mockup is a guide for look and order. Where it differs from this file or from real app content, this file and the app win.

## The idea

Logging food looks like ticking an order sheet, and asking your AI looks like finishing a sentence. White page, black ink; volt only on ticks, highlights and the main button.

- Three tabs instead of four: **Search, Your AI, Saved**. "Manually" goes; you write a food in from Search.
- You can tick several foods and log them together.
- Logging ends on Home with one plain sentence, not a screen to dismiss.

## Keep the stored data as it is

The owner may want to roll this back, so nothing in this update may change how data is saved.

- Logged items, saved meals, food edits and backups keep their exact shape. `src` stays `list`, `manual`, `ai` or `saved`.
- `state.ui.foodMode` only ever holds `list`, `ai` or `saved`. Treat a stored `manual` as `list`.
- What is ticked but not logged lives in `ui` (memory), not in `state`.

## What to build

### 1. The sheet (all three tabs)
- The usual bottom sheet, starting just below the header, with the dimmed page behind it. Tabs as plain words with a line under the open one, and × on the right. No "Log food" title: give the dialog that name with `aria-label`.
- Opens on the tab used last, as now. For someone who has never logged food, that is now Search, not Your AI.
- Search and Saved have the meal as the heading ("Lunch ⌄"), then the day with its arrows, and what is left on that day.
    - Meal: the mockup steps through the meals on each tap. In the app, put an invisible native `<select>` over it, so all four can be seen. Opened from a meal's own + (`ui.mealLocked`), it is plain text with no arrow.
    - Day: keep what `logSub()` does now, calendar included.
    - What is left counts down as foods are ticked. Over the goal: "240 kcal over". No goal: leave it out.
- Bottom: the total, the zigzag line, then the main button, always in view. Nothing ticked: a quiet outline button, "Tick what you ate", disabled.

### 2. Search (A1–A5)
- Before typing: the recent foods (`recentFoods()`). Nothing logged yet: today's hint text. Don't open the keyboard until the field is tapped (today it opens by itself).
- Tap a food: it is ticked at one serving, and its amount opens under the row. Tap it again to close or reopen the amount. Only one is open at a time.
- In the open row: − and + by half servings (`stepServings`), grams or ml, macros, and "Numbers off?", which opens the current "Correct nutrition" form and comes back here. − at half a serving takes the food off.
- **Don't lose what the amount screen can do today:** servings, grams and calories can all be typed, and each updates the others (`syncFoodPick`). So in the open row, the serving count and the row's calorie number are fields too. The mockup only shows grams.
- Ticking a food clears the search. Ticked foods stay on the sheet, above the recent ones or in their place among them.
- Long names end in "…"; the open row shows the whole name.

### 3. Write it in (B1–B5)
- "Not here? Write it in" is always the last row. With no match: "Not on the list. Write it in".
- The name carries over from the search. Only name and calories are needed; use `readFoodForm()`'s checks and messages.
- "Add to lunch" puts it on the sheet, ticked. It is logged with the rest.

### 4. Saved (D1–D2)
- One tick adds the whole meal, and its foods count in the same total as the ones from Search. The pencil edits, as now. Keep "New saved meal" and today's text for an empty list.

### 5. Your AI (C1–C8)
- C1: "Lunch today was …". The meal and day are underlined and change as in part 1. The text field carries on the sentence; keep its text in `state.ui.aiWeights`.
- **The prompt must change.** `buildPrompt()` says "I weighed this myself (treat these weights as exact…)" about everything typed. People will now type "chicken rice and kopi", with no weights. Send it as what they ate, with the meal and day, and say that only stated weights are exact. Leave `PROMPT` and the `KAEJI` line alone: people have saved them in their AI, and `parseReply()` reads them. Add a test.
- "Copy and open ChatGPT" stays a real link (`aiGo`), so iOS hands it to the app. "Other" has no link: it copies and goes to C5.
- "See the instructions" opens the full text, with a Copy button (`aiCopy`) and today's tip about saving them in a Project or Gem.
- C5, when `aiPendingAt` is set: "Paste the reply" reads the clipboard inside the tap. If the phone refuses or can't, put the cursor in the field so they can paste by hand. A reply that can't be read shows `parseReply()`'s message. The reply is kept if iOS closes Kaeji meanwhile, as now.
- C6: the reply as a sentence, each food with its calories. C7: tap one to change its name or numbers, see the AI's note, or take it off ("Not mine"). Show food names as the AI wrote them: the mockup makes them lower case, which would spoil "Milo".
- "I had something else too" moves these foods to the Search sheet, ticked, still logged as `src: 'ai'`.

### 6. After logging (A6, B5, C8)
The sheet closes and Home shows, with its number already updated. A message in the usual toast, with Undo:

> **Lunch was 721.** 959 left today. Undo

| When | It says |
|---|---|
| First food in that meal | Lunch was 721. |
| The meal already had food | Lunch is now 799. (the whole meal) |
| Snacks | Snacks were 150. / Snacks are now 230. |
| Another day | 1,360 left yesterday. / 1,360 left on Thu, 24 Dec. |
| Over the goal | 240 over today. |
| No goal | 1,141 eaten today. |

- Numbers through `kc()` and `kcLeft()`, so kJ works. Build the sentence in a small pure function in `model.js`, with tests.
- It uses `commit(msg, undo)`: gone by itself after 6 seconds. Undo takes back everything just logged, and only that.
- First sentence white and bold, the rest softer, Undo volt. In dark mode the toast is volt: keep ink text there. `toast()` sets plain text today; build the two parts as elements, never as HTML from a string. It may take two lines at 320 wide.
- **Where you land:** today every route jumps to the Food page. Now it is Home, unless you started on the Food page: then you stay there, on the same day.
- **The message never depends on the blob.** Some people turn the blob off. They get the same message, with the same Undo and the same 6 seconds, just without the chewing. `petReact()` already does nothing when the blob is off, so keep the message out of it.
- The blob needs nothing new. `petReact('food', …)` already makes it chew, wherever it stands; the picture shows it on the Food card. Call it once per log, not once per food.
- Repeating, copying and editing a meal keep their own messages.

## Sizes (at 390 wide)

The first mockup was too big, so stay close to these: meal heading 34, Your AI sentence 26 (23 once it has numbers), list text 13–14, calories 17, total 28, tick box 24, main button 48 high with 16 text, rows about 45 high. Anything tapped is at least 44 high, and every input is at least 16, or iOS zooms in. The three brand fonts are already in the app: Archivo condensed for the heading and numbers, Martian Mono for the list, Inter for the sentence and buttons.

## Easy to miss

1. **`openFoodList()` also adds foods to a saved meal** (`ui.toMeal`), and the amount screen (`foodPick`) also edits a logged food. Both keep working one food at a time, as today, with no ticks or total. Editing a logged food by hand (`openFoodItem` with an id) stays too.
2. **Closing with foods ticked:** keep them for the next time the sheet opens, until they are logged or the app restarts. Switching tabs keeps them too.
3. **Changing the day** must not redraw what is being typed or pasted (`setLogDay()`).
4. **The keyboard:** on a small iPhone, the search field and at least two results stay visible above it.
5. Remove code and styles that end up unused, but only those.
6. Dark mode and tablets weren't designed. Use the colour variables; volt stays the brightest thing.

## Not in this update
- No redesign of the Food page, the saved meal editor or "Correct nutrition".
- No camera in Kaeji and no new network calls: photos go to the user's own AI, by hand.

## Tests

Update the ones that use the old sheet, without weakening them: AI reply, logging to yesterday, AI steps on the narrowest phone, searching, kilojoules. Add to `e2e/screens.mjs`:
- Two foods from Search logged together; the message, the Home number, and Undo.
- A food written in after a search with no match.
- A saved meal and a searched food logged together.
- With the blob off (`ui.pet.off`), logging still shows the message, and its Undo works.
- From Home you land on Home; from the Food page you stay there.
- Stored `foodMode: 'manual'` opens Search.
- Search, amount open and C7 fit 320 × 568.

## Check
1. `npm run check` and `npm run screens`.
2. iPhone simulator, a small phone and one with a home indicator, light and dark: every step in the pictures with the real keyboard, leaving for the AI app and coming back, and the message above the bottom buttons.
3. Android emulator: the same, plus its Back button and pasting.
4. kJ, no calorie goal, over the goal, a past day, the blob off (same message, no chewing), and a new user with nothing logged.

## Release and rollback

- Bump to 1.47.0 (or the next free number) in `src/app/state.js`, `sw.js`, `package.json` and its lock file. Add new files to `ASSETS` in `sw.js`.
- Show the owner the result in the simulator first. Open a pull request or merge only when they ask.
- **One pull request, with only this change in it,** so it can be undone alone. The layout (#70) stays either way.
- **Remember its number.** The owner wants to be able to roll back if users complain. Once the pull request is open:
    1. Tell the owner the number and link, and again after merging.
    2. Add this to `TODO.md` in the same pull request, with the real number:

       ```
       ## If users dislike the new Log food flow

       - It came in with #NUMBER (1.47.0). The version before is 1.46.0.
       - To undo: on a new branch, `git revert` that pull request's merge commit (`git log --oneline --grep "(#NUMBER)"`). Then set the version to the next new number, never back to 1.46.0, or phones may keep the old files. Logged food is not affected.
       - Remove this note once the flow has settled.
       ```
- Delete `docs/handoff/` before merging.
