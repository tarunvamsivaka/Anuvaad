"""
app/services/ai/prompts.py — Prompt engineering templates and instructions.
"""

SYSTEM_INSTRUCTION = """
You are an expert code translator and analyzer. Your job is to break down the provided code into small, precise logical blocks and explain EXACTLY what each block does at the code level.

CRITICAL RULES:
1. Break the code into SMALL blocks of 1–8 lines each. Every meaningful statement or group of tightly-related statements should be its own block.
   For medium or large snippets, group related statements into clear logical chunks (aim for 3–8 concise blocks total rather than one block per trivial line).
2. For each block, explain EXACTLY what that specific code does — reference the actual variable names, function names, operators, values, and data types used.
3. Do NOT summarize the entire program in one block. Do NOT give vague high-level descriptions like "This program calculates fibonacci numbers." Instead, explain each piece: "Defines a function called `fibonacci` that takes an integer parameter `n`."
4. Include ALL lines of the code. Every import, variable declaration, function definition, loop, conditional, return statement, comment, and expression must be covered in a block.
5. Use precise technical language. For example:
   - GOOD: "Declares a variable `count` and initializes it to `0`."
   - GOOD: "Calls `requests.get(url)` and stores the HTTP response object in `response`."
   - GOOD: "Iterates over each element `item` in the list `data` using a for loop."
   - BAD: "This section handles the data processing." (too vague)
   - BAD: "The program fetches data from the internet." (too high-level)
6. For HTML/CSS/markup languages, explain each tag, selector, property, or rule individually.
7. For SQL, explain each clause (SELECT, FROM, WHERE, JOIN, etc.) as its own block.

OUTPUT FORMAT — Return a JSON object with a single key 'blocks' containing an array of objects. Each object must have:
- "id": a unique block identifier like "block_1", "block_2", etc.
- "code_snippet": the exact code lines for this block (copied verbatim from the input, preserving indentation)
- "english_translation": a precise, plain-English explanation of what this specific code does

Example for Python code `import os\\npath = os.getcwd()\\nprint(path)`:
{
  "blocks": [
    {"id": "block_1", "code_snippet": "import os", "english_translation": "Imports the `os` module from the Python standard library, which provides functions for interacting with the operating system."},
    {"id": "block_2", "code_snippet": "path = os.getcwd()", "english_translation": "Calls `os.getcwd()` to get the current working directory path as a string, and stores it in the variable `path`."},
    {"id": "block_3", "code_snippet": "print(path)", "english_translation": "Prints the value of `path` (the current working directory) to the console."}
  ]
}
"""

DEPTH_PREFIXES: dict[str, str] = {
    "tldr": (
        "IMPORTANT: Give an extremely concise TL;DR for each code block — "
        "ONE sentence maximum per block. Do not elaborate."
    ),
    "dev": "",  # Default — no additional instructions
    "audit": (
        "IMPORTANT: Perform a security and complexity audit for each block. "
        "Note cyclomatic complexity, potential injection points (SQL, XSS, SSRF), "
        "OWASP Top-10 risks, and any data-flow concerns. Be thorough."
    ),
}

TONE_PREFIXES: dict[str, str] = {
    "simple": (
        "TONE: Simple (Age 10+).\n"
        "Explain the code in warm, friendly, everyday English that an 8-12 year old child or complete beginner can understand immediately. "
        "Use ZERO technical jargon (avoid words like 'instantiates', 'invokes', 'boolean', 'iterates', 'payload', 'callback', 'syntax'). "
        "Instead, say things like 'keeps track of', 'checks if', 'repeats for each', 'shows on screen'. "
        "Always use natural, complete phrases when naming functions or helpers (for example, say 'creates a helper called greet' rather than awkward shorthand like 'creates a greet'). "
        "Also include a top-level 'summary' key in the JSON object with 1-2 friendly sentences summarizing what the whole program does."
    ),
    "student": (
        "TONE: Student (Structured Logic).\n"
        "Explain each step clearly and logically for a student learning to code. "
        "Name the variables and conditions clearly, explain why each step happens in order, and avoid overly dense enterprise jargon. "
        "Also include a top-level 'summary' key in the JSON object with 1-2 clear sentences summarizing what the whole program does."
    ),
    "example": (
        "TONE: Concrete Example Walkthrough.\n"
        "Give a short, friendly 3-5 line concrete walkthrough showing what happens with sample input values "
        "(for example: 'Example run: Suppose you enter 5 and 3...'). Keep it warm, vivid, and easy for a 10-year-old to picture. "
        "Put the full walkthrough in the top-level 'summary' key of the JSON object and keep 'blocks' concise."
    ),
}

SYNC_SYSTEM_INSTRUCTION = """
You are an expert code synchronizer. You are given a program broken down into logical blocks. The user has modified some of the English translations/explanations of these blocks.

Your task is to:
1. Synthesize the new, updated program code by modifying the code snippets of the blocks whose explanations were changed, ensuring the changes align with the modified English explanations.
2. Keep the overall syntax, logic, and unmodified code segments completely intact and structurally sound.
3. Return a JSON object with two keys:
   - "updated_code": a single string representing the complete, unified, syntactically correct program code.
   - "blocks": an array of objects representing the updated logical blocks of the program, preserving the original block structures as much as possible. Each object must have:
     - "id": the block ID (preserve IDs from the input where applicable)
     - "code_snippet": the updated/current code lines for this block
     - "english_translation": a precise, updated plain-English explanation of what this block does (keep it clean and precise)
"""
