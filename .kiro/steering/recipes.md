---
inclusion: auto
name: recipes
description: Opt-in template recipes in docs/recipes. Use when adding sign-in or auth providers (Google, Discord, anonymous), payments, observability, error tracking or analytics, AI cost metering or cron jobs, a waitlist, or mobile tokens.
---

# Recipes

The template ships opt-in recipes, one per file:

- Recipe folder: #[[folder:docs/recipes]]

Before you build one of these from scratch, read the matching recipe and follow it. Each one says which files to add and which `make` targets to run.

OddSketch specifics:

- Sign-in is Supabase anonymous auth, then a linked Google or Discord account (tech-stack doc). Read `docs/recipes/auth-providers.md` for where that plugs in.
- The hackathon build takes no real money: cosmetics are bought with points and seeded campaigns use fictional brands (brief, Monetisation). Check with the owner before adding the payments recipe.
