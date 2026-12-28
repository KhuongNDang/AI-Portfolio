---
title: "Pickleball rules chatbot"
date: 2026-12-27
summary: "A chatbot that answers questions about pickleball from a Danish rulebook, in Danish or English, and shows the passages behind every answer."
tags: ["RAG", "TypeScript", "Claude", "Gemini"]
showWordCount: false
showSummary: true
---

{{< lead >}}
Ask about the rules of pickleball in Danish or English. The answer comes from the rulebook, with the passages it is based on.
{{< /lead >}}

{{< video src="demo.mp4" poster="feature.jpg" ratio="8/5" caption="The chat page is in Danish, and answers follow the language of the question. In the recording and the screenshots, the opened source is shortened to the sentence behind the answer." >}}

{{< button href="https://pickleball-chatbot.onrender.com/" target="_blank" rel="noopener" >}}
Try the chatbot
{{< /button >}}

{{< button href="https://github.com/KhuongNDang/RAG-chatbot" target="_blank" rel="noopener" >}}
See the code on GitHub
{{< /button >}}

The chatbot goes to sleep when nobody is using it, so the page can take a minute or so to open.

## What it does

A language model on its own can get rules wrong and still sound certain. This chatbot looks the question up in the Danish pickleball rulebook first, then answers only from what it found. Each statement has a number that points to a passage, so you can open it and check. If the rulebook doesn't cover the question, the chatbot is told to say so.

This approach is called retrieval-augmented generation, or RAG.

![A Danish and an English question, each answered with a numbered source from the rulebook](answer.jpg)

## How it works

{{< mermaid >}}
flowchart TD
  A[Rulebook PDF] --> B[Split into passages]
  B --> C[Embeddings saved in a local index]
  Q[Your question] --> T[Translated if it is not in the rulebook's language]
  T --> S[Find the 15 closest passages]
  C --> S
  S --> G[Claude writes the answer]
  G --> R[Answer with numbered sources]
{{< /mermaid >}}

1. **Preparing the rulebook.** The PDF is split into passages of up to 1,200 characters. A small multilingual model turns each one into an embedding, a list of numbers that represents its meaning. This model runs inside the app, not at an AI service.
2. **Finding the right passages.** The question becomes an embedding too, and is compared with every passage. The 15 closest are kept.
3. **Writing the answer.** Claude Haiku 5.5 gets the question and those passages, and must cite the ones it uses. When I run the chatbot on my own computer, Google Gemini does this part.

## English questions, Danish rulebook

The first version often failed on English questions. The search missed the right passage, or the answer came back in Danish. Now the language model translates the question into the rulebook's language before the search, and is told which language to reply in.

I tested this with 12 English questions whose answers are in the rulebook. Before the change, 5 got a good answer. With translation, all 12 did. That test was done with Gemini.

## Built with

- **TypeScript** on Node.js, with Express for the server
- **Claude Haiku 5.5** for translation and answers in the live version, and **Google Gemini** (Flash Lite) on my own computer
- **multilingual-e5-small** for embeddings, run in the app itself with Transformers.js
- Plain HTML, CSS and JavaScript for the chat page, which also works on phones

<img src="phone.jpg" alt="The same conversation on a phone" width="260" height="563" loading="lazy">

## The live version

It runs on Render's free plan. Each visitor can ask 5 questions a minute and 30 a day, so that nobody can use up the credit for the AI service. The rulebook is downloaded from the Danish Tennis Federation when the app is built, and every source you open links to its page in the original.

The [code on GitHub](https://github.com/KhuongNDang/RAG-chatbot) has instructions for running it with your own documents.

<small>Court photo by [Laura Tang](https://unsplash.com/@lauratang) on [Unsplash](https://unsplash.com/photos/pickleball-on-blue-and-green-court-9AwSPN41C8U).</small>
