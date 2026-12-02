export interface LectureSlide {
  t: string;
  d: string;
  code: string;
  lang?: string;
}

// Map of custom course slides to give context-aware simulation to the online lecture theater
export const courseSlidesMap: Record<string, LectureSlide[]> = {
  'chatgpt-prompt-engineering': [
    { 
      t: "Principles of Clear & Specific Prompts", 
      d: "Always supply clear context and define explicit output schemas. Never confuse direct instructions with verbose requests; use delimiters to separate instructions from variables.", 
      code: "system_instruction = \"You are an API formatting assistant.\"\nprompt = \"Format the text inside <data> tags into valid clean JSON.\"" 
    },
    { 
      t: "Iterative Prompt Prototyping Lifecycle", 
      d: "Prompt creation is highly iterative. Write a prototype, test outputs, analyze discrepancies, and refine prompt constraints using temperature boundaries (e.g. 0.0 for deterministic classification).", 
      code: "response = client.models.generate_content(\n    model='gemini-2.5-flash',\n    contents=prompt,\n    config=GenerateContentConfig(temperature=0.0)\n)" 
    },
    { 
      t: "Few-Shot Classification Methods", 
      d: "Seed semantic model memories by feeding a series of input-output exemplars. This teaches the transformer desired weights and context rules instantly.", 
      code: "few_shot_prompt = \"\"\"\nTweet: 'I love this compiler!' -> Sentiment: Positive\nTweet: 'This vector index crashes.' -> Sentiment: Negative\nTweet: 'Code is okay.' -> Sentiment: Neutral\n\"\"\"" 
    }
  ],
  'ai-agentic-design-patterns': [
    { 
      t: "Multi-Agent Conversation Paradigms", 
      d: "Decouple a monolithic task into smaller routines operated by specialized, cooperative AI agent personas. Each agent possesses private prompt instructions, tools, and sandboxes.", 
      code: "assistant = AssistantAgent(name=\"coder\", llm_config=llm_config)\nuser_proxy = UserProxyAgent(name=\"runner\", code_execution_config=True)" 
    },
    { 
      t: "Autonomous Debugging Chains", 
      d: "Enable agents to collaborate securely. If Coder output fails compilation, Executor agent captures stderr and pipes back to Coder to self-correct code autonomously.", 
      code: "init_chat = user_proxy.initiate_chat(\n    assistant, \n    message=\"\"\"Write a Python script to fetch stock prices and save to spreadsheet.\"\"\"\n)" 
    },
    { 
      t: "Human-in-the-Loop Safeguards", 
      d: "Implement dynamic execution pauses when agents perform high-risk write tasks. The loop intercepts scripts, alerts the student console, and awaits physical approval keys.", 
      code: "def confirm_action_middleware(action_payload):\n    # Pause loop, print payload, wait for physical input\n    return user_proxy.confirm_with_student(action_payload)" 
    }
  ],
  'deep-learning-specialization': [
    { 
      t: "Mathematical Foundations of Artificial Neurones", 
      d: "A neural node takes inputs X, multiplies by weight matrix W, adds a bias b, and runs through a non-linear activation metric σ (e.g. ReLU or Sigmoid) to map weights.", 
      code: "Z = np.dot(W, X) + b\nA = 1 / (1 + np.exp(-Z)) # Sigmoid activation" 
    },
    { 
      t: "Backpropagation via Gradient Descent", 
      d: "Map error rates backwards through hidden layer dimensions using Matrix Calculus. Adjust W and b in opposition to gradient dimensions multiplied by learning rate α.", 
      code: "dZ2 = A2 - Y\ndW2 = (1 / m) * np.dot(dZ2, A1.T)\ndb2 = (1 / m) * np.sum(dZ2, axis=1, keepdims=True)\nW2 = W2 - learning_rate * dW2" 
    },
    { 
      t: "Self-Attention Mechanism & Transformers", 
      d: "Eliminate sequential bottlenecks of RNN loops. The self-attention blueprint computes correlations between Query (Q), Key (K), and Value (V) word vectors in parallel.", 
      code: "def self_attention(Q, K, V):\n    scores = np.dot(Q, K.T) / np.sqrt(d_k)\n    weights = softmax(scores)\n    return np.dot(weights, V)" 
    }
  ]
};

// Fallback slides for other courses
export const genericSlides: LectureSlide[] = [
  {
    t: "Foundational Lecture Overview",
    d: "In this online lecture, we cover the core architectural pathways, file configurations, and container-level dependencies necessary to construct production grade pipelines.",
    code: "import mountech.core as mnc\nprint(\"System ready. Syncing learning records...\")"
  },
  {
    t: "Implementation Best Practices",
    d: "Deploying enterprise models requires strict input sanitization, API key hidden environment variables, and localized database or vector caching loops.",
    code: "api_key = os.getenv(\"GEMINI_API_KEY\")\nif not api_key:\n    raise SystemError(\"Secure secret variable missing!\")"
  }
];
