---
name: handling-ui-changes
description: "Load before adding, moving, changing or removing anything a user sees: a button, field, message, status, section, page or menu item. Applies to small additions, to features whose main work is elsewhere but that show up on a screen, and to feedback that a screen is cluttered, awkward or confusing."
---

# Handling UI changes

## Overview

A UI change is not about fitting one more piece of information onto the screen. It is about making the screen work with that piece in it. The interface is for the people who use it, not for the developers who build it.

The usual failure is to find the related code, add an element beside it, and leave everything else alone. Every diff looks reasonable, and the screen gets worse with each one. Core principle: **the unit of work is the screen, not the element. When you finish, it should look as if the new piece had been part of the design from the start.**

## Look before you write

Do this before editing any component, however small the request is.

1. **Open the screen in the running app**, at desktop and phone width, and keep a picture of each. The code doesn't show you what is crowded, what stands out, or what is below the fold.
2. **Say who uses it and for what**, in one sentence: "Counter staff check whether this bag can go home." `PRODUCT.md` names the users and what the product must always make clear to them.
3. **List what is on it**, in the order a user sees it: the groups, the main action, the messages. Include what only shows for other roles or in other states.

## Integrate the new pieces

Take the first option that does the job:

1. **Add nothing.** The app can do it by itself, or the screen already says it.
2. **Change an element that is there.**
3. **Replace an element.** The new piece does the old one's job better, so the old one goes.
4. **Join a group that is there**, and look like its neighbours.
5. **Add a section, page or menu item.** Only when it is a separate job that people come to do on its own.

Before coding, write down where the new piece goes, what existing element changes, and what leaves. If the answer to the last two is "nothing", say why.

## Rethink the UI as a whole

Ask this for every change, not only the large ones: **if this screen were designed today, with everything it now has to do, would it look like this?** If not, don't look for a better spot for the new piece. Change the screen.

Start from what the user is trying to do, not from the current components. Decide what the screen should be, then fit the existing parts into it and drop the ones without a place. What earlier changes added is as open to question as what you are adding.

### Make the decision yourself

- **Regroup, merge, move, replace or remove elements, or restructure the whole screen, when that gives the better result.** A small request can need a large change. Don't settle for the small one because it is safer, and don't stop to ask whether you may.
- **The screen is the scope.** `scoping-changes` limits a change to its trigger. For UI work, the trigger is the whole screen with the new piece in it, so reworking that screen is part of the task. Other screens are part of it when they show the same piece or lead to it.
- **An approved design is the starting point, not a limit.** It was made before this change existed. Say in the report where you departed from it, and update the spec if it describes the old layout.
- **Ask only when the product itself would change**: users lose something they can do or need to know, or a rule about payment, pickup or access changes. Ask with a recommendation.

### When the user says it looks wrong

Don't nudge the element, and don't add something to make up for it. Start again from "Look before you write", including whether the piece should exist. "Awkward" is usually about the structure, not the spacing.

## Before you finish

1. **Compare the screen with your first pictures**, at both widths. If the user's main task got harder to do, the change isn't finished.
2. **Look at the other states**: loading, empty, failed, disconnected, long text, each role that sees it, and every message that can show at the same time.
3. **Remove what the change replaced**: components, routes, props, styles, wording and tests. Don't keep the old way beside the new one.
4. **Report what was added, changed and removed**, and why. If it is all "added", go back to "Rethink the UI as a whole".

`verifying-before-done` covers the rest of the checks.

## Common mistakes

- Treating what is on the screen as fixed, and only the new piece as yours to decide.
- Appending to the end of a list, row or page because it breaks nothing.
- Choosing the smallest diff. The user sees the screen, not the diff.
- Noticing that the screen needs rework, and reporting it instead of doing it.
- Calling it done because the tests pass. Tests can't tell that a screen is crowded.
