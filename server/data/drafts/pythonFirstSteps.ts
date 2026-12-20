// DRAFT teaching material for "Python First Steps with AI Tools", a new 35-hour beginner
// course. The course is created hidden, and every note, link and quiz goes in unpublished:
// the course owner reads, corrects and publishes it before any learner sees it.
// The Colab links point to notebooks in the owner's Google Drive; they must be shared
// ("Anyone with the link") before learners can open them.
import type { CourseDraft } from "./types";

const colab = (id: string) => `https://colab.research.google.com/drive/${id}`;

export const pythonFirstSteps: CourseDraft = {
  courseId: "python-first-steps-with-ai-tools",
  title: "Python First Steps with AI Tools",
  course: {
    type: "Course",
    difficulty: "Beginner",
    topic: "Data & Engineering",
    description: "Learn Python from zero and use AI assistants responsibly to understand, debug and speed up small projects.",
    fullDescription: "A 35-hour course for complete beginners. You learn Python fundamentals by writing code yourself in Google Colab, and you learn to use an AI assistant (such as ChatGPT, Gemini, Claude or GitHub Copilot) as a tutor and debugging partner, never as a replacement for thinking. The course has 8 modules, 3 mini-projects and a final capstone project.",
    duration: "35 hours",
    lessonCount: "8 modules",
    skills: [
      "Write and run Python programs of 30 to 100 lines using variables, conditions, loops and functions, without copying from an AI",
      "Choose and use the right data structure (list, dictionary, tuple or set) for a small real-world task",
      "Read and write text and CSV files, and fetch simple data from a web API, handling errors with try / except",
      "Debug a broken program by reading the error message, forming a hypothesis and testing it, using AI only as a second opinion",
      "Write effective prompts that include context, the error and what you already tried, then verify the AI's answer by running it and explaining it line by line",
      "Plan, build and present a small project with a README that states what is AI-assisted and what you wrote yourself",
    ],
    requirements: [
      "No coding experience needed",
      "A laptop or desktop computer and a Google account (for Google Colab)",
      "A free account with one AI assistant, such as ChatGPT, Gemini or Claude",
      "About 4 to 5 free hours a week for 8 weeks",
    ],
  },
  modules: [
    {
      chapter: "Module 0",
      title: "Setup and the AI Mindset",
      summary: "What Python is and where it is used; opening Colab and running a cell; print(); reading your first error message; what an AI assistant is good and bad at; the Explain, Predict, Run, Verify loop used all course; writing a prompt with context, goal and constraints.",
      notes: `**What you will do:** Run Python in Colab, read an error message, and use the Explain, Predict, Run, Verify loop with an AI assistant.
**Time:** about 3 hours
## Topics
What Python is and where it is used; opening Colab and running a cell; \`print()\`; reading your first error message; what an AI assistant is good and bad at; the Explain, Predict, Run, Verify loop used all course; writing a prompt with context, goal and constraints.
## How to use AI in this module
- Ask the AI for: An explanation of a line of code in plain English. You still do yourself: Predict what the code prints before running it.
- Ask the AI for: A fix for an error, given the full error text and your code. You still do yourself: Read the error yourself first and say what you think it means.
- Ask the AI for: Three different ways to explain a concept. You still do yourself: Pick one and re-explain it in your own words.
## Practice in Colab
The notebooks for this module are listed under Materials. Make your own copy first (File, then Save a copy in Drive). Each notebook has a demo for every lesson, a fill-in-the-blank exercise, an AI debugging challenge and a reflection.
## Lesson 0.1: Meet Python and Colab
**Objective:** open a Colab notebook, run a cell, and use \`print()\` and a variable.
**Key concepts:** Python is a language you use to give a computer step-by-step instructions. A cell is a box of code you run on its own. A variable is a name attached to a value, like a label on a jar.
\`\`\`python
# My first program
print("Hello, Python!")      # print() shows text on screen
name = "Asha"                # a variable holds a value
print("Nice to meet you,", name)
\`\`\`
**Try it with AI**
- "I'm a complete beginner. Explain what each of the three lines above does, in plain English, one line at a time. Don't use jargon."
- "Give me 3 tiny changes to this code that I can try, and ask me to predict the output of each before I run it."
**Common beginner mistakes**
- Forgetting the quotation marks around text: \`print(Hello)\` fails because Python looks for a variable named Hello.
- Mixing straight quotes with curly quotes pasted from documents.
- Capital letters: \`Print\` is not \`print\`.
## Lesson 0.2: Reading error messages
**Objective:** find the useful line of an error and say what it means before asking for help.
**Key concepts:** An error is not a failure; it is Python telling you where it got confused. Read from the **bottom**: the last line names the error type and the reason. The line number above it says where.
\`\`\`python
# Remove the # on the next line, run once to see the error, then put it back.
# print("Total: " + 5)     # TypeError: can only concatenate str (not "int") to str

print("Total: " + str(5))   # fixed: turn the number into text first
print("Total:", 5)          # also fine: print() can take several values
\`\`\`
**Try it with AI**
- "Here is my code and the full error message: [paste both]. Before you give me the fix, ask me what I think the last line means."
- "Give me three common beginner error messages (TypeError, NameError, SyntaxError) with a one-line cause for each."
**Common beginner mistakes**
- Pasting only the code, not the error. The AI then guesses.
- Reading the first line of the error instead of the last.
- Fixing the wrong line: the real mistake is often the line above the one reported, such as a missing bracket.
## Lesson 0.3: The Explain, Predict, Run, Verify loop
**Objective:** write a prompt that gives the AI enough context, and check its answer yourself.
**Key concepts:** A good prompt has four parts: who you are (beginner), your code, what you expected, and what happened. After the AI answers, you **verify** by running the code and explaining it back in your own words. If you can't explain a line, you haven't learned it yet.
\`\`\`python
# Predict first: what will this print? Write your guess, then run it.
price = 4
quantity = 3
total = price * quantity
print("Total cost:", total)

# Prompt template to copy into your AI tool:
# "I'm a beginner. Here is my code: [code]. I expected [X] but got [Y].
#  Explain the cause in plain English and give me a hint, not the full answer."
\`\`\`
**Try it with AI**
- "Explain the code above line by line. Then ask me 2 questions to check I understood."
- "Tell me one thing you might get wrong when explaining Python to a beginner, and how I can double-check you."
**Common beginner mistakes**
- Copying the AI's answer without running it.
- Asking "fix my code" with no context, then accepting a rewrite that changes everything.
- Trusting a confident tone. AI can be wrong while sounding certain; running the code is the test.`,
      links: [
        { title: "Notebook 00: Setup and the AI Mindset", url: colab("1UKOgnkb2f2nJffeqkUlXm01NGZg4ylUw") },
      ],
      quiz: [
        ["What does `print(\"Hello\")` do?", ["Shows the text Hello on the screen", "Saves the word Hello in a file", "Creates a variable named Hello", "Asks the user to type Hello"], 0],
        ["In Colab, what runs the selected cell?", ["Pressing Shift+Enter", "Pressing Ctrl+Z", "Pressing the Tab key twice", "Closing the notebook"], 0],
        ["What happens in the Verify step of Explain, Predict, Run, Verify?", ["You run the code and check the result matches what you expect, then explain it yourself", "You delete the code and start again from nothing", "You ask the AI to run it and trust the answer", "You copy the AI's answer into the next cell"], 0],
        ["If an AI's code runs without an error, is it guaranteed to be correct?", ["No, it can run and still give wrong results", "Yes, running without errors proves it is correct", "Yes, but only for short programs", "Only if the AI is a recent model"], 0],
        ["Which three things belong in a good debugging prompt?", ["Your code, the full error message and what you expected", "Only the last word of the error", "Only a description of how you feel about the code", "Only the name of the file you saved"], 0],
      ],
    },
    {
      chapter: "Module 1",
      title: "Variables and Data Types",
      summary: "Variables as labelled boxes; naming rules; integers, floats, strings and booleans; arithmetic operators; string methods and f-strings; input(); converting types with int(), float() and str(); the type() function.",
      notes: `**What you will do:** Create variables, use the four basic types, do arithmetic, format text with f-strings and convert input.
**Time:** about 4 hours
## Topics
Variables as labelled boxes; naming rules; integers, floats, strings and booleans; arithmetic operators; string methods and f-strings; \`input()\`; converting types with \`int()\`, \`float()\` and \`str()\`; the \`type()\` function.
## How to use AI in this module
- Ask the AI for: Five practice questions on f-strings with answers hidden. You still do yourself: Answer all five before revealing any answer.
- Ask the AI for: Why "5" + 3 raises an error. You still do yourself: Write the corrected line from memory.
- Ask the AI for: Real-world examples of each data type. You still do yourself: Invent two examples of your own.
## Practice in Colab
The notebooks for this module are listed under Materials. Make your own copy first (File, then Save a copy in Drive). Each notebook has a demo for every lesson, a fill-in-the-blank exercise, an AI debugging challenge and a reflection.
## Lesson 1.1: Variables and the four basic types
**Objective:** create variables of type \`str\`, \`int\`, \`float\` and \`bool\`, and check them with \`type()\`.
**Key concepts:** Text is a string, whole numbers are integers, decimals are floats, and \`True\` / \`False\` are booleans. A variable can be reassigned. Names use letters, digits and underscores, and cannot start with a digit.
\`\`\`python
city = "Pune"          # str
temperature = 28.5     # float
days = 3               # int
is_sunny = True        # bool

print(city, temperature, days, is_sunny)
print(type(city), type(temperature), type(days), type(is_sunny))

temperature = temperature + 1.5   # reassign using the old value
print("New temperature:", temperature)
\`\`\`
**Try it with AI**
- "Give me 5 real-life things (like a phone number or a price) and ask me which Python type each should be, and why. Don't reveal answers until I reply."
- "Why is a phone number usually better stored as a string than an integer?"
**Common beginner mistakes**
- Writing \`True\` as \`true\` (Python is case-sensitive).
- Using spaces in names: \`first name = "Li"\` is invalid; use \`first_name\`.
- Thinking \`=\` means "equals". It means "store this value in this name".
## Lesson 1.2: Numbers and arithmetic
**Objective:** use the arithmetic operators to build a tip calculator.
**Key concepts:** \`+ - * /\` work as expected. \`/\` always gives a float. \`//\` is whole-number division, \`%\` is the remainder, \`**\` is power. Python follows normal order of operations; brackets override it.
\`\`\`python
bill = 48.60
tip_percent = 15

tip = bill * tip_percent / 100
total = bill + tip

print("Tip:", round(tip, 2))
print("Total:", round(total, 2))
print("Split 3 ways:", round(total / 3, 2))

print(17 // 5, 17 % 5, 2 ** 5)   # 3 2 32
\`\`\`
**Try it with AI**
- "Give me 4 small arithmetic expressions using //, % and ** and ask me to predict each result."
- "I wrote total = bill + bill * tip_percent / 100 and also total = (bill + bill) * tip_percent / 100. Explain the difference."
**Common beginner mistakes**
- Expecting \`7 / 2\` to give \`3\`. It gives \`3.5\`; use \`//\` for \`3\`.
- Forgetting brackets: \`2 + 3 * 4\` is 14, not 20.
- Trusting long floats: \`0.1 + 0.2\` prints \`0.30000000000000004\`. Use \`round()\` when displaying.
## Lesson 1.3: Strings and f-strings
**Objective:** clean and format text using string methods and f-strings.
**Key concepts:** Strings are sequences of characters. Methods like \`.strip()\`, \`.title()\`, \`.upper()\` and \`.replace()\` return a new string; they don't change the original. An **f-string** (\`f"...{variable}..."\`) drops values into text.
\`\`\`python
raw_name = "  maya patel "
clean = raw_name.strip().title()      # remove spaces, capitalise words

print(clean)                          # Maya Patel
print(len(clean))                     # 10
print(f"Welcome, {clean}! Your name has {len(clean)} characters.")
print(clean.upper(), "|", clean.replace("Patel", "Rao"))
print(clean[0], clean[-1])            # first and last character: M l
\`\`\`
**Try it with AI**
- "Give me 5 messy strings (extra spaces, wrong capitals) and ask me to write one line of Python to clean each. Check my answers after I reply."
- "Explain the difference between + and an f-string for joining text, with one example where each is easier."
**Common beginner mistakes**
- Forgetting the \`f\` before the opening quote, so \`{name}\` prints literally.
- Expecting \`raw_name.strip()\` to change \`raw_name\`. Save the result in a variable.
- Indexing: the first character is \`[0]\`, not \`[1]\`.
## Lesson 1.4: Getting input and converting types
**Objective:** ask the user a question and use the answer in a calculation.
**Key concepts:** \`input()\` always returns a **string**, even if the user types digits. Convert with \`int()\` or \`float()\` before doing maths.
\`\`\`python
name = input("Your name: ")
age = int(input("Your age: "))      # convert the text to a whole number

print(f"Hi {name}! Next year you will be {age + 1}.")

height_cm = float(input("Height in cm: "))
print(f"That is {height_cm / 100:.2f} metres.")   # :.2f = 2 decimal places
\`\`\`
**Try it with AI**
- "What happens if I type 'twenty' when my program runs int(input())? Explain the error in plain English, and don't fix it yet; I'll learn try/except later."
- "Suggest 3 tiny programs a beginner could write using only input(), int() and f-strings, with one sentence each. I'll pick one."
**Common beginner mistakes**
- \`age + 1\` where \`age\` is still text: \`TypeError\`.
- Forgetting the closing bracket when nesting \`int(input(...))\`.
- Using \`input\` without brackets: \`input\` alone just names the function.`,
      links: [
        { title: "Notebook 01: Variables and Prompts", url: colab("1UfUY2jHSN8lIO4yWtpBV4WXFSylIxy3A") },
      ],
      quiz: [
        ["What is the type of `3.0`?", ["float", "int", "str", "bool"], 0],
        ["What does `7 // 2` give?", ["3", "3.5", "4", "1"], 0],
        ["What does `\"ab\" * 3` give?", ["ababab", "ab3", "aaabbb", "An error"], 0],
        ["Why does `age = input(\"Age: \")` followed by `age + 1` fail?", ["input() returns text, so it must be converted with int() first", "input() always returns the number 0", "The + sign cannot be used with variables", "age is a reserved word in Python"], 0],
        ["Which is a valid variable name?", ["first_name", "2nd_place", "first name", "class"], 0],
      ],
    },
    {
      chapter: "Module 2",
      title: "Control Flow and Loops",
      summary: "Booleans and comparison operators; and, or, not; if / elif / else; indentation; for loops with range(); while loops; break and continue; avoiding infinite loops. Mini-project 1: Number Guessing Game.",
      notes: `**What you will do:** Make decisions with if / elif / else and repeat work with for and while loops.
**Time:** about 5 hours
## Topics
Booleans and comparison operators; \`and\`, \`or\`, \`not\`; \`if\` / \`elif\` / \`else\`; indentation; \`for\` loops with \`range()\`; \`while\` loops; \`break\` and \`continue\`; avoiding infinite loops. Mini-project 1: Number Guessing Game.
## How to use AI in this module
- Ask the AI for: An explanation of why your loop never stops. You still do yourself: Trace the loop on paper with three values of the variable.
- Ask the AI for: A list of edge cases to test your \`if\` chain. You still do yourself: Run each edge case and write down the result.
- Ask the AI for: Feedback on your finished game. You still do yourself: Write the first version without AI; use AI only after it runs.
## Practice in Colab
The notebooks for this module are listed under Materials. Make your own copy first (File, then Save a copy in Drive). Each notebook has a demo for every lesson, a fill-in-the-blank exercise, an AI debugging challenge and a reflection.
## Lesson 2.1: Comparisons and booleans
**Objective:** write conditions that evaluate to \`True\` or \`False\`.
**Key concepts:** Comparison operators are \`==  !=  <  >  <=  >=\`. Combine conditions with \`and\`, \`or\`, \`not\`. \`in\` checks whether something is inside a string or collection. A condition is a yes/no question Python can answer.
\`\`\`python
age = 16
has_ticket = True

print(age >= 18)                 # False
print(age >= 13 and has_ticket)  # True
print(not has_ticket)            # False
print("a" == "A")                # False: capitals matter
print("an" in "banana")          # True
\`\`\`
**Try it with AI**
- "Give me 6 conditions mixing and / or / not, and ask me to predict True or False for each. Reveal answers only after I reply."
- "Why is \`x = 5\` valid on its own but \`if x = 5:\` a SyntaxError?"
**Common beginner mistakes**
- Using \`=\` instead of \`==\` in a comparison.
- Writing \`if x == 1 or 2:\` (always true). Write \`if x == 1 or x == 2:\`.
- Comparing a number with text: \`5 == "5"\` is \`False\`.
## Lesson 2.2: Making decisions with if / elif / else
**Objective:** run different code depending on a condition.
**Key concepts:** Python checks conditions from top to bottom and runs only the **first** one that is true. Code that belongs to a branch is **indented** (4 spaces) after a colon.
\`\`\`python
score = int(input("Score (0-100): "))

if score >= 90:
    grade = "A"
elif score >= 75:
    grade = "B"
elif score >= 60:
    grade = "C"
else:
    grade = "Needs practice"

print(f"Grade: {grade}")
\`\`\`
**Try it with AI**
- "List the edge cases I should test for this grading code (like 90, 89, 0, 100, -5) and what each should give. Then I'll run them."
- "I swapped the order of the if and elif checks and everyone gets a C. Explain why order matters."
**Common beginner mistakes**
- Missing colon at the end of \`if\`, \`elif\` or \`else\`.
- Inconsistent indentation (mixing tabs and spaces) causing \`IndentationError\`.
- Writing \`else\` with a condition. \`else\` takes none.
## Lesson 2.3: Repeating with for loops
**Objective:** repeat a block a set number of times, or once per item.
**Key concepts:** \`range(5)\` gives 0, 1, 2, 3, 4. \`range(1, 6)\` gives 1 to 5. A \`for\` loop assigns each item to the loop variable in turn. A running total (an accumulator) starts at 0 before the loop.
\`\`\`python
for i in range(1, 6):
    print(i, "x 7 =", i * 7)

total = 0
for price in [3.5, 2.0, 4.25]:
    total += price            # same as total = total + price
print("Total:", total)         # 9.75

for letter in "cat":
    print(letter.upper())
\`\`\`
**Try it with AI**
- "Give me 3 loop exercises (sum, times table, count vowels) with increasing difficulty. Don't show solutions; I'll paste mine for feedback."
- "Explain range(2, 10, 3) and show me what it produces."
**Common beginner mistakes**
- Off-by-one: \`range(5)\` stops at 4; \`range(1, 5)\` stops at 4 too.
- Resetting the total inside the loop (\`total = 0\` on every pass).
- Changing the loop variable inside the loop and expecting it to affect the next pass.
## Lesson 2.4: while loops, break and continue
**Objective:** repeat until something happens, and exit a loop early.
**Key concepts:** A \`while\` loop runs as long as its condition is true, so something inside must eventually make it false. \`break\` leaves the loop; \`continue\` skips to the next pass. If a loop never ends, use Colab's stop button to interrupt it.
\`\`\`python
import random

secret = random.randint(1, 10)
guess = 0
tries = 0

while guess != secret:
    guess = int(input("Guess 1-10: "))
    tries += 1
print(f"Got it in {tries} tries!")
\`\`\`
\`\`\`python
# Exiting with break
while True:
    text = input("Type 'quit' to stop: ")
    if text == "quit":
        break
    print("You typed:", text)
\`\`\`
**Try it with AI**
- "Here is my loop that never stops: [paste]. Don't fix it. Ask me three questions that help me find the bug myself."
- "Show the same counting task written with for and with while, and tell me when to prefer each."
**Common beginner mistakes**
- Never updating the variable in the condition (infinite loop).
- Using \`while True\` with no \`break\`.
- Forgetting that \`input()\` returns a string, so \`guess != secret\` is always true if \`guess\` is text.
Each mini-project is scored out of 20 and counts for 10% of the course grade. Hand in the notebook plus a short AI-use note: which prompts you used, what the AI suggested, and what you changed or checked yourself.
## Mini-project 1: Number Guessing Game (1.5 hours)
**Problem:** build a game where the computer picks a secret number from 1 to 100 and the player guesses it, with hints.
**Milestones**
- Pick the secret number with \`random.randint\` and print it (temporarily, for testing).
- Ask for a guess and print "too high", "too low" or "correct".
- Repeat with a \`while\` loop until the player is correct or has used 7 tries.
- Reject input that isn't a whole number (hint: \`text.isdigit()\`) without losing a try.
- Offer "play again?" at the end, and remove the line that prints the secret.
**Rubric (20 points)**
- Works as specified (6): all 5 milestones run; the win and lose cases both work.
- Input handling (4): text, empty input and negative numbers don't crash it.
- Code clarity (4): clear names, comments on non-obvious lines, consistent indentation.
- Testing evidence (3): three recorded test runs, including one win and one loss.
- AI-use note (3): specific, honest, and shows one thing you checked or changed.`,
      links: [
        { title: "Notebook 02: Control Flow and Loops", url: colab("1Ym6dsjnwi6pHzqiDzDXxL_PXPyueF-6U") },
        { title: "Mini-project 1 notebook: Number Guessing Game", url: colab("1-JzQH-S-fWeVvsKBtkI7WqivQhmqNUYp") },
      ],
      quiz: [
        ["What does `5 > 3 and 2 > 4` evaluate to?", ["False", "True", "5", "None"], 0],
        ["How many times does `for i in range(4)` run its body?", ["4 times", "3 times", "5 times", "0 times"], 0],
        ["What is the difference between `=` and `==`?", ["= stores a value; == compares two values", "= compares two values; == stores a value", "They mean exactly the same thing", "== is only used with text"], 0],
        ["What does `break` do inside a loop?", ["Exits the nearest loop immediately", "Skips to the next pass of the loop", "Stops the whole notebook", "Restarts the loop from the beginning"], 0],
        ["What happens with `while x < 5: print(x)` if x starts at 0 and never changes?", ["It never stops, because x never changes", "It prints x once and stops", "It prints x five times and stops", "It raises a SyntaxError"], 0],
      ],
    },
    {
      chapter: "Module 3",
      title: "Functions and Modules",
      summary: "Why functions exist; def, parameters and arguments; return versus print; default values; variable scope; docstrings; importing math, random and datetime; writing your own module file.",
      notes: `**What you will do:** Write reusable functions, understand scope, test with assert, and use modules.
**Time:** about 4.5 hours
## Topics
Why functions exist; \`def\`, parameters and arguments; \`return\` versus \`print\`; default values; variable scope; docstrings; importing \`math\`, \`random\` and \`datetime\`; writing your own module file.
## How to use AI in this module
- Ask the AI for: A review of whether your function name and docstring are clear. You still do yourself: Decide what the function should take and return before asking.
- Ask the AI for: Suggestions for splitting one long block into functions. You still do yourself: Make the split yourself, then compare with the AI's version.
- Ask the AI for: Standard-library functions that might help. You still do yourself: Read the docs line for one function and run it.
## Practice in Colab
The notebooks for this module are listed under Materials. Make your own copy first (File, then Save a copy in Drive). Each notebook has a demo for every lesson, a fill-in-the-blank exercise, an AI debugging challenge and a reflection.
## Lesson 3.1: Your first function
**Objective:** package repeated code into a function and call it.
**Key concepts:** A function is a named recipe. \`def\` defines it; calling it with brackets runs it. Defining a function does nothing until you call it. If you copy-paste the same lines three times, you need a function.
\`\`\`python
def greet(name):
    print(f"Hello, {name}! Welcome to the course.")

greet("Asha")
greet("Ben")
\`\`\`
**Try it with AI**
- "Here are three copy-pasted blocks of code: [paste]. Without rewriting them, tell me what could become a function and what its parameters would be."
- "What's the difference between defining and calling a function? Use a cooking analogy."
**Common beginner mistakes**
- Defining a function but never calling it.
- Forgetting the colon after \`def greet(name)\`.
- Calling with the wrong number of arguments: \`greet()\` raises \`TypeError\`.
## Lesson 3.2: Parameters, return values and defaults
**Objective:** write functions that take inputs and give a value back.
**Key concepts:** \`return\` sends a value back to the caller; \`print\` only shows it. A function with no \`return\` gives back \`None\`. A default value (\`height=1\`) is used when the caller leaves it out. A docstring (the text in triple quotes) describes the function.
\`\`\`python
def area_of_rectangle(width, height=1):
    """Return the area of a rectangle."""
    return width * height

print(area_of_rectangle(4, 5))   # 20
print(area_of_rectangle(7))      # 7 (height defaults to 1)

def bmi(weight_kg, height_m):
    """Return body mass index rounded to 1 decimal."""
    return round(weight_kg / height_m ** 2, 1)

result = bmi(60, 1.65)
print(result)                    # 22.0
\`\`\`
**Try it with AI**
- "Give me 4 function-writing exercises where I must decide the parameters and what to return. Include one that needs a default value."
- "My function prints the answer but result = my_func(3) gives None. Explain why in two sentences."
**Common beginner mistakes**
- Using \`print\` where \`return\` is needed, then trying to use the result.
- Putting code after \`return\`; it never runs.
- Putting a default parameter before a non-default one (\`def f(a=1, b)\` is a SyntaxError).
## Lesson 3.3: Scope and testing your functions
**Objective:** explain why a variable inside a function is invisible outside, and test a function with \`assert\`.
**Key concepts:** Variables created inside a function are **local**; they vanish when it ends. Pass values in with parameters and get values out with \`return\`. An \`assert\` line stops the program with an error if a claim about your function is false, a quick way to test.
\`\`\`python
def add_tax(price):
    tax_rate = 0.2                 # local variable
    return price * (1 + tax_rate)

print(add_tax(100))                # 120.0
# print(tax_rate)                  # NameError: tax_rate only exists inside

def is_even(n):
    return n % 2 == 0

assert is_even(4) is True          # silent if true
assert is_even(7) is False
print("All tests passed")
\`\`\`
**Try it with AI**
- "Suggest 5 assert tests for my function [paste], including one tricky edge case. I'll run them and report back."
- "Explain 'local variable' to a 12-year-old, then give me a 3-line example that causes a NameError."
**Common beginner mistakes**
- Expecting a variable set inside a function to exist afterwards.
- Reusing a name for both a variable and a function (\`sum = 5\` hides the built-in \`sum()\`).
- Writing a test whose expected answer was copied from the function's output instead of worked out by hand.
## Lesson 3.4: Using and writing modules
**Objective:** import from the standard library and create your own small module.
**Key concepts:** A module is a file of Python code you can reuse. \`import math\` gives you \`math.sqrt\`. \`from datetime import date\` brings in one name. In Colab, you can create your own module file and import it.
\`\`\`python
import math
import random
from datetime import date

print(math.sqrt(49), round(math.pi, 4))          # 7.0 3.1416
print(random.choice(["red", "green", "blue"]))   # random each run
print(date.today().strftime("%d %B %Y"))
\`\`\`
\`\`\`python
%%writefile helpers.py
def shout(text):
    return text.upper() + "!"
\`\`\`
\`\`\`python
import helpers
print(helpers.shout("python"))    # PYTHON!
\`\`\`
**Try it with AI**
- "Name 5 useful functions from Python's math, random and datetime modules a beginner could use, with a one-line example each. I'll check one in the official docs."
- "What is the difference between import math and from math import sqrt? When would I choose each?"
**Common beginner mistakes**
- Naming your own file \`random.py\` or \`math.py\`, which breaks the standard module.
- Forgetting \`math.\` before \`sqrt\` after \`import math\`.
- Editing \`helpers.py\` but not re-running the import (restart the runtime or use \`importlib.reload\`).`,
      links: [
        { title: "Notebook 03: Functions and Modules", url: colab("1k726GdhHwHYk17kBGJ81FjsM4TPkALkX") },
      ],
      quiz: [
        ["What is the difference between a parameter and an argument?", ["A parameter is the name in def; an argument is the value you pass in", "A parameter is the value you pass in; an argument is the name in def", "They are two words for a function's return value", "Parameters are only used inside loops"], 0],
        ["What does a function return if it has no `return` statement?", ["None", "0", "An empty string", "An error message"], 0],
        ["Why does `print(add(2, 3))` show `None` if `add` only prints its result?", ["add prints the result but returns nothing", "print cannot show numbers", "add needs a default value", "2 and 3 are the wrong type"], 0],
        ["How do you get a random whole number from 1 to 6?", ["random.randint(1, 6) after import random", "random(1, 6)", "import randint, then randint(6)", "math.random(1, 6)"], 0],
        ["Can code outside a function use a variable created inside it?", ["No, it is local to the function", "Yes, always", "Yes, but only if it holds a number", "Only after it has been printed"], 0],
      ],
    },
    {
      chapter: "Module 4",
      title: "Data Structures",
      summary: "Lists (index, slice, append, remove, sort); dictionaries (key/value, get, looping over items); tuples; sets; choosing the right structure; looping over structures; list comprehensions. Mini-project 2: Pocket Phonebook.",
      notes: `**What you will do:** Store and process groups of values with lists, dictionaries, tuples and sets.
**Time:** about 5 hours
## Topics
Lists (index, slice, \`append\`, \`remove\`, \`sort\`); dictionaries (key/value, \`get\`, looping over items); tuples; sets; choosing the right structure; looping over structures; list comprehensions. Mini-project 2: Pocket Phonebook.
## How to use AI in this module
- Ask the AI for: A messy list of data to practise cleaning. You still do yourself: Write the loop that cleans it.
- Ask the AI for: An explanation of why you got KeyError or IndexError. You still do yourself: Fix it, then write a one-line note on how to avoid it.
- Ask the AI for: A comparison of list versus dictionary for your project. You still do yourself: Decide and justify your choice in a code comment.
## Practice in Colab
The notebooks for this module are listed under Materials. Make your own copy first (File, then Save a copy in Drive). Each notebook has a demo for every lesson, a fill-in-the-blank exercise, an AI debugging challenge and a reflection.
## Lesson 4.1: Lists
**Objective:** store, read, add, remove and sort items in a list.
**Key concepts:** A list is an ordered, changeable collection in square brackets. Items are numbered from 0. Negative numbers count from the end. A slice like \`[:2]\` gives the first two items.
\`\`\`python
tasks = ["email Sam", "buy milk", "study Python"]
tasks.append("call mom")          # add to the end
tasks.remove("buy milk")          # remove by value
print(tasks)                       # ['email Sam', 'study Python', 'call mom']
print(tasks[0], tasks[-1], len(tasks))
print(tasks[:2])                   # first two items

nums = [5, 2, 9, 1]
nums.sort()
print(nums, sum(nums), max(nums))  # [1, 2, 5, 9] 17 9
\`\`\`
**Try it with AI**
- "Give me a list of 8 numbers and ask me for the index, slice or method needed to get specific results. Check my answers afterwards."
- "Explain \`IndexError: list index out of range\` using my code: [paste]."
**Common beginner mistakes**
- Using \`tasks[3]\` on a 3-item list (valid indexes are 0 to 2).
- Writing \`nums = nums.sort()\`. \`sort()\` changes the list and returns \`None\`.
- Removing items from a list while looping over it.
## Lesson 4.2: Dictionaries
**Objective:** look up values by key, add and remove entries, and loop over a dictionary.
**Key concepts:** A dictionary stores key: value pairs in curly brackets, like a real phonebook. Keys are unique. Use \`.get(key, default)\` to avoid a \`KeyError\` when the key may be missing.
\`\`\`python
phone = {"Asha": "555-0101", "Ben": "555-0102"}
phone["Chen"] = "555-0103"             # add
print(phone["Asha"])                    # 555-0101
print(phone.get("Zed", "not found"))   # safe lookup

for name, number in phone.items():
    print(f"{name}: {number}")

del phone["Ben"]
print("Ben" in phone)                   # False
\`\`\`
**Try it with AI**
- "Give me 3 real-world things that are best stored as a dictionary and 3 that are best stored as a list, and explain why in one sentence each."
- "I get KeyError: 'age'. Here is my code: [paste]. Give me two different ways to prevent it."
**Common beginner mistakes**
- Reading a key that doesn't exist with square brackets (\`KeyError\`).
- Using a list as a key (keys must be unchangeable, like strings, numbers or tuples).
- Assuming a dictionary has a position. Look up by key, not by number.
## Lesson 4.3: Tuples and sets
**Objective:** know when to use a tuple (fixed group) and a set (unique items).
**Key concepts:** A tuple \`(3, 4)\` can't be changed, which suits things like coordinates. A set \`{1, 2, 3}\` has no duplicates and no order, and is fast for membership tests and for removing repeats.
\`\`\`python
point = (3, 4)
x, y = point                       # unpacking
print(x, y)

colors = ["red", "blue", "red", "green", "blue"]
unique = set(colors)               # removes duplicates
print(len(unique), "red" in unique)   # 3 True

a = {1, 2, 3}
b = {3, 4}
print(a & b, a | b)                # {3} {1, 2, 3, 4}
\`\`\`
**Try it with AI**
- "Give me 5 data examples (like days of the week, a username list, GPS location) and ask me which structure fits each: list, dict, tuple or set."
- "Why does {} create an empty dictionary rather than an empty set?"
**Common beginner mistakes**
- Trying to change a tuple item: \`point[0] = 9\` raises \`TypeError\`.
- Expecting a set to keep order.
- Writing a one-item tuple as \`(5)\`. It needs a comma: \`(5,)\`.
## Lesson 4.4: Looping over structures and list comprehensions
**Objective:** process every item in a list or dictionary, and build a new list in one line.
**Key concepts:** Combine loops with \`if\` to filter. A list comprehension is a short way to build a list: \`[expression for item in collection if condition]\`. Use it only when it stays readable; a normal loop is fine.
\`\`\`python
scores = {"Asha": 82, "Ben": 67, "Chen": 91}

for name, s in scores.items():
    if s >= 70:
        print(name, "passed")

squares = [n ** 2 for n in range(1, 6)]
print(squares)                     # [1, 4, 9, 16, 25]

passed = [name for name, s in scores.items() if s >= 70]
print(passed)                      # ['Asha', 'Chen']

students = [{"name": "Asha", "age": 15}, {"name": "Ben", "age": 16}]
for student in students:           # a list of dictionaries
    print(student["name"], student["age"])
\`\`\`
**Try it with AI**
- "Rewrite this loop as a list comprehension: [paste]. Then tell me honestly which version is easier to read."
- "Give me a list of 5 dictionaries describing books and ask me 3 questions about it that I must answer with code."
**Common beginner mistakes**
- Looping over a dictionary and expecting \`name, s\` without \`.items()\`.
- Writing comprehensions so dense that nobody can read them.
- Forgetting that the comprehension's \`if\` goes at the end.
Each mini-project is scored out of 20 and counts for 10% of the course grade. Hand in the notebook plus a short AI-use note: which prompts you used, what the AI suggested, and what you changed or checked yourself.
## Mini-project 2: Pocket Phonebook (2 hours)
**Problem:** build a text-menu phonebook that stores names and phone numbers in a dictionary.
**Milestones**
- A dictionary \`contacts = {}\` and a menu loop with options 1 Add, 2 Search, 3 Delete, 4 List all, 5 Quit.
- Add: refuse duplicates unless the user confirms an update.
- Search: case-insensitive; say clearly when nobody is found (use \`.get\`).
- Delete: confirm before deleting.
- List all: sorted alphabetically, one contact per line.
- Put each action in its own function with a docstring.
**Rubric (20 points)**
- Correct use of a dictionary (5): names as keys, numbers as values, no duplicate bugs.
- Menu and all four actions (5): every option works and the menu returns after each action.
- Missing and duplicate names (4): handled with friendly messages, never a \`KeyError\`.
- Functions and clarity (3): one job per function, docstrings, readable names.
- AI-use note (3): specific and honest; includes one bug you found and fixed.`,
      links: [
        { title: "Notebook 04: Data Structures", url: colab("12ucGE2HmgDTsJsHBRMJX7yk0EJrupjws") },
        { title: "Mini-project 2 notebook: Pocket Phonebook", url: colab("1MCZ23IhpO5RL-kYwaQjt2-1CofklH2BD") },
      ],
      quiz: [
        ["What is the index of the first item in a list?", ["0", "1", "-1", "It depends on the list"], 0],
        ["What does `d.get(\"x\", 0)` do if \"x\" is not a key in d?", ["Returns 0 instead of raising KeyError", "Raises a KeyError", "Adds \"x\" to d with the value 0", "Returns None"], 0],
        ["Which structure removes duplicates?", ["A set", "A list", "A tuple", "A string"], 0],
        ["What does `nums[-1]` return?", ["The last item", "The first item", "The item before the first", "An IndexError"], 0],
        ["Which is better for looking up a phone number by name?", ["A dictionary", "A list", "A tuple", "A set"], 0],
      ],
    },
    {
      chapter: "Module 5",
      title: "Working with Files and APIs",
      summary: "Reading and writing text files with with open(...); file paths in Colab; CSV files with the csv module; try / except and common errors; what an API is; calling a public API with requests; reading JSON as a dictionary; being polite with APIs.",
      notes: `**What you will do:** Read and write files, handle errors with try / except, and fetch data from a web API.
**Time:** about 4.5 hours
## Topics
Reading and writing text files with \`with open(...)\`; file paths in Colab; CSV files with the \`csv\` module; \`try\` / \`except\` and common errors; what an API is; calling a public API with \`requests\`; reading JSON as a dictionary; being polite with APIs.
## How to use AI in this module
- Ask the AI for: Help finding a free, no-key API for practice. You still do yourself: Read the API's documentation page and note its limits.
- Ask the AI for: An explanation of an unfamiliar JSON response. You still do yourself: Pull out the three fields you need, by hand.
- Ask the AI for: A list of ways your file code could fail. You still do yourself: Wrap the risky lines in \`try\` / \`except\` yourself.
Never paste passwords, API keys or other people's personal data into an AI tool or a shared notebook.
## Practice in Colab
The notebooks for this module are listed under Materials. Make your own copy first (File, then Save a copy in Drive). Each notebook has a demo for every lesson, a fill-in-the-blank exercise, an AI debugging challenge and a reflection.
## Lesson 5.1: Reading and writing text files
**Objective:** save text to a file and read it back.
**Key concepts:** \`open(name, mode)\` with modes \`"r"\` read, \`"w"\` write (replaces everything), \`"a"\` append. \`with\` closes the file for you. In Colab, files live in a temporary folder that disappears when the session ends; download anything you want to keep.
\`\`\`python
with open("notes.txt", "w") as f:          # "w" creates or overwrites
    f.write("Day 1: learned variables\\n")
    f.write("Day 2: learned loops\\n")

with open("notes.txt") as f:               # default mode is read
    for line in f:
        print(line.strip())                # strip() removes the newline

with open("notes.txt", "a") as f:          # "a" adds to the end
    f.write("Day 3: learned functions\\n")
\`\`\`
**Try it with AI**
- "Explain the difference between modes 'r', 'w' and 'a' with a tiny example of each, and tell me which one could accidentally delete my data."
- "Suggest 3 small programs that read or write a text file (like a diary or a to-do list). I'll choose one to build myself."
**Common beginner mistakes**
- Opening with \`"w"\` when you meant \`"a"\`, wiping the file.
- Forgetting \`\\n\`, so all lines run together.
- Assuming files saved in Colab will still be there tomorrow.
## Lesson 5.2: Working with CSV files
**Objective:** read rows from a CSV and total a column.
**Key concepts:** CSV (comma-separated values) is a simple table in a text file. \`csv.DictReader\` gives each row as a dictionary keyed by the column names. Everything read from a file is text; convert numbers with \`int()\` or \`float()\`.
\`\`\`python
import csv

rows = [["subject", "minutes"], ["Python", 45], ["Maths", 30], ["Python", 25]]
with open("study.csv", "w", newline="") as f:
    csv.writer(f).writerows(rows)

totals = {}
with open("study.csv") as f:
    for row in csv.DictReader(f):
        subject = row["subject"]
        totals[subject] = totals.get(subject, 0) + int(row["minutes"])

print(totals)                              # {'Python': 70, 'Maths': 30}
\`\`\`
**Try it with AI**
- "Generate a small CSV of 10 fake expenses (date, category, amount). I'll paste it into a file and write the code to total each category."
- "What does newline='' do when writing CSV files and why does it matter?"
**Common beginner mistakes**
- Adding numbers that are still strings (\`"45" + "30"\` gives \`"4530"\`).
- Misspelling a column name (\`KeyError\`).
- Putting commas inside values without quoting them. The \`csv\` module handles this; manual splitting doesn't.
## Lesson 5.3: Handling errors with try / except
**Objective:** stop a program crashing when something predictable goes wrong.
**Key concepts:** Put risky code in \`try\`. If it raises the named error, Python jumps to \`except\` instead of crashing. Catch **specific** errors (\`ValueError\`, \`FileNotFoundError\`), not everything, so real bugs still show up.
\`\`\`python
def read_number(text):
    try:
        return int(text)
    except ValueError:
        print(f"'{text}' is not a whole number.")
        return None

print(read_number("42"))       # 42
print(read_number("forty"))    # message, then None

try:
    with open("missing.txt") as f:
        data = f.read()
except FileNotFoundError:
    print("That file doesn't exist yet.")
\`\`\`
**Try it with AI**
- "List 4 things that could go wrong in a program that reads a number and a file. Which errors would each raise? I'll write the try/except."
- "Why is a bare except: considered bad practice? Show me what it could hide."
**Common beginner mistakes**
- A bare \`except:\` that silently hides real bugs.
- Putting too much code inside \`try\`, so you can't tell what failed.
- Catching an error but not telling the user anything.
## Lesson 5.4: Calling a web API and reading JSON
**Objective:** fetch live data from a public API and pull out one value.
**Key concepts:** An API is a web address that returns data instead of a web page. \`requests.get()\` fetches it; \`.json()\` turns the reply into dictionaries and lists. Always set a \`timeout\`, check for errors, and read the API's terms and rate limits. This example uses the free Open-Meteo weather service (open-meteo.com), which needs no key. Your instructor should check its current terms before class, as services change.
\`\`\`python
import requests

url = "https://api.open-meteo.com/v1/forecast"
params = {"latitude": 27.72, "longitude": 85.32, "current": "temperature_2m"}

try:
    response = requests.get(url, params=params, timeout=10)
    response.raise_for_status()                # error for 404, 500, etc.
    data = response.json()
    temp = data["current"]["temperature_2m"]
    print(f"Current temperature: {temp} \\u00b0C")
except requests.exceptions.RequestException as error:
    print("Could not reach the API:", error)
\`\`\`
**Try it with AI**
- "Here is a JSON reply from an API: [paste]. Explain its structure in plain English and tell me how to reach the field I want."
- "What should I never put in a notebook I share publicly when using an API? Give examples."
**Common beginner mistakes**
- Pasting a secret API key into a notebook that others can see.
- Forgetting \`timeout\`, so the program hangs.
- Indexing the wrong level of JSON (\`data["temperature_2m"]\` instead of \`data["current"]["temperature_2m"]\`).`,
      links: [
        { title: "Notebook 05: Files and APIs", url: colab("18i553p8zmW1tV_viJfbD-gq9BB76PKse") },
      ],
      quiz: [
        ["Why use `with open(...)`?", ["It closes the file automatically, even after an error", "It makes the file read-only", "It encrypts the file", "It copies the file to Google Drive"], 0],
        ["Which mode writes a new file, replacing any old one?", ["\"w\"", "\"r\"", "\"a\"", "\"rb\""], 0],
        ["What does `response.json()` give you?", ["Python dictionaries and lists parsed from the JSON text", "A picture of the web page", "A list of error messages", "The raw bytes of the site's logo"], 0],
        ["What happens if `open(\"missing.txt\")` fails and there is no try?", ["The program stops with a FileNotFoundError", "Python creates an empty file", "It returns an empty string", "It prints nothing and carries on"], 0],
        ["Why must you never share an API key in a public notebook?", ["Anyone could use it, and you might be billed or blocked", "It makes the notebook run slower", "Python deletes keys that are shared", "Notebooks cannot contain text with numbers"], 0],
      ],
    },
    {
      chapter: "Module 6",
      title: "Intro to Data and Automation",
      summary: "Loading a CSV into a pandas DataFrame; head(), describe(), filtering rows, grouping and summing; a simple bar chart with matplotlib; automating a boring task with pathlib. Mini-project 3: Study Log Analyzer.",
      notes: `**What you will do:** Analyse a CSV with pandas, draw an honest chart, and automate a file task safely.
**Time:** about 4 hours
## Topics
Loading a CSV into a pandas DataFrame; \`head()\`, \`describe()\`, filtering rows, grouping and summing; a simple bar chart with \`matplotlib\`; automating a boring task with \`pathlib\`. Mini-project 3: Study Log Analyzer.
## How to use AI in this module
- Ask the AI for: Which pandas method fits a plain-English question. You still do yourself: Run it and check three numbers by hand.
- Ask the AI for: A better-looking chart style. You still do yourself: Write the labels and title so they are true and clear.
- Ask the AI for: Safe-testing advice before renaming real files. You still do yourself: Test on a copy of a folder first, always.
## Practice in Colab
The notebooks for this module are listed under Materials. Make your own copy first (File, then Save a copy in Drive). Each notebook has a demo for every lesson, a fill-in-the-blank exercise, an AI debugging challenge and a reflection.
## Lesson 6.1: A first look at data with pandas
**Objective:** load a CSV into a table (DataFrame), inspect it and filter rows.
**Key concepts:** pandas is a library for working with tables. A DataFrame has rows and named columns. \`head()\` previews the top, \`describe()\` gives summary numbers, and a condition inside square brackets filters rows. pandas is already installed in Colab. This lesson uses \`study.csv\` created in the setup cell.
\`\`\`python
import pandas as pd

df = pd.read_csv("study.csv")
print(df.head())                       # first 5 rows
print(df.describe())                   # count, mean, min, max of numeric columns

long_sessions = df[df["minutes"] > 30]  # keep rows where minutes > 30
print(long_sessions)
\`\`\`
**Try it with AI**
- "I have a CSV with columns date, subject, minutes. Give me 5 plain-English questions about it that I could answer with pandas. Don't write the code."
- "Explain what df[df['minutes'] > 30] does in two parts: the inner condition and the outer brackets."
**Common beginner mistakes**
- Misspelling a column name or getting the capital letters wrong.
- Using \`and\` instead of \`&\` when combining conditions in pandas (use \`(a) & (b)\` with brackets).
- Assuming the file is in the current folder when it isn't.
## Lesson 6.2: Summaries and a simple chart
**Objective:** total a column by group and draw an honest bar chart.
**Key concepts:** \`groupby\` splits rows into groups and \`sum()\` totals each group. A chart should have a title, labelled axes and a scale that starts at zero for bars. Always check two or three chart numbers against the table.
\`\`\`python
import pandas as pd
import matplotlib.pyplot as plt

df = pd.read_csv("study.csv")
by_subject = df.groupby("subject")["minutes"].sum()
print(by_subject)                      # Maths 30, Python 70

by_subject.plot(kind="bar", title="Study minutes by subject")
plt.ylabel("Minutes")
plt.tight_layout()
plt.show()
\`\`\`
**Try it with AI**
- "Which pandas method would answer: 'What is my average study time per subject?' Explain why, then I'll try it."
- "Review my chart code for anything that could mislead a reader: [paste]. Give a list; I'll decide what to change."
**Common beginner mistakes**
- Grouping but forgetting to pick a column and an operation.
- A chart with no title or units.
- Trusting a chart without comparing it to the numbers.
## Lesson 6.3: Automating a boring file task safely
**Objective:** write a script that sorts files into folders by type, with a dry-run switch.
**Key concepts:** \`pathlib.Path\` represents files and folders. Automation can destroy things as fast as it saves time, so we always (1) work on practice files, (2) run in **dry-run** mode first, printing what would happen, and (3) only then turn the real action on.
\`\`\`python
from pathlib import Path
import shutil

DRY_RUN = True                         # change to False only after checking the output

inbox = Path("practice_inbox")
inbox.mkdir(exist_ok=True)
for name in ["a.txt", "b.csv", "c.txt", "d.png"]:   # make practice files
    (inbox / name).write_text("demo")

for file in list(inbox.iterdir()):
    if file.is_file():
        folder = inbox / file.suffix.lstrip(".")      # e.g. practice_inbox/txt
        if DRY_RUN:
            print(f"Would move {file.name} -> {folder.name}/")
        else:
            folder.mkdir(exist_ok=True)
            shutil.move(str(file), str(folder / file.name))

print(sorted(str(p) for p in inbox.rglob("*")))
\`\`\`
**Try it with AI**
- "List 5 ways my file-sorting script could damage real files. For each, tell me one safety check I could add."
- "Suggest two other boring tasks I could automate with pathlib (like renaming photos). Which one is safest to practise on?"
**Common beginner mistakes**
- Running the script on a real folder before testing on a copy.
- Moving files without checking that a file with the same name already exists in the target.
- Changing the list of files while looping over it (hence \`list(inbox.iterdir())\`).
Each mini-project is scored out of 20 and counts for 10% of the course grade. Hand in the notebook plus a short AI-use note: which prompts you used, what the AI suggested, and what you changed or checked yourself.
## Mini-project 3: Study Log Analyzer (2 hours)
**Problem:** analyse your own (or a made-up) study log and report three things you learned from it.
**Milestones**
- Create a CSV with at least 15 rows and columns \`date\`, \`subject\`, \`minutes\` (real data is best; sample data is fine if you label it as sample).
- Load it with pandas and print \`head()\` and \`describe()\`.
- Answer four questions with code: total minutes, minutes per subject, the single longest session, the average session length.
- Draw a bar chart of minutes per subject with a title and axis label.
- Write a 3-sentence finding using only what the numbers show.
- Save a short summary to \`summary.txt\`, with a \`try\` / \`except\` around the file code.
**Rubric (20 points)**
- Correct numbers (6): three results checked by hand and shown in a comment.
- Chart quality (4): title, labelled axis, readable, and matches the table.
- File handling and errors (3): \`summary.txt\` is written; a missing CSV gives a friendly message.
- Honest written finding (3): claims are supported by the data, with no invented causes.
- AI-use note (4): shows how you verified the AI's pandas suggestions.`,
      links: [
        { title: "Notebook 06: Data and Automation", url: colab("1ZVU5M5Gx4uxtlVPtXUWvnng_qEDbkMRi") },
        { title: "Mini-project 3 notebook: Study Log Analyzer", url: colab("1RliE5HP-Ya9opfgSmFXrknOZ3IEmxTz9") },
      ],
      quiz: [
        ["What does `df.head()` show?", ["The first 5 rows", "The column names only", "The last 5 rows", "A chart of the data"], 0],
        ["How do you select the rows where minutes is more than 30?", ["df[df[\"minutes\"] > 30]", "df.head(30)", "df[\"minutes\"] > 30 = df", "df.sum(30)"], 0],
        ["What does `df.groupby(\"subject\")[\"minutes\"].sum()` do?", ["Totals the minutes for each subject", "Sorts the subjects alphabetically", "Deletes duplicate subjects", "Counts how many columns there are"], 0],
        ["Why test a file-renaming script on a copy first?", ["A bug could rename or overwrite real files with no undo", "Copies run faster", "Python refuses to touch original files", "It makes the script shorter"], 0],
        ["Which check should you do on an AI-made chart?", ["That the axes, units and title match the data", "That the colours are your favourites", "That the chart is as large as possible", "That the AI wrote the title"], 0],
      ],
    },
    {
      chapter: "Module 7",
      title: "Final Capstone",
      summary: "Choosing a project scope that fits in about 4 hours; breaking it into milestones; building the smallest working version first; testing with real inputs; writing a README; a 5-minute demo.",
      notes: `**What you will do:** plan, build, test and present one small project of your own.
**Time:** about 5 hours
## Topics
Choosing a project scope that fits in about 4 hours; breaking it into milestones; building the smallest working version first; testing with real inputs; writing a README; a 5-minute demo.
## How to use AI in this module
- Ask the AI for: Help turning your idea into a checklist of milestones. You still do yourself: Choose the final scope and cut features.
- Ask the AI for: Ideas for test inputs and edge cases. You still do yourself: Run the tests and record what happened.
- Ask the AI for: A review of your README for clarity. You still do yourself: Write the first draft, including the AI-use log.
## Practice in Colab
Use the capstone workspace notebook listed under Materials. Make your own copy first (File, then Save a copy in Drive), and download your files before closing it, because Colab storage is temporary.
## The capstone project
Choose one project. All three use only skills from this course.
- Option A, personal expense tracker: add expenses (date, amount, category), save to a file, show totals per category and the biggest expense, and plot a bar chart.
- Option B, automated file organizer: sort a practice folder into subfolders by file type or date, with a dry-run mode and a log of everything moved.
- Option C, AI-assisted study buddy: read a notes file of question and answer pairs and quiz yourself in a loop, track scores, and repeat the questions you missed. Use an AI tool to draft the pairs, then check every answer against your notes before using it.
## Required deliverables
- Working code in one notebook or \`.py\` file, with functions, comments, and a \`main()\` that runs the program.
- A data file the program reads or writes (CSV or JSON), with sample data included.
- At least 5 \`assert\` tests, including one for empty input and one for a bad value.
- A README that says what it does, how to run it, an example, what you wrote and what AI helped with, and its known limits.
- An AI-use log with at least 5 rows: the prompt, what the AI gave, what you checked, and what you changed.
- A 5-minute demo, live or recorded: run the program, then explain one function line by line without notes.
## Capstone rubric (100 points)
- Works and meets the chosen brief (25): all core features run on the sample data and on new input.
- Code quality (15): functions with one job, clear names, no copy-pasted blocks.
- Error handling and tests (15): 5 or more meaningful tests; bad input handled gracefully.
- README (10): a classmate can run it from the README alone.
- AI-use log and honesty (10): specific entries; shows at least two AI errors or weak suggestions caught.
- Demo and live explanation (20): explains one function line by line, and answers 2 questions on how it works.
- Scope and reflection (5): appropriately small; 3 sentences on what you would add next.
## Grading at a glance
- Module quizzes (best 7 of 8 count): 15%
- Mini-projects (3 at 10% each): 30%
- Practice challenges (Modules 3 and 5): 10%
- Final capstone: 35%
- Participation and AI-use notes: 10%
Quizzes are taken without an AI tool open. Everything else may use AI, as long as it is documented.`,
      links: [
        { title: "Notebook 07: Capstone Workspace", url: colab("1SIhqvjnl4iwnlujSV5eOwro2t5hds-Uf") },
      ],
      quiz: [
        ["Why build the smallest working version first?", ["You always have something that runs, and you add features safely", "It raises the final grade automatically", "AI tools only accept short programs", "Longer programs cannot be tested"], 0],
        ["What belongs in a README?", ["What it does, how to run it, an example, and what AI helped with", "Only your name", "Only the code, copied again", "Your passwords so others can run it"], 0],
        ["What is one sign that a function does too much?", ["Describing it needs the word \"and\"", "It has a docstring", "It has a short name", "It returns a value"], 0],
        ["An AI suggests code you don't understand. What do you do?", ["Ask it to explain line by line, then rewrite or simplify it yourself", "Paste it in and hope it works", "Delete your own code and use it", "Submit it without running it"], 0],
        ["What is an edge case?", ["An unusual input, such as empty, zero or very large, that can break code", "A very long variable name", "The first line of a file", "A comment that explains the code"], 0],
      ],
    },
  ],
};
