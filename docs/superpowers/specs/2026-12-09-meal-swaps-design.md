# Meal swaps: track switched meals and days

## Why

The nutritionist's plan gives each date fixed meals, but in practice meals and whole days get
switched: "I'll have Day 45's dinner tonight", or "today I'm following Day 45". Today an eaten
tick can only go on a meal's own day, so switches are invisible and it gets hard to know what was
actually eaten and which planned meals are still waiting.

## Goals

- Swap one meal: on a day, replace one of its meals with a meal from another day.
- Follow another day: replace all of a day's meals not yet eaten with another day's meals.
- See on every plan where each meal went ("Eaten Thu 11 Dec", "Swapped out", "Not eaten yet").
- A "Not eaten yet" list of meals that were skipped or swapped out, each one tap to eat today.
- Statistics count what was actually eaten, on the day it was eaten, plus how often the plan was
  followed as is.

## Non-goals

- No editing of plans themselves: the nutritionist's plan is never rewritten.
- No Telegram commands for swaps (possible later).
- No eating the same meal twice: a meal already eaten can't be picked again (see Decisions).

## Anti-goals

- A swap must never silently tick a meal eaten. Ticking stays a separate, deliberate tap.
- Re-sending a plan through the bot must not lose swaps, just as it doesn't lose ticks today.

## Approaches considered

1. **Log what was eaten, keep the plan (picked).** Each meal records the date and meal slot it's
   served in, if not its own. The plan stays as sent; views are worked out from it.
2. **Move the plan.** A swap rewrites which date a plan or meal belongs to. Simple to show, but the
   original order is lost and single-meal swaps get messy.
3. **Telegram commands.** Swap by message. Works with either model; left for later.

The user chose approach 1 and the four views from the mockups (Today, badges on the plan,
Not eaten yet, Statistics), with the picker showing each option's eaten status.

## Data model

Two new columns on `nutrition_meals`:

| Column           | Meaning                                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `served_on date` | The date this meal is eaten in, when that's not its own plan date. Null = its own day.                                                     |
| `served_as text` | The slot (meal type) it fills on `served_on`, e.g. a lunch eaten as dinner. Same check list as `meal_type`. Set together with `served_on`. |

A slot is a (date, meal type). Plans never repeat a meal type within a day (checked on live
data: 0 cases), so the slot is unique.

Everything else is worked out, not stored:

- **Served in slot (D, T)**: the meal with `served_on = D and served_as = T`, if any; otherwise the
  day's own meal of type T.
- **Swapped out**: a day's own meal whose slot has another meal served in it.
- **Eaten date**: `served_on`, or its own plan date.
- **Not eaten yet**: `eaten_at` is null, and either it's swapped out, or its eaten date is before
  today and it isn't served on today or later.

Undoing a swap clears `served_on` and `served_as` on the meal served in; the original meal
returns to its slot automatically.

`eaten_at` keeps its meaning (ticked or not). Picking a meal never sets it.

## Writes and rules

- The browser may update `served_on` and `served_as` (column grant, owner-only policy), like
  `eaten_at` today. Viewers stay read-only and see the badges.
- Swaps go through one security-definer function, `swap_meal(p_meal_id, p_date, p_slot)`
  (null date = undo), and whole days through `follow_day(p_source_date, p_date)`. They check:
  - the picked meal isn't eaten;
  - the target slot's current meal isn't eaten (an eaten slot can't be replaced);
  - a meal served into a slot replaces any meal served there before (that one goes back to its own
    day).
- `follow_day` serves each of the source day's uneaten meals into the matching slot on the target
  date, skipping slots already eaten there. Source meals with no matching slot on the target
  date are still served, in their own meal type's slot.
- `save_nutrition_day` carries `served_on` and `served_as` over by meal type, as it does for
  `eaten_at`. Meals served into a re-sent date keep pointing at that date, since dates don't
  change.

## Screens

1. **Day view (Plans tab), any date** shows each slot's served meal. A meal from another day has a
   "From Day 45" tag. Each uneaten slot has a swap icon button at the end of its title, hidden for
   viewers.
2. **Swap picker** (replaced the first list design after trying it): a month calendar. Days with
   a meal that can be used are dotted: orange for a past day ("missed"), purple for a coming day;
   other days can't be tapped.
3. **Choosing a day** lists its meals, the swapped slot's type first. Uneaten meals have **Use**;
   eaten ones (or one already served here) are greyed. **Follow whole day instead (N meals)**
   serves all of that day's uneaten meals into this day, keeping slots that are already eaten.
4. **Badges on a day's own meals**:
   - "Eaten" when eaten in its own slot;
   - "Eaten Thu 11 Dec" when eaten elsewhere;
   - "Moved to Thu 11 Dec" when served elsewhere and not eaten;
   - "Swapped out";
   - "Not eaten yet" for a past day.
5. **Not eaten yet**: a list in the Plans tab, most recent first, each row with "Eat today"
   (serves it in today's slot of its type).
6. **Statistics**:
   - eaten calories and protein are counted on the eaten date;
   - weekly tiles for "Stuck to plan" (% of slots eaten with their own meal) and "Swapped meals";
   - a per-day bar split into as planned, swapped and skipped.

"Today" means the browser's local date.

## Decisions (builder's calls, open to change)

- Repeats aren't supported: an eaten meal is shown in the picker but can't be picked. Supporting
  repeats would need copies of meals and a separate table; not worth it for v1.
- "Not eaten yet" lives in the Plans tab rather than a fifth tab, to keep phone tabs short.
- Swapping past dates is allowed, so a forgotten switch can be logged afterwards.
- Dev mode keeps working on mock data: the mock service applies swaps in memory.

## Left to the builder

Exact component split, the picker as a dialog or a panel, wording of tags within the patterns
above, and test structure.
