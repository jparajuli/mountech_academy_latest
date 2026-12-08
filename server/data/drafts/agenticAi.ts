// DRAFT teaching material for "Agentic AI & Multi-Agent Systems", written from the
// module topics on mountech.com.np. It goes in unpublished: the course instructor
// reads, corrects and publishes it before any learner sees it.

type Question = [question: string, options: string[], answer: number];

export interface DraftModule {
  title: string; // must match the module it belongs to
  notes: string;
  quiz?: Question[];
}

export const COURSE_ID = "agentic-ai-multi-agent-systems";

export const MODULES: DraftModule[] = [
  {
    title: "Agent Foundations & LLM Primitives",
    notes: `## What makes something an agent
A single model call takes text in and returns text. An agent runs in a loop: the model chooses an action, your program carries it out, and the result goes back to the model until the task is finished or a limit is reached.

## Tool use and function calling
- You describe each tool with a name, a plain-language purpose and a typed schema for its arguments.
- The model does not run anything. It returns the name of a tool and the arguments it proposes.
- Your code checks the arguments, runs the function and sends back the result, including errors.

\`\`\`python
lookup_tool = {
    "name": "lookup_tariff",
    "description": "Find the duty rate for an HS code.",
    "parameters": {
        "type": "object",
        "properties": {"hs_code": {"type": "string"}},
        "required": ["hs_code"],
    },
}
\`\`\`

## ReAct and plan-then-execute
- **ReAct** alternates reasoning and action one step at a time. It adapts well when each result changes what to do next.
- **Plan-then-execute** writes the steps first and then carries them out. It is easier to review and often cheaper, but needs a way to re-plan when a step fails.

## Getting predictable output
- State the task, the allowed values and the exact output format.
- Ask for structured output and validate it against a schema in code.
- Use a low temperature for classification and extraction. This reduces variation but does not guarantee identical answers.
- If validation fails, return the error to the model and retry a limited number of times.

## Token budgets
Every turn of the loop sends the conversation again, so cost grows with each step. Set a maximum number of steps and tokens, shorten or summarise old tool results, and send only the tools the current step needs.

## Lab
Write an agent with two tools that answers a question needing both. Add a step limit, validate every tool argument and print the tokens used per step.`,
    quiz: [
      ["When a model uses function calling, what actually runs the function?", ["The model itself", "Your application code", "The tool's schema", "The tokenizer"], 1],
      ["Which pattern writes the steps before carrying any of them out?", ["ReAct", "Plan-then-execute", "Retrieval", "Streaming"], 1],
      ["A model returns JSON that does not match your schema. What is the best response?", ["Use it anyway", "Raise the temperature", "Send back the validation error and retry a limited number of times", "Remove the schema"], 2],
      ["Why does a long agent loop become expensive?", ["Each turn sends the growing conversation again", "Tools are billed per name", "Schemas are retrained each turn", "Low temperature costs more"], 0],
    ],
  },
  {
    title: "Multi-Agent Orchestration",
    notes: `## When to use more than one agent
Split a system when parts need different instructions, tools or permissions, or when one part should check another. Extra agents add calls, delay and new ways to fail, so start with one.

## Building a graph with LangGraph
A LangGraph application is a graph of **nodes** (functions that read and update state) joined by **edges**. Conditional edges choose the next node from the state. Graphs may contain loops, so give every loop an exit condition.

\`\`\`python
from typing import TypedDict
from langgraph.graph import StateGraph, START, END

class State(TypedDict):
    question: str
    answer: str
    attempts: int

def solve(state: State):
    return {"answer": "...", "attempts": state["attempts"] + 1}

def check(state: State):
    return "done" if state["answer"] or state["attempts"] >= 3 else "retry"

graph = StateGraph(State)
graph.add_node("solve", solve)
graph.add_edge(START, "solve")
graph.add_conditional_edges("solve", check, {"retry": "solve", "done": END})
app = graph.compile()
\`\`\`

## Supervisor and workers
A supervisor reads the task, picks a worker and decides when the work is finished. Workers have a narrow job and only the tools that job needs. Pass workers the facts they need rather than the whole history.

## Shared memory and state
- Keep state small and typed. Decide which node may write each field.
- Store large documents outside the state and pass references.
- A checkpointer saves state between steps, so a run can pause for a person or resume after a failure.

## Errors and fallbacks
- Retry only failures that may succeed next time, with a delay and a limit.
- Make actions safe to repeat, or record that they have been done.
- Provide a fallback: a simpler method, another model or a hand-off to a person.

## Lab
Build a supervisor with two workers, one that finds information and one that checks it. Cap the number of rounds and show what happens when a tool fails.`,
    quiz: [
      ["In a LangGraph graph, what chooses the next node from the current state?", ["A conditional edge", "The tokenizer", "A checkpointer", "The END node"], 0],
      ["What must every loop in an agent graph have?", ["A second model", "An exit condition", "A database", "A supervisor"], 1],
      ["What is the main use of a checkpointer?", ["Making the model larger", "Saving state so a run can pause or resume", "Checking grammar", "Hiding tool errors"], 1],
      ["Which failure is worth retrying automatically?", ["An invalid password", "A temporary timeout", "A missing permission", "A request the policy forbids"], 1],
    ],
  },
  {
    title: "Production Agent Systems",
    notes: `## Serving an agent with FastAPI
Put the agent behind an HTTP endpoint with a typed request and response. Agent runs can be slow, so stream progress, or accept a job and let the client ask for the result.

\`\`\`python
from fastapi import FastAPI
from pydantic import BaseModel, Field

api = FastAPI()

class Ask(BaseModel):
    question: str = Field(min_length=1, max_length=2000)

@api.post("/ask")
def ask(body: Ask):
    return {"answer": run_agent(body.question, max_steps=6)}  # your agent
\`\`\`

## Logging, tracing and observability
- Give every run an id and record each model call and tool call with its time, tokens and outcome.
- Keep secrets and personal data out of logs.
- Watch success rate, delay, cost per task and how often a person has to step in.

## Latency
- Measure first: find which step takes the time.
- Run independent tool calls at the same time.
- Use a smaller model for simple steps such as routing.
- Cache results that do not change, and set a timeout on every external call.

## Sandboxing and permissions
- Treat model output and retrieved text as untrusted input. A document can contain instructions meant to steer the agent (**prompt injection**).
- Give each tool the least access it needs, such as a read-only database user.
- Run generated code in an isolated environment without secrets and with limits on time, memory and network.
- Require a person to approve actions that cannot be undone.

## Lab
Expose your agent through FastAPI, add a run id and structured logs, and test it with a document that tries to change the agent's instructions.`,
    quiz: [
      ["A retrieved web page tells the agent to email its secrets. What is this?", ["Prompt injection", "Token budgeting", "Checkpointing", "Streaming"], 0],
      ["What access should a reporting agent have to a database?", ["Full administrator access", "The least it needs, such as read-only", "The same as the developer", "Write access to every table"], 1],
      ["What is the first step in reducing delay?", ["Add more agents", "Measure where the time goes", "Increase the step limit", "Remove all logging"], 1],
      ["Which action should wait for a person's approval?", ["Reading a public tariff table", "Formatting a summary", "Permanently deleting records", "Counting tokens"], 2],
    ],
  },
  {
    title: "Applied Capstone",
    notes: `## The task
Build an agent that proposes an HS code for goods described in a customs document, including documents written in Devanagari script. A person confirms or corrects every proposal.

## Suggested pipeline
- **Read:** extract text from scans with OCR, keeping the page image beside the text.
- **Clean:** normalise Unicode, and mark words the OCR was unsure about.
- **Find candidates:** search the official tariff schedule you are given. Do not rely on codes the model remembers.
- **Decide:** return up to three codes, each with the schedule text that supports it and a reason.
- **Review:** show the proposal to a person and record their decision.

## Evaluation
- Build a test set of descriptions with codes confirmed by someone who knows the schedule.
- Report how often the right code is first, and how often it is among the three.
- Count OCR errors separately from classification errors.
- Report cases where the agent should have said it was not sure.

## Rules for the data
Use documents you are allowed to use. Remove names, tax numbers and other personal details before sharing examples.

## What to submit
A link to your repository with a short README: how to run it, your test results, known failures and what a person must still check. Submit it from the course's progress page as your capstone.`,
  },
];

export const FINAL_EXAM: Question[] = [
  ["Which of these best describes an agent?", ["A single prompt and reply", "A loop in which a model chooses actions and sees their results", "A database of prompts", "A fine-tuned tokenizer"], 1],
  ["What should a tool definition give the model?", ["The function's source code", "A name, a purpose and a schema for the arguments", "The database password", "The previous user's history"], 1],
  ["Setting a low temperature will:", ["Guarantee identical answers", "Reduce variation without guaranteeing identical answers", "Validate the output", "Lower the context limit"], 1],
  ["When is ReAct a better fit than a fixed plan?", ["When each result may change the next step", "When no tools are used", "When the output is one word", "When cost does not matter at all"], 0],
  ["What is a good reason to split work into two agents?", ["Two always cost less", "One should check the other's work with different instructions", "It removes the need for tests", "It makes runs faster in every case"], 1],
  ["In a supervisor and worker design, the supervisor:", ["Runs every tool itself", "Picks a worker and decides when the work is finished", "Stores the model weights", "Replaces the state"], 1],
  ["How should large documents be handled in graph state?", ["Copy them into every message", "Store them outside the state and pass references", "Delete them after the first node", "Put them in the tool name"], 1],
  ["Why make an action safe to repeat?", ["So that a retry does not do it twice", "To use more tokens", "To hide errors", "To avoid logging"], 0],
  ["What belongs in a trace of an agent run?", ["Each model and tool call with time, tokens and outcome", "Users' passwords", "Only the final answer", "API secret keys"], 0],
  ["Where should code written by a model be run?", ["On the production server", "In an isolated environment with limits and no secrets", "Inside the database", "In the user's browser with full access"], 1],
  ["For HS code proposals, where should candidate codes come from?", ["The model's memory", "The official tariff schedule supplied to the system", "A random sample", "The filename"], 1],
  ["Why count OCR errors separately from classification errors?", ["To know which part of the pipeline to fix", "To raise the final score", "Because OCR cannot be tested", "To avoid human review"], 0],
];
