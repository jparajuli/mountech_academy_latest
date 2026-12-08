// MounTech's own versions of the short courses whose titles and text matched
// DeepLearning.AI courses. Each keeps its course id, so addresses and records stay.
// Module counts match what was there before, so lesson rows are updated in place.
type Module = [title: string, description: string];

export interface Rewrite {
  title: string;
  description: string;
  fullDescription: string;
  skills: string[];
  requirements: string[];
  chapter: "Lesson" | "Module";
  modules: Module[];
}

export const REWRITES: Record<string, Rewrite> = {
  "build-train-llm-jax": {
    title: "Language Models from Scratch in JAX",
    description: "Write a small transformer language model in JAX and Flax, then train it yourself.",
    fullDescription: "Work from array operations up to a working text generator. You write the model, the data pipeline and the training loop yourself, measure what each part costs, and learn how the same code spreads across several accelerators.",
    skills: ["JAX transformations", "Transformer implementation in Flax", "Tokenisation and data loading", "Training with Optax", "Parallel training basics"],
    requirements: ["Python and NumPy", "How neural networks and attention work"],
    chapter: "Lesson",
    modules: [
      ["Arrays, gradients and pure functions", "JAX arrays and random keys; differentiating a function with grad; why functions must be pure."],
      ["Making code fast with jit and vmap", "What compilation traces, how to avoid recompiling, and batching without loops."],
      ["Writing the transformer", "Embeddings, causal self-attention, feed-forward blocks and the output layer in Flax."],
      ["Preparing text for training", "Choosing a tokeniser, building batches and keeping the accelerator supplied."],
      ["The training loop", "Loss, optimiser and learning-rate schedule with Optax; checkpoints; reading the loss curve."],
      ["Generating text and scaling out", "Sampling from the trained model, and splitting data and parameters across devices."],
    ],
  },
  "chatgpt-prompt-engineering": {
    title: "Prompt Design for Software Builders",
    description: "Turn language model requests into dependable features inside your own programs.",
    fullDescription: "A practical course for people who call a language model from code. You write prompts, test them against real examples, ask for output your program can parse, and finish with a small assistant of your own.",
    skills: ["Writing clear instructions", "Testing prompts against examples", "Structured output", "Text processing with a model", "Building a simple assistant"],
    requirements: ["Basic programming, preferably Python"],
    chapter: "Lesson",
    modules: [
      ["Calling a model from code", "Requests, responses, roles, tokens and cost; how this differs from a chat window."],
      ["Instructions a model can follow", "Stating the task, the audience and the format; separating instructions from data; giving examples."],
      ["Testing and revising prompts", "Collecting test cases, comparing versions and recording what changed."],
      ["Condensing documents", "Summaries for a stated reader and purpose, and checking them against the source."],
      ["Extracting meaning", "Sentiment, topics and named items returned as structured data."],
      ["Rewriting and converting", "Translation, tone changes, proofreading and conversion between formats."],
      ["Drafting replies", "Generating messages from a customer's own words, temperature settings and human review."],
      ["Project: your own assistant", "Conversation history, a system message, limits on what it may do, and a demonstration."],
    ],
  },
  "ai-agentic-design-patterns": {
    title: "Building Multi-Agent Teams with AutoGen",
    description: "Design a small team of AI agents that plan, use tools and check one another's work.",
    fullDescription: "Learn when several agents help and when one prompt is enough. You build agents with AutoGen, give them tools and limits, keep a person in charge of risky steps, and finish with a team that completes a task of your choice.",
    skills: ["Choosing an agent design", "AutoGen agents and conversations", "Tool use", "Human approval steps", "Testing and cost control"],
    requirements: ["Intermediate Python, including basic async", "Experience calling a language model API"],
    chapter: "Lesson",
    modules: [
      ["One agent or many?", "Roles, hand-offs and the cost of extra agents; picking a task that benefits."],
      ["Your first agent", "System messages, model settings and running generated code safely."],
      ["Two agents that review each other", "A writer and a reviewer in conversation, with clear stopping rules."],
      ["Giving agents tools", "Connecting search, databases and your own functions, and checking inputs."],
      ["Keeping a person in the loop", "Approval points, logs and recovering when agents get stuck."],
      ["Project: a working team", "Plan, build, test and present a multi-agent workflow, including its failures."],
    ],
  },
  "deep-learning-specialization": {
    title: "Neural Networks: Foundations to Transformers",
    description: "Understand how neural networks learn, then apply them to images and text.",
    fullDescription: "A sustained course that starts with a single neuron and ends with attention. Each module pairs the mathematics with code you write, and asks you to diagnose a model that is not working yet.",
    skills: ["Backpropagation", "Training and regularisation", "Error analysis", "Convolutional networks", "Attention and transformers"],
    requirements: ["Linear algebra and basic calculus", "Python and NumPy"],
    chapter: "Module",
    modules: [
      ["How a network learns", "Layers, activation functions, loss and backpropagation, written by hand."],
      ["Training well", "Initialisation, optimisers, normalisation, dropout and tuning."],
      ["Finding what is wrong", "Data splits, metrics, bias and variance, and reading mistakes one by one."],
      ["Networks for images", "Convolution, pooling, residual connections and reusing a trained model."],
      ["Networks for sequences", "Recurrent networks, their limits, attention and the transformer."],
    ],
  },
  "ai-python-for-beginners": {
    title: "Python First Steps with AI Tools",
    description: "Learn to program in Python from zero, with an AI assistant as your practice partner.",
    fullDescription: "For people who have never written code. You learn the basics by building small useful scripts, use an AI assistant to explain errors, and learn to check its answers instead of copying them.",
    skills: ["Python basics", "Conditions and loops", "Functions", "Reading files and JSON", "Calling a web service"],
    requirements: ["No programming experience needed"],
    chapter: "Module",
    modules: [
      ["Your first programs", "Running code, variables, text and numbers, and asking for input."],
      ["Choices and repetition", "if and else, for and while loops, and lists."],
      ["Functions and libraries", "Writing your own functions, importing others and reading error messages."],
      ["Working with real data", "Dictionaries, files and JSON; sending a request to an AI service; a final script of your own."],
    ],
  },
  "building-systems-chatgpt-api": {
    title: "From Prompt to Product: Reliable LLM Pipelines",
    description: "Connect several model calls into an application you can test and trust.",
    fullDescription: "One prompt is rarely a product. You break a task into steps, screen what comes in, ground answers in your own documents, check what goes out and measure whether a change made things better.",
    skills: ["Pipeline design", "Input screening", "Request routing", "Prompt chaining", "Evaluation"],
    requirements: ["Python", "Basic prompt writing"],
    chapter: "Lesson",
    modules: [
      ["Screening what comes in", "Moderation, prompt injection and what to refuse."],
      ["Sorting requests", "Classifying intent and sending each kind down its own path."],
      ["Answering from your own facts", "Supplying documents and rules, and saying when the answer is not there."],
      ["Chains of small steps", "Splitting a task, passing results along and handling failures."],
      ["Checking what goes out", "Automatic checks, test sets and comparing versions before release."],
    ],
  },
  "generative-ai-with-llms": {
    title: "Large Language Models: Training, Tuning and Deployment",
    description: "Follow a language model from pre-training to a service people can use.",
    fullDescription: "A course on the decisions behind a working model: whether to train, tune or only prompt; how to adapt an open model to a task; how to align and evaluate it; and how to serve it at a cost you can afford.",
    skills: ["Model selection", "Fine-tuning with LoRA", "Preference tuning", "Evaluation", "Quantisation and serving"],
    requirements: ["Python and some PyTorch", "Basic machine learning"],
    chapter: "Module",
    modules: [
      ["How large models are built", "Transformer recap, pre-training, scaling and choosing a starting model."],
      ["Adapting a model to a task", "Preparing data, instruction tuning and parameter-efficient methods such as LoRA."],
      ["Aligning and evaluating", "Human feedback, preference optimisation, benchmarks and your own test sets."],
      ["Putting it to work", "Quantisation, serving, retrieval and watching cost and quality in use."],
    ],
  },
};
