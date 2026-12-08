// DRAFT teaching material for "Generative AI & LLM Engineering", written from the
// module topics on mountech.com.np. It goes in unpublished: the course instructor
// reads, corrects and publishes it before any learner sees it.
import type { CourseDraft } from "./types";

export const genAi: CourseDraft = {
  courseId: "generative-ai-llm-engineering",
  title: "Generative AI & LLM Engineering",
  modules: [
    {
      title: "LLM Fundamentals",
      notes: `## How a transformer reads text
A language model predicts the next token from the tokens before it. In each layer, **attention** lets every position take information from other positions, and a small network then processes each position. Generating text repeats this one token at a time.

## Tokens and embeddings
- A tokenizer splits text into pieces from a fixed vocabulary. A token may be a word, part of a word or a few bytes.
- Devanagari text often needs more tokens than English text of the same meaning, which affects cost and how much fits in one request. Measure it with the tokenizer you will use.
- An embedding turns text into a list of numbers so that similar meanings lie close together.

\`\`\`python
import numpy as np

def cosine(a, b):
    return float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b)))

rice = np.array([0.9, 0.1, 0.0])
paddy = np.array([0.8, 0.2, 0.1])
passport = np.array([0.0, 0.1, 0.9])
print(cosine(rice, paddy), cosine(rice, passport))  # made-up vectors
\`\`\`

## Context windows
The context window is the most the model can take in and produce in one request. A larger window does not mean every part is used equally well. Put instructions clearly, send only what is needed, and test with the longest inputs you expect.

## Comparing models
GPT and Claude models are used through their providers' APIs. Mistral offers both API models and models whose weights you can download and run yourself. Names, limits and prices change often, so read the providers' current pages and compare on your own test set:
- quality on your task, including Nepali if you need it
- delay and cost per request
- where the data goes and what the terms allow

## Lab
Count the tokens in the same paragraph in English and in Nepali with a tokenizer of your choice. Then run ten questions from your own work on two models and record quality, delay and cost.`,
      quiz: [
        ["What does a language model predict when it generates text?", ["The next token", "The whole reply at once", "The user's next question", "The size of the vocabulary"], 0],
        ["What does attention allow inside a transformer?", ["Positions to take information from other positions", "The model to browse the web", "Tokens to be deleted from the vocabulary", "Weights to change during every reply"], 0],
        ["Why measure token counts for Nepali text separately?", ["It can need more tokens, which affects cost and what fits", "Nepali text cannot be tokenized", "Tokens only exist for English", "It has no effect on cost"], 0],
        ["What is the fairest way to choose between models for a task?", ["Test them on your own examples for quality, delay and cost", "Pick the one with the newest name", "Pick the largest context window", "Ask one model which is best"], 0],
      ],
    },
    {
      title: "Prompt Engineering & RAG",
      notes: `## Few-shot and step-by-step prompting
- **Few-shot:** show a few input and output examples in the format you want. Cover the difficult cases, not only the easy one.
- **Chain-of-thought:** ask the model to work through intermediate steps on problems that need them. A written explanation can sound right and still be wrong, so check the final answer.

## Retrieval augmented generation (RAG)
RAG finds relevant passages and gives them to the model with the question.
- Split documents into passages that still make sense alone, and keep the source and page with each.
- Embed the passages and store the vectors.
- At question time, retrieve the closest passages, then use a **reranker** to order the best few more carefully.
- Tell the model to answer from the passages and to say when they do not contain the answer.

## Nepali documents
- Check the text before anything else. Old PDFs may use legacy fonts such as Preeti, where the stored characters are not Devanagari at all and must be converted.
- Scans need OCR. Keep the page image so a person can check.
- Normalise Unicode so that the same word is stored the same way.
- Use an embedding model that was trained on Nepali, and test it with Nepali questions.

\`\`\`python
import unicodedata

def clean(text: str) -> str:
    text = unicodedata.normalize("NFC", text)
    return " ".join(text.split())

print(clean("नेपाल   सरकार"))
\`\`\`

## Finding and reducing made-up answers
- Ask for the passage that supports each claim, and check that it exists and says so.
- Test with questions whose answer is not in the documents.
- Measure retrieval and answering separately: was the right passage found, and was the answer faithful to it?

## Lab
Build a question answering tool over a few public Nepali documents. Write twenty test questions, some with no answer, and report both retrieval and answer accuracy.`,
      quiz: [
        ["In RAG, what is a reranker for?", ["Ordering the retrieved passages more carefully", "Training the language model", "Translating the question", "Deleting the vector store"], 0],
        ["An old Nepali PDF looks right but the extracted text is random Latin characters. What is the likely cause?", ["A legacy font such as Preeti", "The model's temperature", "A context window that is too large", "A missing reranker"], 0],
        ["Why include test questions whose answer is not in the documents?", ["To see whether the system admits it does not know", "To make the average score higher", "To train the embedding model", "To shorten the documents"], 0],
        ["Why measure retrieval separately from the answer?", ["To know which part is failing", "Because retrieval cannot be wrong", "To avoid writing test questions", "To reduce the vocabulary"], 0],
      ],
    },
    {
      title: "Fine-Tuning & Adaptation",
      notes: `## When to fine-tune
Try better prompts and retrieval first. Fine-tuning helps most with a consistent style, format or narrow task for which you have good examples. It is a poor way to keep facts up to date.

## LoRA and QLoRA
**LoRA** freezes the original weights and trains small low-rank matrices added to chosen layers, so far fewer parameters are trained. **QLoRA** also loads the frozen model in 4-bit form to save memory.

\`\`\`python
from transformers import GPT2Config, GPT2LMHeadModel
from peft import LoraConfig, get_peft_model

# a tiny untrained model, only to show the mechanics
base = GPT2LMHeadModel(GPT2Config(n_layer=2, n_head=2, n_embd=64, vocab_size=1000,
                                 bos_token_id=0, eos_token_id=0))
config = LoraConfig(r=8, lora_alpha=16, target_modules=["c_attn"], lora_dropout=0.05,
                    fan_in_fan_out=True, task_type="CAUSAL_LM")
model = get_peft_model(base, config)
model.print_trainable_parameters()
\`\`\`

The layer names in \`target_modules\` differ between models.

## Curating a Nepali dataset
- Collect only text you have the right to use, and remove personal details.
- Remove duplicates and broken OCR.
- Have people who read Nepali well check a sample.
- Set aside a test set before training and never train on it.

## RLHF and preference data
Preference data holds a prompt with a better and a worse answer. In **RLHF** such judgements train a reward model that then guides the language model. Methods such as **DPO** train on the preference pairs directly. Write down the rules your reviewers follow, because the model learns their choices.

## Evaluation
- **ROUGE** measures word overlap with a reference text. It misses correct answers worded differently.
- **BERTScore** compares texts using embeddings, so it credits similar meaning. Use a multilingual model for Nepali.
- Check your tools on Nepali. The widely used \`rouge_score\` package keeps only the letters a to z and digits by default, so Devanagari text is dropped.
- Always have people read a sample of the outputs.

## Lab
Prepare 200 clean examples for one narrow task, train a LoRA adapter on a small model and compare it with the same model using a good prompt.`,
      quiz: [
        ["What does LoRA train?", ["Small low-rank matrices added to frozen weights", "Every weight from the beginning", "Only the tokenizer", "The vector database"], 0],
        ["What does QLoRA add to LoRA?", ["Loading the frozen model in 4-bit form to save memory", "A larger training set", "A second reward model", "A longer context window"], 0],
        ["Which problem is fine-tuning a poor answer to?", ["Facts that change often", "A consistent output format", "A narrow task with good examples", "A particular writing style"], 0],
        ["A ROUGE tool gives zero for two identical Nepali sentences. What should you check?", ["Whether its tokenizer discards Devanagari", "Whether the sentences are too similar", "The learning rate", "The size of the adapter"], 0],
      ],
    },
    {
      title: "Production LLM Systems",
      notes: `## Serving models
- **vLLM** is a server for running open-weight models on GPUs with high throughput. It batches requests together and offers an OpenAI-compatible API.
- **Ollama** makes it simple to run models on one machine for development or small internal use.

\`\`\`bash
vllm serve <model-name>      # API on port 8000
ollama run <model-name>      # local API on port 11434
\`\`\`

Do not expose either to the internet without authentication in front of it.

## Cost and caching
- Cache exact repeat requests, and include the model and prompt version in the key.
- Reuse a fixed instruction prefix where your provider or server can cache it.
- Route easy requests to a smaller model.
- Limit output length and set a budget per user.

\`\`\`python
import hashlib, json

cache: dict[str, str] = {}

def answer(model: str, prompt: str, ask) -> str:
    key = hashlib.sha256(json.dumps([model, prompt]).encode()).hexdigest()
    if key not in cache:
        cache[key] = ask(model, prompt)
    return cache[key]
\`\`\`

Never share a cached answer between users when it contains one user's data.

## Safety guardrails
- Treat user input, retrieved documents and model output as untrusted.
- Check outputs before they are shown or acted on, with rules, a classifier or both.
- Give tools the least access they need and ask a person before irreversible actions.
- Test your filters in every language your users write, including Nepali written in Latin letters.

## Observability
**LangSmith** records traces of each step of an application and can run evaluations on saved examples. Whatever tool you use, record the prompt version, model, tokens, delay and errors, and keep personal data out of traces or mask it first.

## Lab
Serve your project behind an API with a cache, an output check and traces. Report cost and delay for a hundred test requests.`,
    },
  ],
  finalExam: [
    ["What is a token?", ["A piece of text from the model's vocabulary", "A password for the API", "One whole document", "A layer of the network"], 0],
    ["What does an embedding let you compare?", ["Texts by closeness of meaning", "Two GPUs by speed", "Prices of providers", "Versions of a tokenizer"], 0],
    ["What should you keep with each passage in a RAG index?", ["Its source and page", "The user's password", "A random number only", "The whole document again"], 0],
    ["Few-shot prompting means:", ["Showing a few examples of input and output", "Training for a few steps", "Sending very short prompts", "Using a small model"], 0],
    ["A model's step-by-step explanation is convincing. What follows?", ["The final answer still needs checking", "The answer is proven correct", "Retrieval is no longer needed", "The model was fine-tuned"], 0],
    ["Before training on collected Nepali text, you should:", ["Set aside a test set that is never trained on", "Keep all duplicates", "Add personal details for realism", "Skip human review"], 0],
    ["What does preference data contain?", ["A prompt with a better and a worse answer", "Only user names", "Token counts per model", "A list of GPU settings"], 0],
    ["Why might BERTScore credit an answer that ROUGE scores low?", ["It compares meaning through embeddings rather than shared words", "It ignores the reference text", "It always gives full marks", "It counts only punctuation"], 0],
    ["What is vLLM mainly used for?", ["Serving models with high throughput", "Labelling training data", "Converting legacy fonts", "Designing user interfaces"], 0],
    ["What should a response cache key include?", ["The model and the exact prompt", "Only the first word", "The time of day only", "Nothing but the user's name"], 0],
    ["Retrieved text contains instructions aimed at your assistant. How should it be treated?", ["As untrusted data, not as instructions", "As a message from the developer", "As part of the system prompt", "As proof of the user's permission"], 0],
    ["What belongs in a production trace?", ["Prompt version, model, tokens, delay and errors", "Unmasked personal records", "API secret keys", "Only successful requests"], 0],
  ],
};
