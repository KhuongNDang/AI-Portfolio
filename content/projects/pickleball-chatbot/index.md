---
title: "Pickleball rules chatbot"
date: 2026-12-27
summary: "A chatbot that answers questions about pickleball from a Danish rulebook, in Danish or English, and shows the passages behind every answer."
tags: ["RAG", "TypeScript", "Gemini"]
showWordCount: false
showSummary: true
---

{{< lead >}}
Ask about the rules of pickleball in Danish or English. The answer comes from the rulebook, with the passages it is based on.
{{< /lead >}}

{{< video src="demo.mp4" poster="feature.jpg" ratio="8/5" caption="The chat page is in Danish, and answers follow the language of the question. In the recording and the screenshots, the opened source is shortened to the sentence behind the answer." >}}

{{< button href="https://github.com/KhuongNDang/RAG-chatbot" target="_blank" rel="noopener" >}}
See the code on GitHub
{{< /button >}}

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
  S --> G[Gemini writes the answer]
  G --> R[Answer with numbered sources]
{{< /mermaid >}}

1. **Preparing the rulebook.** The PDF is split into passages of up to 1,200 characters. A small multilingual model turns each one into an embedding, a list of numbers that represents its meaning. This runs on my own computer.
2. **Finding the right passages.** The question becomes an embedding too, and is compared with every passage. The 15 closest are kept.
3. **Writing the answer.** Google Gemini gets the question and those passages, and must cite the ones it uses.

## English questions, Danish rulebook

The first version often failed on English questions. The search missed the right passage, or the answer came back in Danish. Now Gemini translates the question into the rulebook's language before the search, and is told which language to reply in.

I tested this with 12 English questions whose answers are in the rulebook. Before the change, 5 got a good answer. With translation, all 12 did.

## Built with

- **TypeScript** on Node.js, with Express for the server
- **Google Gemini** (Flash Lite) for translation and answers
- **multilingual-e5-small** for embeddings, run locally with Transformers.js
- Plain HTML, CSS and JavaScript for the chat page, which also works on phones

<img src="phone.jpg" alt="The same conversation on a phone" width="260" height="563" loading="lazy">

The chatbot runs on my own computer, so there is no live version here. The [code on GitHub](https://github.com/KhuongNDang/RAG-chatbot) has instructions for running it with your own documents.

<small>Court photo by [Laura Tang](https://unsplash.com/@lauratang) on [Unsplash](https://unsplash.com/photos/pickleball-on-blue-and-green-court-9AwSPN41C8U).</small>
