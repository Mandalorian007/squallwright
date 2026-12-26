# Privacy notice: DRAFT, not published

> **DRAFT FOR THE OWNER.** This is a factual summary of what the game stores and sends, taken
> from the code at the time of writing (settings20). It is not legal advice and it is not live.
> In the game, About shows only "Privacy details coming soon." The owner must fill in the
> blanks marked **[OWNER]**, check the text with whoever handles legal review, and then decide
> where it goes (About screen, the hub's site, or both).

## Who runs this

Squallwright is made by **[OWNER: name or studio, contact address]**. It is a static web game
served from GitHub Pages.

## What stays on your device

The game saves to your browser's local storage, under keys beginning `thunderclap:`:

- your progress: the current run, the daily challenge, the tutorial, the story scenes seen and
  the cards already shown, and a retry marker;
- your settings: sound and volume, game speed, reduced motion, text size and vibration;
- a random device id for the Stormwatch hub (`thunderclap:player`) and a matching secret key;
- if you link Discord, your Discord display name, kept so the title can show it;
- a queue of game facts waiting to go to the hub (see below).

None of this leaves your device except as described under "What is sent". Settings → Reset
progress deletes the progress items. Clearing the site's data in your browser deletes
all of it.

## What is sent, and to whom

The game makes no network requests other than to the Stormwatch hub
(**[OWNER: hub operator; currently a staging deployment at opulent-cat-636.convex.site]**).
It sends these:

1. **Game facts.** These are sent whether or not you link an account. Each one carries a random
   event id, the game's id, your random device id, the time on your device, a sequence number
   and the fact itself:
   - a run began (no details);
   - a battle ended: won or lost, turns, houses lost, glass left, kills, wrights down, seconds
     played, and the region, boss and daily date where those apply;
   - a run ended: won or lost, regions cleared, battles won, glass left, run length and seconds
     played, and the storm cores collected.

   Each request is signed with your device's secret key. The key is never put inside a fact.
   If you are offline, the facts wait on your device and are sent later.
2. **Discord link (optional).** You can choose to link Discord. If you do, the game opens the
   hub's sign-in page with your device id and key, and later asks the hub for your linked
   profile (display name) and any pending items. You can unlink from the title.

No names, emails, locations, contacts, advertising ids or device fingerprints are collected.
There are no ads, no third-party analytics and no cookies set by the game.

## What the hub keeps

**[OWNER: how long the hub keeps facts and linked profiles, what they are used for
(leaderboards, activities, rewards), who can see them, and how to ask for deletion.]**

## Children

**[OWNER: intended age range and any COPPA / age-appropriate-design position.]**

## Changes

**[OWNER: how changes to this notice are announced; date of this version.]**
