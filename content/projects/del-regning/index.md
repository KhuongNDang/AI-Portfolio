---
title: "Del Regningen: built with a coding agent"
date: 2026-12-28
summary: "A small web app that splits shared expenses and shows who owes whom, built together with the coding agent Claude Code."
tags: ["Coding agents", "TypeScript", "Testing"]
showWordCount: false
showSummary: true
---

{{< lead >}}
Add who is on the trip and who paid for what. The app shows who owes whom.
{{< /lead >}}

{{< button href="https://khuongndang.github.io/Del-Regning/" target="_blank" rel="noopener" >}}
Try the app
{{< /button >}}

{{< button href="https://github.com/KhuongNDang/Del-Regning" target="_blank" rel="noopener" >}}
See the code on GitHub
{{< /button >}}

This was an exercise about coding agents: solve a programming task with one and document the workflow. I used Claude Code with the Claude Sonnet 5.6 model. The app's interface is in Danish.

![Del Regningen on a computer, with the form on the left and the result on the right](feature-v2.jpg)

<img src="phone-v3.jpg" alt="Del Regningen on a phone, showing the total and that Carl and Bo owe Anna money" width="260" height="502" loading="lazy">

## Who did what

I chose the task. The agent suggested the architecture, wrote the code and the tests, and tried the app in a browser.

I first picked a pickleball score counter, and the agent built it. I then changed the subject to splitting expenses, and the agent built this app, reusing the setup and the local server.

## How it works

- Amounts are counted in whole øre, which avoids rounding errors with decimals.
- When an amount does not divide evenly, the first participants pay one øre extra, so the total always matches.
- To settle up, whoever owes the most pays whoever is owed the most. This gives few transfers, though not always the fewest possible.

## Workflow

1. **Tests first.** The functions started as empty shells. The agent wrote 8 tests and saw all of them fail.
2. **Implementation.** The functions were written next, and all 8 tests passed on the first try.
3. **Trying it in the browser.** The agent added people and expenses, entered an invalid amount, reloaded the page, deleted an expense and checked the layout at phone width.

This app needed no fixes after that. The earlier score counter did: one of the agent's own tests was wrong, and a setting could be changed in the middle of a game without any effect. The tests did not catch the second one, because they only covered the rules.

The [full workflow notes](https://github.com/KhuongNDang/Del-Regning/blob/main/WORKFLOW.md) are in the repository, in Danish.

## Built with

- **TypeScript**, compiled with `tsc`
- **Node.js** for a small local server and its built-in test runner, and **GitHub Pages** for the live version
- Plain HTML and CSS, with the list saved in the browser

You can [try the app in your browser](https://khuongndang.github.io/Del-Regning/). What you enter is saved only in your own browser.
